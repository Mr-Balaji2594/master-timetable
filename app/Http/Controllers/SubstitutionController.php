<?php

namespace App\Http\Controllers;

use App\Models\Compensation;
use App\Models\Employee;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\SubstitutionDuty;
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

        $deptEmployeeIds = $user->isHOD()
            ? Employee::where('department_id', $user->department_id)->pluck('id')
            : null;

        $substitutions = SubstitutionDuty::select([
                'id', 'original_employee_id', 'substitute_employee_id',
                'class_id', 'subject_id', 'day_of_week', 'period_no',
                'leave_date', 'status', 'compensated', 'compensation_hours',
            ])
            ->with([
                'originalEmployee:id,name',
                'substituteEmployee:id,name',
                'class:id,name',
                'subject:id,name',
            ])
            ->when($user->isHOD(), fn($q) => $q->where(function ($q) use ($user, $deptEmployeeIds) {
                $q->whereIn('original_employee_id', $deptEmployeeIds)
                    ->orWhereIn('substitute_employee_id', $deptEmployeeIds)
                    ->orWhere('original_employee_id', $user->id)
                    ->orWhere('substitute_employee_id', $user->id);
            }))
            ->when($user->isStaff(), fn($q) => $q->where(function ($q) use ($user) {
                $q->where('substitute_employee_id', $user->id)
                    ->orWhere('original_employee_id', $user->id);
            }))
            ->when(!$user->isAdmin(), fn($q) => $q->where('compensated', false))
            ->orderByDesc('leave_date')
            ->limit(500)
            ->get()
            ->map(fn($s) => [
                'id' => $s->id,
                'original_employee_id' => $s->original_employee_id,
                'substitute_employee_id' => $s->substitute_employee_id,
                'class_id' => $s->class_id,
                'subject_id' => $s->subject_id,
                'day_of_week' => $s->day_of_week,
                'period_no' => $s->period_no,
                'leave_date' => $s->leave_date,
                'status' => $s->status,
                'compensated' => (bool) $s->compensated,
                'compensation_hours' => $s->compensation_hours,
                'original_employee' => $s->originalEmployee ? ['id' => $s->originalEmployee->id, 'name' => $s->originalEmployee->name] : null,
                'substitute_employee' => $s->substituteEmployee ? ['id' => $s->substituteEmployee->id, 'name' => $s->substituteEmployee->name] : null,
                'class' => $s->class ? ['id' => $s->class->id, 'name' => $s->class->name] : null,
                'subject' => $s->subject ? ['id' => $s->subject->id, 'name' => $s->subject->name] : null,
            ]);

        $classes = SchoolClass::with('department:id,name')->orderBy('name')->get(['id', 'name', 'department_id', 'year']);
        $subjects = Subject::orderBy('name')->get(['id', 'name']);

        // Load all staff/HOD employees in one query; derive the dept-scoped list in PHP.
        $allEmployees = Employee::where('is_active', true)
            ->whereIn('role', ['hod', 'staff'])
            ->orderBy('name')
            ->get(['id', 'name', 'department_id']);

        $employees = $user->isHOD()
            ? $allEmployees->where('department_id', $user->department_id)->values()
            : $allEmployees;

        // Strip department_id from the final payload (not needed by the frontend).
        $allEmployees = $allEmployees->map(fn($e) => ['id' => $e->id, 'name' => $e->name])->values();
        $employees = $employees->map(fn($e) => ['id' => $e->id, 'name' => $e->name])->values();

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
