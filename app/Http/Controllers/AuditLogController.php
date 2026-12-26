<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Employee;
use Carbon\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;

class AuditLogController extends Controller
{
    public function index()
    {
        $user = Auth::user();
        if (!$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $filters = [
            'emp_id' => scalar_input('emp_id'),
            'action' => scalar_input('action'),
            'from_date' => scalar_input('from_date'),
            'to_date' => scalar_input('to_date'),
        ];

        $perPage = (int) request()->input('per_page', 25);
        if (!in_array($perPage, [25, 50, 100], true)) {
            $perPage = 25;
        }

        $search = trim((string) ($filters['emp_id'] ?? ''));
        $matchingEmpIds = [];
        if ($search !== '') {
            $escaped = like_escape($search);
            $matchingEmpIds = Employee::where('name', 'like', "%{$escaped}%")
                ->pluck('emp_id')
                ->all();
        }

        $logs = AuditLog::query()
            ->when($search !== '', function ($q) use ($search, $matchingEmpIds) {
                $escaped = like_escape($search);
                $q->where(function ($sub) use ($escaped, $matchingEmpIds) {
                    $sub->where('emp_id', 'like', "%{$escaped}%")
                        ->orWhere('details', 'like', "%{$escaped}%");
                    if ($matchingEmpIds !== []) {
                        $sub->orWhereIn('emp_id', $matchingEmpIds);
                    }
                });
            })
            ->when($filters['action'] !== null && $filters['action'] !== '', fn ($q, $v) => $q->where('action', $v))
            ->when(!empty($filters['from_date']), fn ($q, $v) => $q->where('created_at', '>=', $v . ' 00:00:00'))
            ->when(!empty($filters['to_date']), fn ($q, $v) => $q->where('created_at', '<=', $v . ' 23:59:59'))
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        $empNames = Employee::whereIn('emp_id', $logs->pluck('emp_id')->filter()->unique()->all())->pluck('name', 'emp_id');

        $logs->through(fn ($log) => [
            'id' => $log->id,
            'user_id' => $log->user_id,
            'emp_id' => $log->emp_id,
            'action' => $log->action,
            'details' => $log->details,
            'ip_address' => $log->ip_address,
            'user_agent' => $log->user_agent,
            'created_at' => Carbon::parse($log->created_at)->format('d/m/Y H:i:s'),
            'user' => $log->emp_id ? [
                'id' => $log->user_id,
                'emp_id' => $log->emp_id,
                'name' => $empNames[$log->emp_id] ?? null,
            ] : null,
        ]);

        $todayStart = now()->startOfDay()->toDateTimeString();
        // Cache only plain arrays/scalars. Laravel's file cache refuses to
        // unserialize objects (cache.serializable_classes = false), so caching
        // a stdClass or Collection would turn into __PHP_Incomplete_Class on
        // the next request.
        $summary = Cache::remember('audit_log_summary_v2', 120, function () use ($todayStart) {
            $row = AuditLog::toBase()
                ->selectRaw(
                    "COUNT(*) as total,
                    SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as today_count,
                    SUM(CASE WHEN action = 'login' THEN 1 ELSE 0 END) as logins,
                    SUM(CASE WHEN action IN ('login_blocked', 'login_locked', 'employee_delete', 'timetable_delete', 'lesson_plan_delete') THEN 1 ELSE 0 END) as critical_count",
                    [$todayStart]
                )
                ->first();

            return [
                'total' => (int) ($row->total ?? 0),
                'today' => (int) ($row->today_count ?? 0),
                'logins' => (int) ($row->logins ?? 0),
                'critical' => (int) ($row->critical_count ?? 0),
            ];
        });

        $actions = Cache::remember('audit_log_actions_v2', 900, function () {
            return AuditLog::toBase()
                ->select('action')
                ->distinct()
                ->orderBy('action')
                ->pluck('action')
                ->filter()
                ->values()
                ->all();
        });

        return Inertia::render('AuditLog/Index', [
            'logs' => $logs,
            'filters' => $filters,
            'perPage' => $perPage,
            'actions' => $actions,
            'summary' => $summary,
        ]);
    }
}
