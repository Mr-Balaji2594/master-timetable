<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class LeaveBalanceController extends Controller
{
    public function index()
    {
        $user = Auth::user();

        $employees = Employee::select([
                'id', 'emp_id', 'name', 'department_id',
                'total_leave_per_year', 'casual_leave_limit', 'medical_leave_limit',
                'onduty_leave_limit', 'early_permission_limit', 'late_permission_limit',
                'deputation_limit', 'earned_leave_limit',
                'casual_leave_availed', 'medical_leave_availed', 'onduty_leave_availed',
                'early_permission_availed', 'late_permission_availed',
                'deputation_availed', 'earned_leave_availed', 'loss_of_pay_availed',
            ])
            ->where('is_active', true)
            ->where('role', '!=', 'admin')
            ->when(!$user->isAdmin() && !$user->isPrincipal() && !$user->isVicePrincipal() && !$user->isOfficeAdmin(), fn($q) => $q->where('department_id', $user->department_id))
            ->orderBy('name')
            ->toBase()
            ->get()
            ->map(fn($e) => [
                'id' => $e->id,
                'emp_id' => $e->emp_id,
                'name' => $e->name,
                'department_id' => $e->department_id,
                'total_leave_per_year' => $e->total_leave_per_year,
                'casual_leave_limit' => $e->casual_leave_limit,
                'medical_leave_limit' => $e->medical_leave_limit,
                'onduty_leave_limit' => $e->onduty_leave_limit,
                'early_permission_limit' => $e->early_permission_limit,
                'late_permission_limit' => $e->late_permission_limit,
                'deputation_limit' => $e->deputation_limit,
                'earned_leave_limit' => $e->earned_leave_limit,
                'casual_leave_availed' => $e->casual_leave_availed,
                'medical_leave_availed' => $e->medical_leave_availed,
                'onduty_leave_availed' => $e->onduty_leave_availed,
                'early_permission_availed' => $e->early_permission_availed,
                'late_permission_availed' => $e->late_permission_availed,
                'deputation_availed' => $e->deputation_availed,
                'earned_leave_availed' => $e->earned_leave_availed,
                'loss_of_pay_availed' => $e->loss_of_pay_availed,
            ]);

        return Inertia::render('LeaveBalance/Index', ['employees' => $employees]);
    }

    public function update(Employee $employee)
    {
        $user = Auth::user();
        if (!$user->isAdmin() && !$user->isPrincipal() && !$user->isHOD()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'total_leave_per_year' => 'nullable|integer|min:0',
            'casual_leave_limit' => 'nullable|integer|min:0',
            'medical_leave_limit' => 'nullable|integer|min:0',
            'onduty_leave_limit' => 'nullable|integer|min:0',
            'early_permission_limit' => 'nullable|integer|min:0',
            'late_permission_limit' => 'nullable|integer|min:0',
            'deputation_limit' => 'nullable|integer|min:0',
            'earned_leave_limit' => 'nullable|integer|min:0',
            'casual_leave_availed' => 'nullable|numeric|min:0',
            'medical_leave_availed' => 'nullable|integer|min:0',
            'onduty_leave_availed' => 'nullable|integer|min:0',
            'early_permission_availed' => 'nullable|numeric|min:0',
            'late_permission_availed' => 'nullable|numeric|min:0',
            'deputation_availed' => 'nullable|integer|min:0',
            'earned_leave_availed' => 'nullable|integer|min:0',
            'loss_of_pay_availed' => 'nullable|numeric|min:0',
        ]);

        $employee->update($data);
        audit_log('leave_balance_update', "Updated leave balance for employee {$employee->emp_id}");

        return redirect()->back()->with('success', 'Leave balance updated successfully');
    }

    public function reset()
    {
        $user = Auth::user();
        if (!$user->isAdmin() && !$user->isPrincipal()) {
            abort(403, 'Unauthorized');
        }

        Employee::query()->update([
            'casual_leave_availed' => 0,
            'medical_leave_availed' => 0,
            'onduty_leave_availed' => 0,
            'early_permission_availed' => 0,
            'late_permission_availed' => 0,
            'deputation_availed' => 0,
            'earned_leave_availed' => 0,
            'loss_of_pay_availed' => 0,
        ]);

        audit_log('leave_balance_reset', 'Reset all leave balances for new year');

        return redirect()->back()->with('success', 'All leave balances reset successfully');
    }
}
