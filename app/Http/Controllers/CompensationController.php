<?php

namespace App\Http\Controllers;

use App\Models\Compensation;
use App\Models\Employee;
use App\Models\SubstitutionDuty;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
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

        if ($user->actsAsHOD()) {
            return $user->managesDepartment($compensation->originalEmployee?->department_id !== null ? (int) $compensation->originalEmployee->department_id : null)
                || $user->managesDepartment($compensation->substituteEmployee?->department_id !== null ? (int) $compensation->substituteEmployee->department_id : null);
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
        $hodDeptIds = $user->actsAsHOD() ? $user->managedDepartmentIds() : [];
        $activeSemester = strtolower(trim((string) setting('academic_semester', 'Odd')));
        $semVariants = array_values(array_unique([$activeSemester, ucfirst($activeSemester), strtoupper($activeSemester)]));

        $compensations = Compensation::query()
            ->leftJoin('employees as orig', 'orig.id', '=', 'compensation.original_employee_id')
            ->leftJoin('employees as sub', 'sub.id', '=', 'compensation.substitute_employee_id')
            ->leftJoin('classes as cls', 'cls.id', '=', 'compensation.class_id')
            ->leftJoin('subjects as subj', 'subj.id', '=', 'compensation.subject_id')
            ->when($activeSemester === 'odd', fn ($q) => $q->where(function ($q) use ($semVariants) {
                $q->whereNull('subj.sem_mode')
                    ->orWhere('subj.sem_mode', '')
                    ->orWhereIn('subj.sem_mode', $semVariants);
            }), fn ($q) => $q->whereIn('subj.sem_mode', $semVariants))
            ->when($user->isStaff() && !$user->actsAsHOD(), fn ($q) => $q->where(function ($q) use ($user) {
                $q->where('compensation.original_employee_id', $user->id)
                    ->orWhere('compensation.substitute_employee_id', $user->id);
            }))
            ->when($user->actsAsHOD(), fn ($q) => $q->where(function ($q) use ($user, $hodDeptIds) {
                $q->whereIn('orig.department_id', $hodDeptIds)
                    ->orWhereIn('sub.department_id', $hodDeptIds)
                    ->orWhere('compensation.substitute_employee_id', $user->id)
                    ->orWhere('compensation.original_employee_id', $user->id);
            }))
            ->orderByDesc('compensation.leave_date')
            ->limit(500)
            ->toBase()
            ->get([
                'compensation.id',
                'compensation.original_employee_id',
                'compensation.substitute_employee_id',
                'compensation.class_id',
                'compensation.subject_id',
                'compensation.day_of_week',
                'compensation.period_no',
                'compensation.leave_date',
                'compensation.compensation_date',
                'compensation.compensation_period',
                'compensation.status',
                'orig.name as orig_name',
                'sub.name as sub_name',
                'cls.name as class_name',
                'subj.name as subject_name',
            ])
            ->map(fn ($c) => [
                'id' => (int) $c->id,
                'original_employee_id' => $c->original_employee_id !== null ? (int) $c->original_employee_id : null,
                'substitute_employee_id' => $c->substitute_employee_id !== null ? (int) $c->substitute_employee_id : null,
                'class_id' => $c->class_id !== null ? (int) $c->class_id : null,
                'subject_id' => $c->subject_id !== null ? (int) $c->subject_id : null,
                'day_of_week' => (int) $c->day_of_week,
                'period_no' => (int) $c->period_no,
                'leave_date' => $c->leave_date ? date('d/m/Y', strtotime((string) $c->leave_date)) : null,
                'compensation_date' => $c->compensation_date ? date('d/m/Y', strtotime((string) $c->compensation_date)) : null,
                'compensation_date_iso' => $c->compensation_date ? substr((string) $c->compensation_date, 0, 10) : null,
                'compensation_period' => $c->compensation_period,
                'status' => $c->status,
                'original_employee' => $c->orig_name !== null ? ['id' => (int) $c->original_employee_id, 'name' => $c->orig_name] : null,
                'substitute_employee' => $c->sub_name !== null ? ['id' => (int) $c->substitute_employee_id, 'name' => $c->sub_name] : null,
                'class' => $c->class_name !== null ? ['id' => (int) $c->class_id, 'name' => $c->class_name] : null,
                'subject' => $c->subject_name !== null ? ['id' => (int) $c->subject_id, 'name' => $c->subject_name] : null,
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
            ->map(fn ($s) => ['id' => $s['id'], 'name' => $s['name']])
            ->values();

        $employees = collect(ReferenceCache::activeEmployees())
            ->map(fn ($e) => ['id' => $e['id'], 'name' => $e['name']])
            ->values();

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

        $duty = SubstitutionDuty::with(['originalEmployee:id,department_id', 'substituteEmployee:id,department_id'])
            ->findOrFail($data['substitution_id']);

        if ($duty->compensated || ($duty->status ?? 'pending') === 'cancelled') {
            return redirect()->back()->with('error', 'This substitution duty has already been compensated or cancelled.');
        }

        if ((int) $data['original_employee_id'] !== (int) $duty->substitute_employee_id
            || (int) $data['substitute_employee_id'] !== (int) $duty->original_employee_id) {
            abort(422, 'Compensation staff must match the referenced substitution duty.');
        }

        if ($user->actsAsHOD()) {
            if (! $user->managesDepartment($duty->originalEmployee?->department_id !== null ? (int) $duty->originalEmployee->department_id : null)
                && ! $user->managesDepartment($duty->substituteEmployee?->department_id !== null ? (int) $duty->substituteEmployee->department_id : null)) {
                abort(403, 'You can only manage compensations within your department.');
            }
        } elseif ($user->isStaff()) {
            if ((int) $user->id !== (int) $duty->original_employee_id && (int) $user->id !== (int) $duty->substitute_employee_id) {
                abort(403, 'You can only raise compensation for your own substitution duties.');
            }
        } elseif (! $user->isManagement()) {
            abort(403, 'Unauthorized');
        }

        $substitutionId = $duty->id;
        unset($data['substitution_id']);
        $data['status'] = 'pending';

        DB::transaction(function () use ($data, $duty) {
            Compensation::create($data);
            $duty->update(['compensated' => true]);
        });
        \App\Services\NotificationService::notifyMany(
            [(int) $data['original_employee_id'], (int) $data['substitute_employee_id']],
            'Compensation Created',
            "A compensation payback record has been created for {$data['leave_date']} (Period {$data['period_no']}).",
            'info',
            '/compensations'
        );
        audit_log('compensation_create', "Created compensation for substitution #{$substitutionId} on {$data['leave_date']}");

        return redirect()->back()->with('success', 'Compensation record created successfully');
    }

    public function complete(Compensation $compensation)
    {
        $user = Auth::user();
        $isParty = (int) $compensation->substitute_employee_id === (int) $user->id
            || (int) $compensation->original_employee_id === (int) $user->id;

        if (! $isParty) {
            $this->ensureInScope($compensation);
        }

        if ($compensation->status !== 'pending') {
            return redirect()->back()->with('error', 'Compensation is already ' . $compensation->status);
        }

        $compensation->update(['status' => 'completed']);
        \App\Services\NotificationService::notifyMany(
            [(int) $compensation->original_employee_id, (int) $compensation->substitute_employee_id],
            'Compensation Completed',
            "Compensation #{$compensation->id} has been marked as completed.",
            'success',
            '/compensations'
        );
        audit_log('compensation_complete', "Completed compensation #{$compensation->id}");

        return redirect()->back()->with('success', 'Compensation marked as completed');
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
        \App\Services\NotificationService::notifyMany(
            [(int) $compensation->original_employee_id, (int) $compensation->substitute_employee_id],
            'Compensation Cancelled',
            "Compensation #{$compensation->id} has been cancelled.",
            'warning',
            '/compensations'
        );
        audit_log('compensation_cancel', "Cancelled compensation #{$compensation->id}");

        return redirect()->back()->with('success', 'Compensation cancelled');
    }

    public function update(Compensation $compensation)
    {
        if (! Auth::user()->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'original_employee_id' => 'required|integer|exists:employees,id',
            'substitute_employee_id' => 'required|integer|exists:employees,id|different:original_employee_id',
            'class_id' => 'required|integer|exists:classes,id',
            'subject_id' => 'required|integer|exists:subjects,id',
            'compensation_date' => 'nullable|date',
            'compensation_period' => 'nullable|integer|between:1,12',
            'status' => 'required|in:pending,completed,approved,cancelled',
        ]);

        $compensation->update($data);
        audit_log('compensation_update', "Admin updated compensation #{$compensation->id}");

        return redirect()->back()->with('success', 'Compensation updated successfully');
    }

    public function destroy(Compensation $compensation)
    {
        if (! Auth::user()->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $id = $compensation->id;
        $compensation->delete();
        audit_log('compensation_delete', "Admin deleted compensation #{$id}");

        return redirect()->back()->with('success', 'Compensation deleted successfully');
    }
}
