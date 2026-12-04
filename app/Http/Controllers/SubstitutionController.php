<?php

namespace App\Http\Controllers;

use App\Models\Compensation;
use App\Models\Employee;
use App\Models\SubstitutionDuty;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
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
            $departmentId = $user->department_id;

            return (int) $substitution->originalEmployee?->department_id === (int) $departmentId
                || (int) $substitution->substituteEmployee?->department_id === (int) $departmentId;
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
        $deptId = (int) $user->department_id;

        $substitutions = SubstitutionDuty::query()
            ->leftJoin('employees as orig', 'orig.id', '=', 'substitution_duties.original_employee_id')
            ->leftJoin('employees as sub', 'sub.id', '=', 'substitution_duties.substitute_employee_id')
            ->leftJoin('classes as cls', 'cls.id', '=', 'substitution_duties.class_id')
            ->leftJoin('subjects as subj', 'subj.id', '=', 'substitution_duties.subject_id')
            ->when($user->isHOD(), fn ($q) => $q->where(function ($q) use ($user, $deptId) {
                $q->where('orig.department_id', $deptId)
                    ->orWhere('sub.department_id', $deptId)
                    ->orWhere('substitution_duties.original_employee_id', $user->id)
                    ->orWhere('substitution_duties.substitute_employee_id', $user->id);
            }))
            ->when($user->isStaff(), fn ($q) => $q->where(function ($q) use ($user) {
                $q->where('substitution_duties.substitute_employee_id', $user->id)
                    ->orWhere('substitution_duties.original_employee_id', $user->id);
            }))
            ->when(!$user->isAdmin(), fn ($q) => $q->where('substitution_duties.compensated', false))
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
                'subject' => $s->subject_name !== null ? ['id' => (int) $s->subject_id, 'name' => $s->subject_name] : null,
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
            ->map(fn ($s) => ['id' => $s['id'], 'name' => $s['name']])
            ->values();

        $allEmployees = collect(ReferenceCache::activeEmployees())
            ->filter(fn ($e) => in_array($e['role'] ?? null, ['hod', 'staff'], true))
            ->values();

        $employees = $user->isHOD()
            ? $allEmployees->where('department_id', $deptId)->values()
            : $allEmployees;

        $allEmployees = $allEmployees->map(fn ($e) => ['id' => $e['id'], 'name' => $e['name']])->values();
        $employees = $employees->map(fn ($e) => ['id' => $e['id'], 'name' => $e['name']])->values();

        return Inertia::render('Substitution/Index', [
            'substitutions' => $substitutions,
            'employees' => $employees,
            'allEmployees' => $allEmployees,
            'classes' => $classes,
            'subjects' => $subjects,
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

        if (! $this->isManager()) {
            if ($user->isHOD()) {
                // HODs may cover their own duty or anyone inside their department.
                $isSelf = (int) $original->id === (int) $user->id;
                $isOwnDepartment = (int) $original->department_id === (int) $user->department_id;

                if (! $isSelf && ! $isOwnDepartment) {
                    abort(403, 'You can only create substitutions within your department.');
                }
            } elseif ((int) $original->id !== (int) $user->id) {
                // Staff may only raise a substitution covering their own duty.
                abort(403, 'You can only create a substitution for yourself.');
            }
        }

        $data['status'] = 'pending';

        SubstitutionDuty::create($data);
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

        $substitution->update(['status' => 'completed']);

        if ($substitution->compensation_hours > 0) {
            Compensation::create([
                'original_employee_id' => $substitution->original_employee_id,
                'substitute_employee_id' => $substitution->substitute_employee_id,
                'class_id' => $substitution->class_id,
                'subject_id' => $substitution->subject_id,
                'day_of_week' => $substitution->day_of_week,
                'period_no' => $substitution->period_no,
                'leave_date' => $substitution->leave_date,
                'status' => 'pending',
            ]);
        }

        audit_log('substitution_complete', "Completed substitution #{$substitution->id}");

        return redirect()->back()->with('success', 'Substitution marked as completed');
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
