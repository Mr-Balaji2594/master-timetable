<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\TimetableSlot;
use App\Services\ReferenceCache;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class TimetableController extends Controller
{
    public function index()
    {
        $user = Auth::user();

        $isScoped = !$user->isAdmin() && !$user->isPrincipal() && !$user->isVicePrincipal();
        $isHodScoped = $isScoped || $user->isHOD();

        $deptEmployeeIds = ($isHodScoped && !$user->isStaff())
            ? Employee::where('department_id', $user->department_id)->pluck('id')->all()
            : null;

        $slots = TimetableSlot::query()
            ->when($user->isStaff(), fn($q) => $q->where('timetable.employee_id', $user->id))
            ->when($deptEmployeeIds !== null, fn($q) => $q->whereIn('timetable.employee_id', $deptEmployeeIds))
            ->forActiveSemester()
            ->when(request('employee_id'), fn($q, $v) => $q->where('timetable.employee_id', $v))
            ->when(request('class_id'), fn($q, $v) => $q->where('timetable.class_id', $v))
            ->when(request('day_of_week'), fn($q, $v) => $q->where('timetable.day_of_week', $v))
            ->leftJoin('classes as cls', 'cls.id', '=', 'timetable.class_id')
            ->leftJoin('departments as cls_dept', 'cls_dept.id', '=', 'cls.department_id')
            ->leftJoin('subjects as sub', 'sub.id', '=', 'timetable.subject_id')
            ->leftJoin('employees as emp', 'emp.id', '=', 'timetable.employee_id')
            ->leftJoin('employees as hod_emp', 'hod_emp.id', '=', 'timetable.hod_approved_by')
            ->leftJoin('employees as pri_emp', 'pri_emp.id', '=', 'timetable.principal_approved_by')
            ->orderBy('timetable.day_of_week')
            ->orderBy('timetable.period_no')
            ->orderBy('timetable.class_id')
            ->toBase()
            ->get([
                'timetable.id',
                'timetable.class_id',
                'timetable.subject_id',
                'timetable.employee_id',
                'timetable.day_of_week',
                'timetable.period_no',
                'timetable.semester',
                'timetable.room_no',
                'timetable.combined_group_id',
                'timetable.status',
                'timetable.hod_approved_by',
                'timetable.hod_approved_at',
                'timetable.principal_approved_by',
                'timetable.principal_approved_at',
                'cls.name as class_name',
                'cls.year as class_year',
                'cls_dept.code as class_dept_code',
                'cls_dept.name as class_dept_name',
                'sub.name as subject_name',
                'sub.code as subject_code',
                'emp.emp_id as emp_code',
                'emp.name as emp_name',
                'hod_emp.name as hod_name',
                'pri_emp.name as pri_name',
            ])
            ->map(fn($s) => [
                'id' => (int) $s->id,
                'class_id' => $s->class_id !== null ? (int) $s->class_id : null,
                'subject_id' => $s->subject_id !== null ? (int) $s->subject_id : null,
                'employee_id' => $s->employee_id !== null ? (int) $s->employee_id : null,
                'day_of_week' => (int) $s->day_of_week,
                'period_no' => (int) $s->period_no,
                'semester' => $s->semester,
                'room_no' => $s->room_no,
                'combined_group_id' => $s->combined_group_id !== null ? (int) $s->combined_group_id : null,
                'status' => $s->status,
                'hod_approved_by' => $s->hod_approved_by !== null ? (int) $s->hod_approved_by : null,
                'hod_approved_at' => $s->hod_approved_at ? date('d/m/Y H:i:s', strtotime((string) $s->hod_approved_at)) : null,
                'principal_approved_by' => $s->principal_approved_by !== null ? (int) $s->principal_approved_by : null,
                'principal_approved_at' => $s->principal_approved_at ? date('d/m/Y H:i:s', strtotime((string) $s->principal_approved_at)) : null,
                'class' => $s->class_name !== null ? [
                    'id' => (int) $s->class_id,
                    'name' => $s->class_name,
                    'year' => $s->class_year,
                    'dept_code' => $s->class_dept_code,
                    'department' => $s->class_dept_name,
                ] : null,
                'subject' => $s->subject_name !== null ? [
                    'id' => (int) $s->subject_id,
                    'name' => $s->subject_name,
                    'code' => $s->subject_code,
                ] : null,
                'employee' => $s->emp_name !== null ? [
                    'id' => (int) $s->employee_id,
                    'emp_id' => $s->emp_code,
                    'name' => $s->emp_name,
                ] : null,
                'hod_approver' => $s->hod_name !== null ? ['id' => (int) $s->hod_approved_by, 'name' => $s->hod_name] : null,
                'principal_approver' => $s->pri_name !== null ? ['id' => (int) $s->principal_approved_by, 'name' => $s->pri_name] : null,
            ]);

        $rawClasses = collect(ReferenceCache::classes());

        $allClasses = $rawClasses->map(fn($c) => [
            'id' => $c['id'],
            'label' => "{$c['name']} - " . ($c['department']['name'] ?? '') . " - {$c['year']}",
            'department' => $c['department']['name'] ?? null,
            'dept_code' => $c['department']['code'] ?? null,
        ]);

        $classes = ($isHodScoped
            ? $rawClasses->where('department_id', (int) $user->department_id)->values()
            : $rawClasses
        )->map(fn($c) => [
            'id' => $c['id'],
            'label' => "{$c['name']} - " . ($c['department']['name'] ?? '') . " - {$c['year']}",
        ]);

        $employees = collect(ReferenceCache::activeEmployees())
            ->when($isHodScoped, fn($c) => $c->where('department_id', (int) $user->department_id)->values())
            ->map(fn($e) => [
                'id' => $e['id'],
                'emp_id' => $e['emp_id'],
                'name' => $e['name'],
                'designation' => $e['designation'],
                'department_id' => $e['department_id'],
                'department' => $e['department'],
            ]);

        $subjects = collect(ReferenceCache::subjects())->map(fn($s) => [
            'id' => $s['id'],
            'name' => $s['name'],
            'code' => $s['code'],
            'department_id' => $s['department_id'],
            'is_common' => $s['is_common'],
            'department' => $s['department'],
        ]);

        return Inertia::render('Timetable/Index', [
            'slots' => $slots,
            'employees' => $employees,
            'classes' => $classes,
            'allClasses' => $allClasses,
            'subjects' => $subjects,
            'filters' => request()->only(['employee_id', 'class_id', 'day_of_week']),
        ]);
    }

    public function store()
    {
        $user = Auth::user();

        $data = $this->validateRequest();

        if ($user->isStaff()) {
            $data['employee_id'] = $user->id;
            $data['status'] = 'pending_hod';
        } else {
            $this->ensureEmployeeInScope($user, $data['employee_id']);
            $data['status'] = 'approved';
        }

        return $this->saveSlots($data, $user, 'created successfully');
    }

    public function update(TimetableSlot $slot)
    {
        $user = Auth::user();

        $this->authorizeEdit($slot, $user);

        $data = $this->validateRequest();

        if ($user->isStaff()) {
            $data['employee_id'] = $user->id;
            $data['status'] = $slot->status === 'rejected' ? 'pending_hod' : $slot->status;
        } else {
            $this->ensureEmployeeInScope($user, $data['employee_id']);
            $data['status'] = $slot->status ?: 'approved';
        }

        $groupId = $slot->combined_group_id ?? $slot->id;

        return $this->saveSlots($data, $user, 'updated successfully', $groupId);
    }

    public function destroy(TimetableSlot $slot)
    {
        $user = Auth::user();

        $this->authorizeDelete($slot, $user);

        $groupId = $slot->combined_group_id ?? $slot->id;
        $count = TimetableSlot::where('combined_group_id', $groupId)->orWhere('id', $groupId)->delete();

        audit_log('timetable_delete', "Deleted timetable slot #{$slot->id}" . ($count > 1 ? " (combined group of {$count})" : ''));

        return redirect()->back()->with('success', 'Timetable slot deleted successfully');
    }

    public function approveHod(TimetableSlot $slot)
    {
        $user = Auth::user();
        if (!$user->isHOD() && !$user->isAdmin() && !$user->isPrincipal()) {
            abort(403, 'Unauthorized');
        }

        if ($slot->status !== 'pending_hod') {
            return redirect()->back()->with('error', 'Slot is already ' . $slot->status);
        }

        if ($slot->employee_id === $user->id) {
            return redirect()->back()->with('error', 'You cannot approve your own timetable slot');
        }

        if ($user->isHOD() && $slot->employee->department_id !== $user->department_id) {
            return redirect()->back()->with('error', 'You can only approve slots from your department');
        }

        $this->updateGroupStatus($slot, 'pending_principal', [
            'hod_approved_by' => $user->id,
            'hod_approved_at' => now(),
        ]);

        audit_log('timetable_hod_approve', "HOD forwarded timetable slot #{$slot->id} to principal");

        return redirect()->back()->with('success', 'Timetable slot forwarded to Principal');
    }

    public function approvePrincipal(TimetableSlot $slot)
    {
        $user = Auth::user();
        if (!$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if (!in_array($slot->status, ['pending_hod', 'pending_principal'])) {
            return redirect()->back()->with('error', 'Slot cannot be approved at this stage');
        }

        if ((int) $slot->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot approve your own timetable slot');
        }

        $this->updateGroupStatus($slot, 'approved', [
            'principal_approved_by' => $user->id,
            'principal_approved_at' => now(),
        ]);

        audit_log('timetable_principal_approve', "Principal approved timetable slot #{$slot->id}");

        return redirect()->back()->with('success', 'Timetable slot approved by Principal');
    }

    public function reject(TimetableSlot $slot)
    {
        $user = Auth::user();

        if ($user->isHOD()) {
            if ($slot->employee_id === $user->id) {
                return redirect()->back()->with('error', 'You cannot reject your own timetable slot');
            }
            if ($slot->employee->department_id !== $user->department_id) {
                return redirect()->back()->with('error', 'You can only reject slots from your department');
            }
        } elseif (!$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if ((int) $slot->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot reject your own timetable slot');
        }

        if (in_array($slot->status, ['approved', 'rejected'])) {
            return redirect()->back()->with('error', 'Slot cannot be rejected at this stage');
        }

        $this->updateGroupStatus($slot, 'rejected');

        audit_log('timetable_reject', "Rejected timetable slot #{$slot->id}");

        return redirect()->back()->with('success', 'Timetable slot rejected');
    }

    private function authorizeEdit(TimetableSlot $slot, $user): void
    {
        if ($user->isStaff()) {
            if ($slot->employee_id !== $user->id) {
                abort(403, 'You can only edit your own timetable slots');
            }
            if ($slot->status === 'approved') {
                abort(403, 'Approved slots cannot be edited');
            }
            return;
        }

        if (!$user->isAdmin() && !$user->isHOD() && !$user->isPrincipal() && !$user->isVicePrincipal()) {
            abort(403, 'Unauthorized');
        }

        if ($user->isHOD() && (int) $slot->employee?->department_id !== (int) $user->department_id) {
            abort(403, 'You can only manage slots from your department');
        }
    }

    private function authorizeDelete(TimetableSlot $slot, $user): void
    {
        if ($user->isStaff()) {
            if ($slot->employee_id !== $user->id) {
                abort(403, 'You can only delete your own timetable slots');
            }
            if ($slot->status === 'approved') {
                abort(403, 'Approved slots cannot be deleted');
            }
            return;
        }

        if (!$user->isAdmin() && !$user->isHOD() && !$user->isPrincipal() && !$user->isVicePrincipal()) {
            abort(403, 'Unauthorized');
        }

        if ($user->isHOD() && (int) $slot->employee?->department_id !== (int) $user->department_id) {
            abort(403, 'You can only manage slots from your department');
        }
    }

    private function updateGroupStatus(TimetableSlot $slot, string $status, array $extra = []): void
    {
        $groupId = $slot->combined_group_id ?? $slot->id;
        TimetableSlot::where('combined_group_id', $groupId)->orWhere('id', $groupId)
            ->update(array_merge(['status' => $status], $extra));
    }

    /**
     * A HOD may only assign work to staff inside their own department.
     */
    private function ensureEmployeeInScope($user, int $employeeId): void
    {
        if (! $user->isHOD()) {
            return;
        }

        $employee = Employee::find($employeeId);

        if ($employee === null || (int) $employee->department_id !== (int) $user->department_id) {
            abort(403, 'You can only assign slots to staff in your department');
        }
    }

    private function validateRequest(): array
    {
        return request()->validate([
            'class_id' => 'required|integer|exists:classes,id',
            'subject_id' => 'required|integer|exists:subjects,id',
            'employee_id' => 'required|integer|exists:employees,id',
            'day_of_week' => 'required|integer|between:1,6',
            'period_no' => 'required|integer|min:1|max:6',
            'semester' => 'nullable|string|max:10',
            'room_no' => 'nullable|string|max:20',
            'combined_classes' => 'nullable|array|max:10',
            'combined_classes.*.class_id' => 'required|integer|exists:classes,id',
            'combined_classes.*.subject_id' => 'required|integer|exists:subjects,id',
        ]);
    }

    private function saveSlots(array $data, $user, string $verb, ?int $replaceGroupId = null)
    {
        $classIds = array_merge([$data['class_id']], array_column($data['combined_classes'] ?? [], 'class_id'));

        if (count($classIds) !== count(array_unique($classIds))) {
            return redirect()->back()->withErrors([
                'combined_classes' => 'A class cannot be combined with itself',
            ])->withInput();
        }

        $semester = ! empty($data['semester']) ? $data['semester'] : setting('academic_semester', 'Odd');

        $conflict = $this->findConflicts($classIds, $data['employee_id'], $data['day_of_week'], $data['period_no'], $replaceGroupId, $semester);
        if ($conflict) {
            return redirect()->back()->withErrors($conflict)->withInput();
        }

        $roomNo = $data['room_no'] ?? null;
        $status = $data['status'] ?? 'approved';
        $combinedCount = count($data['combined_classes'] ?? []);

        try {
            DB::transaction(function () use ($data, $semester, $roomNo, $status, $replaceGroupId) {
                if ($replaceGroupId !== null) {
                    TimetableSlot::where('combined_group_id', $replaceGroupId)
                        ->orWhere('id', $replaceGroupId)
                        ->delete();
                }

                $primary = TimetableSlot::create([
                    'class_id' => $data['class_id'],
                    'subject_id' => $data['subject_id'],
                    'employee_id' => $data['employee_id'],
                    'day_of_week' => $data['day_of_week'],
                    'period_no' => $data['period_no'],
                    'semester' => $semester,
                    'room_no' => $roomNo,
                    'combined_group_id' => null,
                    'status' => $status,
                ]);

                foreach (($data['combined_classes'] ?? []) as $combined) {
                    TimetableSlot::create([
                        'class_id' => $combined['class_id'],
                        'subject_id' => $combined['subject_id'],
                        'employee_id' => $data['employee_id'],
                        'day_of_week' => $data['day_of_week'],
                        'period_no' => $data['period_no'],
                        'semester' => $semester,
                        'room_no' => $roomNo,
                        'combined_group_id' => $primary->id,
                        'status' => $status,
                    ]);
                }
            });
        } catch (QueryException $e) {
            if (($e->errorInfo[1] ?? null) === 1062) {
                return redirect()->back()->withErrors([
                    'class_id' => 'One of the selected classes is already scheduled for this day and period',
                ])->withInput();
            }
            throw $e;
        }

        $detail = "Class #{$data['class_id']}, Day {$data['day_of_week']}, Period {$data['period_no']}";
        if ($combinedCount > 0) {
            $detail .= " + {$combinedCount} combined class(es)";
        }
        audit_log('timetable_create', "{$verb} timetable slot: {$detail}");

        $message = $combinedCount > 0
            ? "Timetable slot (combined with {$combinedCount} class(es)) {$verb}"
            : "Timetable slot {$verb}";

        return redirect()->back()->with('success', $message);
    }

    private function findConflicts(array $classIds, int $employeeId, int $day, int $period, ?int $excludeSlotId = null, ?string $semester = null): ?array
    {
        $excludeScope = function ($query) use ($excludeSlotId) {
            if ($excludeSlotId) {
                $query->where(function ($q) use ($excludeSlotId) {
                    $q->where('id', '!=', $excludeSlotId)
                        ->where(function ($inner) use ($excludeSlotId) {
                            $inner->whereNull('combined_group_id')
                                ->orWhere('combined_group_id', '!=', $excludeSlotId);
                        });
                });
            }
        };

        $employeeConflict = TimetableSlot::where('day_of_week', $day)
            ->where('period_no', $period)
            ->forActiveSemester($semester)
            ->where('employee_id', $employeeId)
            ->tap($excludeScope)
            ->exists();

        if ($employeeConflict) {
            return ['employee_id' => 'This employee is already scheduled for this day and period'];
        }

        // unique_slot is (class_id, day_of_week, period_no, semester).
        $classConflict = TimetableSlot::where('day_of_week', $day)
            ->where('period_no', $period)
            ->forActiveSemester($semester)
            ->whereIn('class_id', $classIds)
            ->tap($excludeScope)
            ->exists();

        if ($classConflict) {
            return ['class_id' => 'One of the selected classes is already scheduled for this day and period'];
        }

        return null;
    }
}