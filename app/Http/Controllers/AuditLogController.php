<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Employee;
use Carbon\Carbon;
use Illuminate\Support\Facades\Auth;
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

        $logs = AuditLog::query()
            ->when($filters['emp_id'] !== null && $filters['emp_id'] !== '', fn($q, $v) => $q->where('emp_id', 'like', '%' . like_escape($v) . '%'))
            ->when($filters['action'] !== null && $filters['action'] !== '', fn($q, $v) => $q->where('action', 'like', '%' . like_escape($v) . '%'))
            ->when(!empty($filters['from_date']), fn($q, $v) => $q->where('created_at', '>=', $v . ' 00:00:00'))
            ->when(!empty($filters['to_date']), fn($q, $v) => $q->where('created_at', '<=', $v . ' 23:59:59'))
            ->orderByDesc('id')
            ->paginate(25);

        $empNames = Employee::whereIn('emp_id', $logs->pluck('emp_id')->filter())->pluck('name', 'emp_id');

        $logs->through(fn($log) => [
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

        return Inertia::render('AuditLog/Index', [
            'logs' => $logs,
            'filters' => $filters,
        ]);
    }
}
