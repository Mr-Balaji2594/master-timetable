<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\LoginAttempt;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class LoginAttemptController extends Controller
{
    private function canManage(): bool
    {
        return Auth::user()->isAdmin();
    }

    public function index()
    {
        if (!$this->canManage()) {
            abort(403, 'Unauthorized');
        }

        $search = scalar_input('emp_id');
        $cutoff = now()->subMinutes(login_lockout_minutes());

        $attempts = LoginAttempt::where('success', false)
            ->where('attempted_at', '>=', now()->subHours(24))
            ->when($search, fn($q, $v) => $q->where('emp_id', 'like', '%' . like_escape($v) . '%'))
            ->get()
            ->groupBy('emp_id');

        $employeeNames = $attempts->isEmpty()
            ? collect()
            : Employee::whereIn('emp_id', $attempts->keys()->all())
                ->pluck('name', 'emp_id');

        $attempts = $attempts
            ->map(function ($rows) use ($cutoff, $employeeNames) {
                $recent = $rows->filter(fn($r) => $r->attempted_at > $cutoff);

                return [
                    'emp_id' => $rows->first()->emp_id,
                    'employee_name' => $employeeNames[$rows->first()->emp_id] ?? '—',
                    'recent_failures' => $recent->count(),
                    'total_failures' => $rows->count(),
                    'locked' => $recent->count() >= max_failed_login_attempts(),
                    'last_attempt' => $rows->max('attempted_at')->format('d/m/Y H:i:s'),
                ];
            })
            ->values()
            ->sortByDesc(fn($a) => [
                $a['locked'],
                strtotime(str_replace('/', '-', $a['last_attempt'])),
            ])
            ->values();

        return Inertia::render('LoginAttempts/Index', [
            'attempts' => $attempts,
            'filters' => request()->only(['emp_id']),
        ]);
    }

    public function reset(string $empId)
    {
        if (!$this->canManage()) {
            abort(403, 'Unauthorized');
        }

        LoginAttempt::where('emp_id', $empId)->where('success', false)->delete();
        audit_log('login_attempts_reset', "Reset failed login attempts for employee {$empId}");

        return redirect()->back()->with('success', "Login attempts reset for {$empId}");
    }

    public function resetAll()
    {
        if (!$this->canManage()) {
            abort(403, 'Unauthorized');
        }

        LoginAttempt::where('success', false)->delete();
        audit_log('login_attempts_reset', 'Reset all failed login attempts');

        return redirect()->back()->with('success', 'All failed login attempts reset');
    }
}
