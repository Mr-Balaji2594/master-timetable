<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use Illuminate\Support\Facades\Auth;

class ImpersonationController extends Controller
{
    public function start(Employee $employee)
    {
        $admin = Auth::user();
        if (! $admin || ! $admin->isAdmin()) {
            abort(403, 'Only administrators can preview as another user.');
        }

        if (session()->has('impersonator_id')) {
            return redirect()->back()->with('error', 'Return to your Admin account before switching to another user.');
        }

        if ((int) $employee->id === (int) $admin->id) {
            return redirect()->back()->with('error', 'You are already logged in as yourself.');
        }

        if (! $employee->is_active) {
            return redirect()->back()->with('error', 'Cannot impersonate an inactive user.');
        }

        session()->put('impersonator_id', (int) $admin->id);
        Auth::login($employee);
        request()->session()->regenerate();
        audit_log('impersonate_start', "Admin #{$admin->id} started viewing as employee #{$employee->id} ({$employee->name}, role: {$employee->role})");

        return redirect('/')->with('success', "Now viewing as {$employee->name} ({$employee->role}). Click Return to Admin when done.");
    }

    public function leave()
    {
        $impersonatorId = session()->pull('impersonator_id');
        if (! $impersonatorId) {
            return redirect('/');
        }

        $admin = Employee::find($impersonatorId);
        if (! $admin || ! $admin->isAdmin()) {
            Auth::logout();
            request()->session()->invalidate();
            request()->session()->regenerateToken();

            return redirect('/login')->with('error', 'Original admin session could not be restored.');
        }

        $prevUser = Auth::user();
        Auth::login($admin);
        request()->session()->regenerate();
        audit_log('impersonate_end', "Admin #{$admin->id} ended viewing as employee #" . ($prevUser?->id ?? '?'));

        return redirect('/employees')->with('success', 'Returned to your Admin account.');
    }
}
