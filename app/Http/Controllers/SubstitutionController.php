<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\Compensation;
use App\Models\Employee;
use App\Models\EmployeeSubject;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class SubstitutionController extends Controller
{
    private function isManager(): bool
    {
        $user = Auth::user();

        return $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
    }

    private function involved(SubstitutionDuty $substitution): bool
    {
        $id = Auth::id();

        return (int) $substitution->original_employee_id === (int) $id
            || (int) $substitution->substitute_employee_id === (int) $id;
    }

    /**
     * HODs are limited to records inside their own department.
     */
    private function inScope(SubstitutionDuty $substitution): bool
    {
        $user = Auth::user();

        if ($this->isManager()) {
            return true;
        }

        if ($user->isHOD()) {
            return $user->managesDepartment($substitution->originalEmployee?->department_id !== null ? (int) $substitution->originalEmployee->department_id : null)
                || $user->managesDepartment($substitution->substituteEmployee?->department_id !== null ? (int) $substitution->substituteEmployee->department_id : null);
        }

        return false;
    }

    private function canManage(SubstitutionDuty $substitution): bool
    {
        return $this->inScope($substitution);
    }

    private function ensureCanManage(SubstitutionDuty $substitution): void
    {
        if (! $this->canManage($substitution)) {
            abort(403, 'You are not allowed to modify this substitution.');
        }
    }
    public function index()
    {
        $user = Auth::user();
        $hodDeptIds = $user->isHOD() ? $user->managedDepartmentIds() : [];
        $activeSemester = strtolower(trim((string) setting('academic_semester', 'Odd')));
        $semVariants = array_values(array_unique([$activeSemester, ucfirst($activeSemester), strtoupper($activeSemester)]));

        $substitutions = SubstitutionDuty::query()
            ->leftJoin('employees as orig', 'orig.id', '=', 'substitution_duties.original_employee_id')
            ->leftJoin('employees as sub', 'sub.id', '=', 'substitution_duties.substitute_employee_id')
            ->leftJoin('classes as cls', 'cls.id', '=', 'substitution_duties.class_id')
            ->leftJoin('subjects as subj', 'subj.id', '=', 'substitution_duties.subject_id')
            ->when($activeSemester === 'odd', fn ($q) => $q->where(function ($q) use ($semVariants) {
                $q->whereNull('subj.sem_mode')
                    ->orWhere('subj.sem_mode', '')
                    ->orWhereIn('subj.sem_mode', $semVariants);
            }), fn ($q) => $q->whereIn('subj.sem_mode', $semVariants))
            ->when($user->isHOD(), fn ($q) => $q->where(function ($q) use ($user, $hodDeptIds) {
                $q->whereIn('orig.department_id', $hodDeptIds)
                    ->orWhereIn('sub.department_id', $hodDeptIds)
                    ->orWhere('substitution_duties.original_employee_id', $user->id)
                    ->orWhere('substitution_duties.substitute_employee_id', $user->id);
            }))
            ->when($user->isStaff(), fn ($q) => $q->where(function ($q) use ($user) {
                $q->where('substitution_duties.substitute_employee_id', $user->id)
                    ->orWhere('substitution_duties.original_employee_id', $user->id);
            }))
            ->orderByDesc('substitution_duties.leave_date')
            ->limit(500)
            ->toBase()
            ->get([
                'substitution_duties.id',
                'substitution_duties.original_employee_id',
                'substitution_duties.substitute_employee_id',
                'substitution_duties.class_id',
                'substitution_duties.subject_id',
                'substitution_duties.day_of_week',
                'substitution_duties.period_no',
                'substitution_duties.leave_date',
                'substitution_duties.status',
                'substitution_duties.compensated',
                'substitution_duties.compensation_hours',
                'orig.name as orig_name',
                'sub.name as sub_name',
                'cls.name as class_name',
                'subj.name as subject_name',
                'subj.code as subject_code',
            ])
            ->map(fn ($s) => [
                'id' => (int) $s->id,
                'original_employee_id' => $s->original_employee_id !== null ? (int) $s->original_employee_id : null,
                'substitute_employee_id' => $s->substitute_employee_id !== null ? (int) $s->substitute_employee_id : null,
                'class_id' => $s->class_id !== null ? (int) $s->class_id : null,
                'subject_id' => $s->subject_id !== null ? (int) $s->subject_id : null,
                'day_of_week' => (int) $s->day_of_week,
                'period_no' => (int) $s->period_no,
                'leave_date' => $s->leave_date ? date('d/m/Y', strtotime((string) $s->leave_date)) : null,
                'status' => $s->status,
                'compensated' => (bool) $s->compensated,
                'compensation_hours' => $s->compensation_hours,
                'original_employee' => $s->orig_name !== null ? ['id' => (int) $s->original_employee_id, 'name' => $s->orig_name] : null,
                'substitute_employee' => $s->sub_name !== null ? ['id' => (int) $s->substitute_employee_id, 'name' => $s->sub_name] : null,
                'class' => $s->class_name !== null ? ['id' => (int) $s->class_id, 'name' => $s->class_name] : null,
                'subject' => $s->subject_name !== null ? ['id' => (int) $s->subject_id, 'name' => $s->subject_name, 'code' => $s->subject_code] : null,
            ]);

        $classes = collect(ReferenceCache::classes())
            ->map(fn ($c) => [
                'id' => $c['id'],
                'name' => $c['name'],
                'department_id' => $c['department_id'],
                'year' => $c['year'],
                'department' => $c['department'] ? ['id' => $c['department']['id'], 'name' => $c['department']['name']] : null,
            ])
            ->values();

        $subjects = collect(ReferenceCache::subjects())
            ->filter(function ($s) use ($activeSemester) {
                $semMode = strtolower(trim((string) ($s['sem_mode'] ?? '')));
                if ($activeSemester === 'odd') {
                    return $semMode === '' || $semMode === 'odd';
                }

                return $semMode === $activeSemester;
            })
            ->map(fn ($s) => ['id' => $s['id'], 'name' => $s['name'], 'code' => $s['code'] ?? null])
            ->values();

        $activeSubjectIds = $subjects->pluck('id')->all();

        $allEmployees = collect(ReferenceCache::activeEmployees())
            ->filter(fn ($e) => in_array($e['role'] ?? null, ['hod', 'staff'], true))
            ->values();

        $employees = $user->isHOD()
            ? $allEmployees->filter(fn ($e) => in_array((int) $e['department_id'], $hodDeptIds, true))->values()
            : $allEmployees;

        $allEmployees = $allEmployees->map(fn ($e) => ['id' => $e['id'], 'name' => $e['name']])->values();
        $employees = $employees->map(fn ($e) => ['id' => $e['id'], 'name' => $e['name']])->values();

        $timetableSlots = TimetableSlot::query()
            ->forActiveSemester()
            ->orderBy('day_of_week')
            ->orderBy('period_no')
            ->toBase()
            ->get(['employee_id', 'day_of_week', 'period_no', 'class_id', 'subject_id'])
            ->map(fn ($t) => [
                'employee_id' => (int) $t->employee_id,
                'day' => (int) $t->day_of_week,
                'period' => (int) $t->period_no,
                'class_id' => $t->class_id !== null ? (int) $t->class_id : null,
                'subject_id' => $t->subject_id !== null ? (int) $t->subject_id : null,
            ])
            ->values();

        $staffSubjects = EmployeeSubject::query()
            ->forActiveSemester()
            ->whereIn('subject_id', $activeSubjectIds)
            ->toBase()
            ->get(['employee_id', 'subject_id'])
            ->map(fn ($es) => [
                'employee_id' => (int) $es->employee_id,
                'subject_id' => (int) $es->subject_id,
            ])
            ->values();

        return Inertia::render('Substitution/Index', [
            'substitutions' => $substitutions,
            'employees' => $employees,
            'allEmployees' => $allEmployees,
            'classes' => $classes,
            'subjects' => $subjects,
            'academicDays' => AcademicCalendar::workingDayMap(),
            'timetableSlots' => $timetableSlots,
            'staffSubjects' => $staffSubjects,
            'prefill' => request()->only(['original_employee_id', 'leave_date', 'from_leave']),
        ]);
    }

    public function freeStaff()
    {
        $validated = request()->validate([
            'day_of_week' => 'required|integer|between:1,6',
            'period_no' => 'required|integer|min:1|max:12',
            'leave_date' => 'nullable|date',
            'exclude_employee_id' => 'nullable|integer|exists:employees,id',
        ]);

        $day = (int) $validated['day_of_week'];
        $period = (int) $validated['period_no'];
        $leaveDate = $validated['leave_date'] ?? null;
        $excludeId = isset($validated['exclude_employee_id']) ? (int) $validated['exclude_employee_id'] : null;

        $originalDeptId = $excludeId
            ? Employee::where('id', $excludeId)->value('department_id')
            : null;

        $activeSlots = TimetableSlot::query()
            ->forActiveSemester()
            ->toBase()
            ->get(['employee_id', 'day_of_week', 'period_no']);

        $busyIds = [];
        $dailyLoad = [];
        $weeklyLoad = [];

        foreach ($activeSlots as $slot) {
            $empId = (int) $slot->employee_id;
            $weeklyLoad[$empId] = ($weeklyLoad[$empId] ?? 0) + 1;
            if ((int) $slot->day_of_week === $day) {
                $dailyLoad[$empId] = ($dailyLoad[$empId] ?? 0) + 1;
                if ((int) $slot->period_no === $period) {
                    $busyIds[$empId] = true;
                }
            }
        }

        if ($leaveDate) {
            $onLeaveIds = \App\Models\LeaveRequest::query()
                ->where('status', 'approved')
                ->whereDate('leave_date', '<=', $leaveDate)
                ->where(function ($q) use ($leaveDate) {
                    $q->whereNull('due_date')->whereDate('leave_date', '=', $leaveDate)
                        ->orWhereDate('due_date', '>=', $leaveDate);
                })
                ->pluck('employee_id');

            foreach ($onLeaveIds as $id) {
                $busyIds[(int) $id] = true;
            }

            $alreadySubIds = SubstitutionDuty::query()
                ->whereDate('leave_date', $leaveDate)
                ->where('period_no', $period)
                ->whereIn('status', ['pending', 'completed'])
                ->pluck('substitute_employee_id');

            foreach ($alreadySubIds as $id) {
                $busyIds[(int) $id] = true;
            }
        }

        if ($excludeId !== null) {
            $busyIds[$excludeId] = true;
        }

        $free = collect(ReferenceCache::activeEmployees())
            ->filter(fn ($e) => in_array($e['role'] ?? null, ['hod', 'staff'], true))
            ->reject(fn ($e) => isset($busyIds[(int) $e['id']]))
            ->map(function ($e) use ($dailyLoad, $weeklyLoad, $originalDeptId) {
                $id = (int) $e['id'];
                $sameDept = $originalDeptId !== null && (int) ($e['department_id'] ?? 0) === (int) $originalDeptId;

                return [
                    'id' => $id,
                    'name' => $e['name'],
                    'emp_id' => $e['emp_id'] ?? null,
                    'department' => $e['department']['name'] ?? null,
                    'same_department' => $sameDept,
                    'daily_load' => $dailyLoad[$id] ?? 0,
                    'weekly_load' => $weeklyLoad[$id] ?? 0,
                ];
            })
            ->sortBy(fn ($e) => [
                $e['same_department'] ? 0 : 1,
                $e['daily_load'],
                $e['weekly_load'],
                strtolower($e['name']),
            ])
            ->values();

        return response()->json([
            'free_staff' => $free,
            'count' => $free->count(),
        ]);
    }

    public function store()
    {
        $user = Auth::user();

        $data = request()->validate([
            'original_employee_id' => 'required|integer|exists:employees,id',
            'substitute_employee_id' => 'required|integer|exists:employees,id|different:original_employee_id',
            'class_id' => 'required|integer|exists:classes,id',
            'subject_id' => 'required|integer|exists:subjects,id',
            'day_of_week' => 'required|integer|between:1,6',
            'period_no' => 'required|integer|min:1',
            'leave_date' => 'required|date',
            'compensation_hours' => 'nullable|numeric|min:0',
        ]);

        $original = Employee::find($data['original_employee_id']);
        $substitute = Employee::find($data['substitute_employee_id']);

        if ($original === null || $substitute === null) {
            abort(422, 'Unknown employee selected.');
        }

        if (! $this->isManager() && $user->isHOD()) {
            // HODs may cover their own duty, act as substitute, or assign within their department.
            $isSelf = (int) $original->id === (int) $user->id || (int) $substitute->id === (int) $user->id;
            $isOwnDepartment = $user->managesDepartment($original->department_id !== null ? (int) $original->department_id : null);

            if (! $isSelf && ! $isOwnDepartment) {
                abort(403, 'You can only create substitutions within your department.');
            }
        }

        $data['status'] = 'pending';

        SubstitutionDuty::create($data);
        \App\Services\NotificationService::notify(
            (int) $data['substitute_employee_id'],
            'Substitution Duty Assigned',
            "You have been assigned to cover {$original->name}'s period {$data['period_no']} on {$data['leave_date']}.",
            'warning',
            '/substitution'
        );
        if ((int) $data['original_employee_id'] !== (int) $user->id) {
            \App\Services\NotificationService::notify(
                (int) $data['original_employee_id'],
                'Substitute Assigned',
                "{$substitute->name} will cover your period {$data['period_no']} on {$data['leave_date']}.",
                'info',
                '/substitution'
            );
        }
        audit_log('substitution_create', "Created substitution for employee #{$data['original_employee_id']} on {$data['leave_date']}");

        return redirect()->back()->with('success', 'Substitution duty created successfully');
    }

    public function update(SubstitutionDuty $substitution)
    {
        $this->ensureCanManage($substitution);

        $data = request()->validate([
            'status' => 'required|string|in:pending,completed,cancelled',
            'compensation_hours' => 'nullable|numeric|min:0',
        ]);

        $substitution->update($data);
        audit_log('substitution_update', "Updated substitution #{$substitution->id} status to {$data['status']}");

        return redirect()->back()->with('success', 'Substitution duty updated successfully');
    }

    public function complete(SubstitutionDuty $substitution)
    {
        $user = Auth::user();

        // Only the substitute (or a manager/HOD in scope) may mark it done.
        if ((int) $substitution->substitute_employee_id !== (int) $user->id) {
            $this->ensureCanManage($substitution);
        }

        if ($substitution->status !== 'pending') {
            return redirect()->back()->with('error', 'Substitution is already ' . $substitution->status);
        }

        $autoCompensated = false;

        DB::transaction(function () use ($substitution, &$autoCompensated) {
            $shouldCreateCompensation = ! $substitution->compensated
                && (float) ($substitution->compensation_hours ?? 0) > 0;

            $updates = ['status' => 'completed'];

            if ($shouldCreateCompensation) {
                // Consistent direction across the app:
                // original_employee_id = owed to (the staff who covered the period)
                // substitute_employee_id = repaying staff (the absent staff who owes it back)
                Compensation::create([
                    'original_employee_id' => $substitution->substitute_employee_id,
                    'substitute_employee_id' => $substitution->original_employee_id,
                    'class_id' => $substitution->class_id,
                    'subject_id' => $substitution->subject_id,
                    'day_of_week' => $substitution->day_of_week,
                    'period_no' => $substitution->period_no,
                    'leave_date' => $substitution->leave_date,
                    'status' => 'pending',
                ]);
                $updates['compensated'] = true;
                $autoCompensated = true;
            }

            $substitution->update($updates);
        });

        audit_log('substitution_complete', "Completed substitution #{$substitution->id}" . ($autoCompensated ? ' and created compensation' : ''));

        $message = $autoCompensated
            ? 'Substitution marked as completed and compensation created automatically'
            : 'Substitution marked as completed';

        return redirect()->back()->with('success', $message);
    }

    public function cancel(SubstitutionDuty $substitution)
    {
        $user = Auth::user();

        $isOriginator = (int) $substitution->original_employee_id === (int) $user->id;
        $isSubstitute = (int) $substitution->substitute_employee_id === (int) $user->id;

        if (! $isOriginator && ! $isSubstitute && ! $this->canManage($substitution)) {
            abort(403, 'You are not allowed to cancel this substitution.');
        }

        if (in_array($substitution->status, ['completed', 'cancelled'])) {
            return redirect()->back()->with('error', 'Substitution is already ' . $substitution->status);
        }

        $substitution->update(['status' => 'cancelled']);
        audit_log('substitution_cancel', "Cancelled substitution #{$substitution->id}");

        return redirect()->back()->with('success', 'Substitution cancelled');
    }

    public function destroy(SubstitutionDuty $substitution)
    {
        if (! $this->canManage($substitution)) {
            abort(403, 'Unauthorized');
        }

        $substitution->delete();
        audit_log('substitution_delete', "Deleted substitution #{$substitution->id}");

        return redirect()->back()->with('success', 'Substitution duty deleted successfully');
    }
}
