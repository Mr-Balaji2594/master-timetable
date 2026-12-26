<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Services\ReferenceCache;
use App\Services\ReportCache;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class LeaveCalendarController extends Controller
{
    public function index()
    {
        $user = Auth::user();
        $month = (string) request('month', now()->format('Y-m'));

        try {
            $start = Carbon::createFromFormat('Y-m', $month)->startOfMonth();
        } catch (\Throwable) {
            $start = now()->startOfMonth();
            $month = $start->format('Y-m');
        }
        $end = $start->copy()->endOfMonth();
        $startStr = $start->toDateString();
        $endStr = $end->toDateString();

        $hodDeptIds = $user->isHOD() ? $user->managedDepartmentIds() : [];
        $deptEmployeeIds = $user->isHOD()
            ? Employee::whereIn('department_id', $hodDeptIds)->pluck('id')->all()
            : null;

        $scopeKey = $user->isStaff()
            ? 'emp_' . $user->id
            : ($user->isHOD() ? 'hod_' . implode('_', $hodDeptIds) : 'all');

        $byDate = ReportCache::remember("leave_calendar.{$month}.{$scopeKey}", 120, function () use ($user, $deptEmployeeIds, $start, $end, $startStr, $endStr) {
            $rows = LeaveRequest::query()
            ->with(['employee:id,emp_id,name,department_id', 'employee.department:id,name'])
            ->whereNotIn('status', ['rejected'])
            ->whereDate('leave_date', '<=', $endStr)
            ->where(function ($q) use ($startStr) {
                $q->where(function ($inner) use ($startStr) {
                    $inner->whereNull('due_date')->whereDate('leave_date', '>=', $startStr);
                })->orWhereDate('due_date', '>=', $startStr);
            })
            ->when($user->isStaff(), fn ($q) => $q->where('employee_id', $user->id))
            ->when($deptEmployeeIds !== null, fn ($q) => $q->whereIn('employee_id', $deptEmployeeIds))
            ->orderBy('leave_date')
            ->get(['id', 'employee_id', 'leave_date', 'due_date', 'nature', 'days', 'status', 'start_time', 'due_time']);

        $byDate = [];
        foreach ($rows as $l) {
            $lStart = $l->leave_date ? Carbon::parse($l->leave_date)->startOfDay() : null;
            if (! $lStart) {
                continue;
            }
            $lEnd = $l->due_date ? Carbon::parse($l->due_date)->startOfDay() : $lStart->copy();
            if ($lEnd->lt($lStart)) {
                $lEnd = $lStart->copy();
            }

            $cursor = $lStart->lt($start) ? $start->copy() : $lStart->copy();
            $limit = $lEnd->gt($end) ? $end->copy() : $lEnd->copy();

            while ($cursor->lte($limit)) {
                $key = $cursor->toDateString();
                $byDate[$key][] = [
                    'id' => (int) $l->id,
                    'employee_id' => (int) $l->employee_id,
                    'name' => $l->employee?->name ?? 'Unknown',
                    'department_id' => $l->employee?->department_id !== null ? (int) $l->employee->department_id : null,
                    'department_name' => $l->employee?->department?->name ?? '—',
                    'nature' => $l->nature,
                    'status' => $l->status ?: 'pending_hod',
                    'days' => (float) ($l->days ?? 1),
                ];
                $cursor->addDay();
            }
        }

            return $byDate;
        });

        $departments = collect(ReferenceCache::departments())
            ->when($user->isHOD(), fn ($c) => $c->filter(fn ($d) => in_array((int) $d['id'], $hodDeptIds, true)))
            ->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])
            ->values();

        return Inertia::render('LeaveCalendar/Index', [
            'month' => $month,
            'monthLabel' => $start->format('F Y'),
            'year' => (int) $start->year,
            'monthNum' => (int) $start->month,
            'daysInMonth' => (int) $start->daysInMonth,
            'firstDayOfWeek' => (int) $start->dayOfWeek, // 0=Sun..6=Sat
            'entriesByDate' => $byDate,
            'departments' => $departments,
        ]);
    }
}
