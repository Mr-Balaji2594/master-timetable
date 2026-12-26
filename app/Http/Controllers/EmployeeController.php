<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Rules\StrongPassword;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class EmployeeController extends Controller
{
    private function canModify(): bool
    {
        $user = Auth::user();
        return $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
    }

    /**
     * Roles the caller is allowed to grant.
     */
    private function assignableRoles(): array
    {
        return Auth::user()->assignableRoles();
    }

    /**
     * Blocks acting on an account with more authority than the caller.
     */
    private function ensureCanManage(Employee $target): void
    {
        if (! Auth::user()->canManageAccount($target)) {
            abort(403, 'You cannot manage an account with equal or higher privileges.');
        }
    }

    public function index()
    {
        $user = Auth::user();

        $employees = Employee::select(['id', 'emp_id', 'department_id', 'name', 'email', 'designation', 'mode', 'role', 'is_active'])
            ->with('department:id,name')
            ->when(!$user->isAdmin(), fn($q) => $q->where('is_active', true))
            ->when(ctype_digit((string) request('department_id')), fn($q) => $q->where('department_id', (int) request('department_id')))
            ->when(
                !$user->isAdmin() && !$user->isPrincipal() && !$user->isVicePrincipal(),
                fn($q) => $q->whereIn('department_id', $user->managedDepartmentIds())
            )
            ->orderBy('emp_id')
            ->limit(1000)
            ->get()
            ->map(fn($e) => [
                'id' => $e->id,
                'emp_id' => $e->emp_id,
                'department_id' => $e->department_id,
                'name' => $e->name,
                'email' => $e->email,
                'designation' => $e->designation,
                'mode' => $e->mode ?? 'permanent',
                'role' => $e->role,

                'is_active' => $e->is_active,
                'department' => $e->department ? ['id' => $e->department->id, 'name' => $e->department->name] : null,
            ]);

        $departments = array_map(
            fn ($d) => ['id' => $d['id'], 'name' => $d['name']],
            ReferenceCache::departments()
        );

        return Inertia::render('Employees/Index', [
            'employees' => $employees,
            'departments' => $departments,
            'filters' => request()->only(['department_id']),
            'assignableRoles' => $this->assignableRoles(),
            'configuredRoles' => Employee::configuredRoles(),
            'configuredDesignations' => Employee::configuredDesignations(),
        ]);
    }

    public function store()
    {
        if (! $this->canModify()) {
            abort(403, 'Unauthorized');
        }

        $assignable = $this->assignableRoles();

        if ($assignable === []) {
            abort(403, 'You are not allowed to create accounts.');
        }

        $data = request()->validate([
            'emp_id' => 'required|string|max:20|unique:employees,emp_id',
            'department_id' => 'required|integer|exists:departments,id',
            'name' => 'required|string|max:100',
            'email' => 'required|email|max:100|unique:employees,email',
            'designation' => 'nullable|string|max:50',
            'mode' => 'nullable|string|in:permanent,temporary,contract',
            'role' => ['required', 'string', Rule::in($assignable)],
            'password' => ['required', 'string', new StrongPassword],
        ]);

        $data['password'] = Hash::make($data['password']);
        $data['designation'] = $data['designation'] ?? '';
        $data['is_active'] = true;
        $data['mode'] = $data['mode'] ?? 'permanent';
        $data['must_change_password'] = true;

        $data += [
            'casual_leave_limit' => (int) setting('default_casual_leave_limit', 12),
            'medical_leave_limit' => (int) setting('default_medical_leave_limit', 10),
            'onduty_leave_limit' => (int) setting('default_onduty_leave_limit', 5),
            'early_permission_limit' => (int) setting('default_early_permission_limit', 2),
            'late_permission_limit' => (int) setting('default_late_permission_limit', 2),
            'deputation_limit' => (int) setting('default_deputation_limit', 5),
            'earned_leave_limit' => (int) setting('default_earned_leave_limit', 0),
        ];

        Employee::create($data);
        audit_log('employee_create', "Created employee: {$data['emp_id']} - {$data['name']}");

        return redirect()->back()->with('success', 'Employee created successfully');
    }

    public function update(Employee $employee)
    {
        if (! $this->canModify()) {
            abort(403, 'Unauthorized');
        }

        $user = Auth::user();
        $isSelf = $employee->id === $user->id;

        if (! $isSelf) {
            $this->ensureCanManage($employee);
        }

        $assignable = $this->assignableRoles();

        // When editing yourself the submitted role is discarded below, so it only
        // has to be a syntactically valid value the form is allowed to send.
        $roleRule = $isSelf
            ? Rule::in(array_keys(Employee::allRoleLevels()))
            : Rule::in($assignable);

        $data = request()->validate([
            'emp_id' => 'required|string|max:20|unique:employees,emp_id,' . $employee->id,
            'department_id' => 'required|integer|exists:departments,id',
            'name' => 'required|string|max:100',
            'email' => 'nullable|email|max:100|unique:employees,email,' . $employee->id,
            'designation' => 'nullable|string|max:50',
            'mode' => 'nullable|string|in:permanent,temporary,contract',
            'role' => ['required', 'string', $roleRule],
            'is_active' => 'boolean',
        ]);

        if ($isSelf) {
            // Never allow granting yourself a new role or toggling your own
            // account status through this endpoint.
            unset($data['role'], $data['is_active']);
        }

        if (request('password')) {
            request()->validate(['password' => ['string', new StrongPassword]]);
            $data['password'] = Hash::make(request('password'));
            $data['must_change_password'] = true;
            $employee->remember_token = null;
        }

        $data['designation'] = $data['designation'] ?? '';

        $employee->update($data);
        audit_log('employee_update', "Updated employee: {$data['emp_id']} - {$data['name']}");

        return redirect()->back()->with('success', 'Employee updated successfully');
    }

    public function destroy(Employee $employee)
    {
        $user = Auth::user();
        if (! $user->isAdmin() || $user->id === $employee->id) {
            abort(403, 'Unauthorized');
        }

        $this->ensureCanManage($employee);

        $employee->delete();
        audit_log('employee_delete', "Deleted employee: {$employee->emp_id} - {$employee->name}");

        return redirect()->back()->with('success', 'Employee deleted successfully');
    }

    public function resetPassword(Employee $employee)
    {
        $user = Auth::user();
        if (! $user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $this->ensureCanManage($employee);

        $tempPassword = generate_temp_password();
        $employee->forceFill([
            'password' => Hash::make($tempPassword),
            'must_change_password' => true,
            'remember_token' => null,
        ])->save();
        audit_log('employee_password_reset', "Reset password for employee: {$employee->emp_id}");

        return redirect()->back()->with('success', "Temporary password set for {$employee->emp_id}: {$tempPassword}");
    }

    public function toggleStatus(Employee $employee)
    {
        if (! $this->canModify()) {
            abort(403, 'Unauthorized');
        }

        // Prevent deactivating your own account
        if ($employee->id === Auth::id()) {
            return redirect()->back()->with('error', 'You cannot change your own account status.');
        }

        $this->ensureCanManage($employee);

        $newStatus = ! $employee->is_active;
        $payload = ['is_active' => $newStatus];
        if (! $newStatus) {
            $payload['remember_token'] = null;
        }
        $employee->forceFill($payload)->save();

        $statusLabel = $newStatus ? 'activated' : 'deactivated';
        audit_log('employee_status_change', "Employee {$employee->emp_id} ({$employee->name}) {$statusLabel}");

        return redirect()->back()->with('success', "Employee {$employee->name} has been {$statusLabel}.");
    }
}
