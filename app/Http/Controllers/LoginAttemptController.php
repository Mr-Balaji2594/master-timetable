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
        $cutoff = now()->subMinutes(login_lockout_minutes())->toDateTimeString();
        $maxFailed = max_failed_login_attempts();

        $grouped = LoginAttempt::where('success', false)
            ->where('attempted_at', '>=', now()->subHours(24))
            ->when($search, fn($q, $v) => $q->where('emp_id', 'like', '%' . like_escape($v) . '%'))
            ->toBase()
            ->selectRaw(
                'emp_id, COUNT(*) as total_failures, SUM(CASE WHEN attempted_at > ? THEN 1 ELSE 0 END) as recent_failures, MAX(attempted_at) as last_attempt_at',
                [$cutoff]
            )
            ->groupBy('emp_id')
            ->get();

        $employeeNames = $grouped->isEmpty()
            ? collect()
            : Employee::whereIn('emp_id', $grouped->pluck('emp_id')->all())
                ->pluck('name', 'emp_id');

        $attempts = $grouped
            ->map(function ($row) use ($employeeNames, $maxFailed) {
                $recentFailures = (int) $row->recent_failures;
                $lastTs = strtotime((string) $row->last_attempt_at) ?: 0;

                return [
                    'emp_id' => $row->emp_id,
                    'employee_name' => $employeeNames[$row->emp_id] ?? '—',
                    'recent_failures' => $recentFailures,
                    'total_failures' => (int) $row->total_failures,
                    'locked' => $recentFailures >= $maxFailed,
                    'last_attempt' => $lastTs ? date('d/m/Y H:i:s', $lastTs) : '—',
                    '_last_ts' => $lastTs,
                ];
            })
            ->sortByDesc(fn($a) => [$a['locked'], $a['_last_ts']])
            ->map(function ($a) {
                unset($a['_last_ts']);
                return $a;
            })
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
