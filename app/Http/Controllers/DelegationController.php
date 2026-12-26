<?php

namespace App\Http\Controllers;

use App\Models\ApprovalDelegation;
use App\Models\Employee;
use App\Services\NotificationService;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class DelegationController extends Controller
{
    private function authorizeManager(): void
    {
        $user = Auth::user();
        if (! $user || (! $user->isAdmin() && ! $user->isPrincipal() && ! $user->isVicePrincipal())) {
            abort(403, 'Only Admin, Principal, or Vice Principal can manage Acting HOD delegations.');
        }
    }

    public function index()
    {
        $this->authorizeManager();

        $delegations = ApprovalDelegation::query()
            ->with([
                'fromEmployee:id,emp_id,name,role,department_id',
                'fromEmployee.department:id,name',
                'toEmployee:id,emp_id,name,role,department_id',
                'toEmployee.department:id,name',
                'department:id,name',
            ])
            ->orderByDesc('is_active')
            ->orderByDesc('starts_on')
            ->get()
            ->map(function ($d) {
                $today = now()->toDateString();
                $s = $d->starts_on?->toDateString();
                $e = $d->ends_on?->toDateString();
                $isCurrent = $d->is_active && $s && $e && $today >= $s && $today <= $e;

                return [
                    'id' => (int) $d->id,
                    'from_employee_id' => (int) $d->from_employee_id,
                    'from_name' => $d->fromEmployee?->name,
                    'from_emp_id' => $d->fromEmployee?->emp_id,
                    'to_employee_id' => (int) $d->to_employee_id,
                    'to_name' => $d->toEmployee?->name,
                    'to_emp_id' => $d->toEmployee?->emp_id,
                    'department_id' => $d->department_id !== null ? (int) $d->department_id : null,
                    'department_name' => $d->department?->name ?? $d->fromEmployee?->department?->name ?? 'All',
                    'starts_on' => $s,
                    'ends_on' => $e,
                    'reason' => $d->reason,
                    'is_active' => (bool) $d->is_active,
                    'is_current' => $isCurrent,
                ];
            })
            ->values();

        $hods = Employee::where('is_active', true)->where('role', 'hod')->orderBy('name')->get(['id', 'emp_id', 'name', 'department_id']);
        $staff = Employee::where('is_active', true)->whereIn('role', ['staff', 'hod', 'vice_principal'])->orderBy('name')->get(['id', 'emp_id', 'name', 'role', 'department_id']);
        $departments = collect(ReferenceCache::departments())->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])->values();

        return Inertia::render('Delegations/Index', [
            'delegations' => $delegations,
            'hods' => $hods,
            'staff' => $staff,
            'departments' => $departments,
        ]);
    }

    public function store()
    {
        $this->authorizeManager();

        $data = request()->validate([
            'from_employee_id' => ['required', 'integer', 'exists:employees,id'],
            'to_employee_id' => ['required', 'integer', 'exists:employees,id', 'different:from_employee_id'],
            'department_id' => ['nullable', 'integer', 'exists:departments,id'],
            'starts_on' => ['required', 'date'],
            'ends_on' => ['required', 'date', 'after_or_equal:starts_on'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $delegation = ApprovalDelegation::create([
            'from_employee_id' => (int) $data['from_employee_id'],
            'to_employee_id' => (int) $data['to_employee_id'],
            'department_id' => ! empty($data['department_id']) ? (int) $data['department_id'] : null,
            'starts_on' => $data['starts_on'],
            'ends_on' => $data['ends_on'],
            'reason' => $data['reason'] ?? null,
            'is_active' => true,
            'created_by' => (int) Auth::id(),
        ]);

        $from = Employee::find($delegation->from_employee_id);
        NotificationService::notify(
            (int) $delegation->to_employee_id,
            'Acting HOD Delegation Assigned',
            "You have been delegated {$from?->name}'s HOD approval scope from {$data['starts_on']} to {$data['ends_on']}.",
            'warning',
            '/leave'
        );

        audit_log('delegation_create', "Delegated HOD #{$delegation->from_employee_id} to #{$delegation->to_employee_id} ({$data['starts_on']} to {$data['ends_on']})");
        \Illuminate\Support\Facades\Cache::forget('emp.delegated_depts.' . $delegation->to_employee_id);
        \App\Services\UserAlertService::forget((int) $delegation->to_employee_id);

        return redirect()->back()->with('success', 'Acting HOD delegation created and staff notified.');
    }

    public function update(ApprovalDelegation $delegation)
    {
        $this->authorizeManager();

        $data = request()->validate([
            'from_employee_id' => ['required', 'integer', 'exists:employees,id'],
            'to_employee_id' => ['required', 'integer', 'exists:employees,id', 'different:from_employee_id'],
            'department_id' => ['nullable', 'integer', 'exists:departments,id'],
            'starts_on' => ['required', 'date'],
            'ends_on' => ['required', 'date', 'after_or_equal:starts_on'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $oldToId = (int) $delegation->to_employee_id;
        $delegation->update([
            'from_employee_id' => (int) $data['from_employee_id'],
            'to_employee_id' => (int) $data['to_employee_id'],
            'department_id' => ! empty($data['department_id']) ? (int) $data['department_id'] : null,
            'starts_on' => $data['starts_on'],
            'ends_on' => $data['ends_on'],
            'reason' => $data['reason'] ?? null,
        ]);

        \Illuminate\Support\Facades\Cache::forget('emp.delegated_depts.' . $oldToId);
        \Illuminate\Support\Facades\Cache::forget('emp.delegated_depts.' . $delegation->to_employee_id);
        \App\Services\UserAlertService::forget($oldToId);
        \App\Services\UserAlertService::forget((int) $delegation->to_employee_id);
        audit_log('delegation_update', "Updated delegation #{$delegation->id} ({$data['starts_on']} to {$data['ends_on']})");

        return redirect()->back()->with('success', 'Acting HOD delegation updated.');
    }

    public function toggle(ApprovalDelegation $delegation)
    {
        $this->authorizeManager();

        $delegation->update(['is_active' => ! $delegation->is_active]);
        \Illuminate\Support\Facades\Cache::forget('emp.delegated_depts.' . $delegation->to_employee_id);
        \App\Services\UserAlertService::forget((int) $delegation->to_employee_id);
        audit_log('delegation_toggle', "Set delegation #{$delegation->id} active=" . ($delegation->is_active ? '1' : '0'));

        return redirect()->back()->with('success', $delegation->is_active ? 'Delegation activated.' : 'Delegation revoked.');
    }

    public function destroy(ApprovalDelegation $delegation)
    {
        $this->authorizeManager();

        $toId = (int) $delegation->to_employee_id;
        $delegation->delete();
        \Illuminate\Support\Facades\Cache::forget('emp.delegated_depts.' . $toId);
        \App\Services\UserAlertService::forget($toId);
        audit_log('delegation_delete', "Deleted delegation #{$delegation->id}");

        return redirect()->back()->with('success', 'Delegation removed.');
    }
}
