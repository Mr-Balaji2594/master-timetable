<?php

namespace App\Http\Controllers;

use App\Models\Compensation;
use App\Models\Employee;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\SubstitutionDuty;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class CompensationController extends Controller
{
    private function isManager(): bool
    {
        $user = Auth::user();

        return $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
    }

    /**
     * Management / HOD scope for a record, with HODs limited to their department.
     */
    private function inScope(Compensation $compensation): bool
    {
        $user = Auth::user();

        if ($this->isManager()) {
            return true;
        }

        if ($user->isHOD()) {
            $departmentId = (int) $user->department_id;

            return (int) $compensation->originalEmployee?->department_id === $departmentId
                || (int) $compensation->substituteEmployee?->department_id === $departmentId;
        }

        return false;
    }

    private function ensureInScope(Compensation $compensation): void
    {
        if (! $this->inScope($compensation)) {
            abort(403, 'You are not allowed to modify this compensation record.');
        }
    }
    public function index()
    {
        $user = Auth::user();

        $deptEmployeeIds = $user->isHOD()
            ? Employee::where('department_id', $user->department_id)->pluck('id')
            : null;

        $compensations = Compensation::select([
                'id', 'original_employee_id', 'substitute_employee_id',
                'class_id', 'subject_id', 'day_of_week', 'period_no',
                'leave_date', 'compensation_date', 'compensation_period', 'status',
            ])
            ->with([
                'originalEmployee:id,name',
                'substituteEmployee:id,name',
                'class:id,name',
                'subject:id,name',
            ])
            ->when($user->isStaff(), fn($q) => $q->where('original_employee_id', $user->id)->orWhere('substitute_employee_id', $user->id))
            ->when($user->isHOD(), fn($q) => $q->where(function ($q) use ($user, $deptEmployeeIds) {
                $q->whereIn('original_employee_id', $deptEmployeeIds)
                  ->orWhere('substitute_employee_id', $user->id)
                  ->orWhere('original_employee_id', $user->id);
            }))
            ->orderByDesc('leave_date')
            ->limit(500)
            ->get()
            ->map(fn($c) => [
                'id' => $c->id,
                'original_employee_id' => $c->original_employee_id,
                'substitute_employee_id' => $c->substitute_employee_id,
                'class_id' => $c->class_id,
                'subject_id' => $c->subject_id,
                'day_of_week' => $c->day_of_week,
                'period_no' => $c->period_no,
                'leave_date' => $c->leave_date,
                'compensation_date' => $c->compensation_date,
                'compensation_period' => $c->compensation_period,
                'status' => $c->status,
                'original_employee' => $c->originalEmployee ? ['id' => $c->originalEmployee->id, 'name' => $c->originalEmployee->name] : null,
                'substitute_employee' => $c->substituteEmployee ? ['id' => $c->substituteEmployee->id, 'name' => $c->substituteEmployee->name] : null,
                'class' => $c->class ? ['id' => $c->class->id, 'name' => $c->class->name] : null,
                'subject' => $c->subject ? ['id' => $c->subject->id, 'name' => $c->subject->name] : null,
            ]);

        $classes = SchoolClass::with('department:id,name')->orderBy('name')->get(['id', 'name', 'department_id', 'year']);
        $subjects = Subject::orderBy('name')->get(['id', 'name']);
        $employees = Employee::where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('Compensation/Index', [
            'compensations' => $compensations,
            'employees' => $employees,
            'classes' => $classes,
            'subjects' => $subjects,
        ]);
    }

    public function store()
    {
        $user = Auth::user();

        $data = request()->validate([
            'substitution_id' => 'required|integer|exists:substitution_duties,id',
            'original_employee_id' => 'required|integer|exists:employees,id',
            'substitute_employee_id' => 'required|integer|exists:employees,id|different:original_employee_id',
            'class_id' => 'required|integer|exists:classes,id',
            'subject_id' => 'required|integer|exists:subjects,id',
            'day_of_week' => 'required|integer|between:1,6',
            'period_no' => 'required|integer|min:1',
            'leave_date' => 'required|date',
        ]);

        $original = Employee::find($data['original_employee_id']);

        if ($original === null) {
            abort(422, 'Unknown employee selected.');
        }

        $substitutionId = $data['substitution_id'];
        unset($data['substitution_id']);
        $data['status'] = 'pending';

        Compensation::create($data);
        SubstitutionDuty::where('id', $substitutionId)->update(['compensated' => true]);
        audit_log('compensation_create', "Created compensation for substitution #{$substitutionId} on {$data['leave_date']}");

        return redirect()->back()->with('success', 'Compensation record created successfully');
    }

    public function complete(Compensation $compensation)
    {
        $user = Auth::user();

        if ((int) $compensation->substitute_employee_id !== (int) $user->id) {
            $this->ensureInScope($compensation);
        }

        if ($compensation->status !== 'pending') {
            return redirect()->back()->with('error', 'Compensation is already ' . $compensation->status);
        }

        $compensation->update(['status' => 'completed']);
        audit_log('compensation_complete', "Completed compensation #{$compensation->id}");

        return redirect()->back()->with('success', 'Compensation completed by substitute');
    }

    public function approve(Compensation $compensation)
    {
        $user = Auth::user();

        $this->ensureInScope($compensation);

        // No self-approval: the approver must not be a party to the record.
        if ((int) $compensation->original_employee_id === (int) $user->id
            || (int) $compensation->substitute_employee_id === (int) $user->id) {
            abort(403, 'You cannot approve a compensation record you are part of.');
        }

        if ($compensation->status !== 'completed') {
            return redirect()->back()->with('error', 'Compensation must be completed before final approval');
        }

        $compensation->update(['status' => 'approved']);
        audit_log('compensation_approve', "Final approved compensation #{$compensation->id}");

        return redirect()->back()->with('success', 'Compensation final approved successfully');
    }

    public function cancel(Compensation $compensation)
    {
        $user = Auth::user();

        $isOriginator = (int) $compensation->original_employee_id === (int) $user->id;
        $isSubstitute = (int) $compensation->substitute_employee_id === (int) $user->id;

        if (! $isOriginator && ! $isSubstitute && ! $this->inScope($compensation)) {
            abort(403, 'You are not allowed to cancel this compensation record.');
        }

        if (in_array($compensation->status, ['completed', 'approved', 'cancelled'])) {
            return redirect()->back()->with('error', 'Compensation cannot be cancelled at current status');
        }

        $compensation->update(['status' => 'cancelled']);
        audit_log('compensation_cancel', "Cancelled compensation #{$compensation->id}");

        return redirect()->back()->with('success', 'Compensation cancelled');
    }
}
