<?php

namespace App\Http\Controllers;

use App\Models\Compensation;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\SubstitutionDuty;
use App\Services\ReferenceCache;
use App\Services\ReportCache;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;

class MonthlyReportController extends Controller
{
    private function buildReportData(string $month): array
    {
        $user = Auth::user();
        $isFullAccess = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin();
        $hodDeptIds = $user->isHOD() ? $user->managedDepartmentIds() : [];

        try {
            $start = Carbon::createFromFormat('Y-m', $month)->startOfMonth();
        } catch (\Throwable) {
            $start = now()->startOfMonth();
            $month = $start->format('Y-m');
        }
        $end = $start->copy()->endOfMonth();
        $startDate = $start->toDateString();
        $endDate = $end->toDateString();

        $scopeKey = $isFullAccess
            ? 'all'
            : ($user->isHOD() ? 'hod_' . implode('_', $hodDeptIds) : 'emp_' . $user->id);

        return ReportCache::remember("monthly_report.{$month}.{$scopeKey}", 300, function () use ($user, $hodDeptIds, $start, $startDate, $endDate, $month, $isFullAccess) {

        $employees = Employee::query()
            ->with('department:id,name')
            ->where('is_active', true)
            ->whereNotIn('role', ['admin'])
            ->when($user->isStaff(), fn ($q) => $q->where('id', $user->id))
            ->when($user->isHOD(), fn ($q) => $q->whereIn('department_id', $hodDeptIds))
            ->orderBy('name')
            ->get(['id', 'emp_id', 'name', 'designation', 'department_id', 'role']);

        $empIds = $employees->pluck('id')->all();

        $leaves = LeaveRequest::query()
            ->whereIn('employee_id', $empIds)
            ->where('status', 'approved')
            ->whereDate('leave_date', '>=', $startDate)
            ->whereDate('leave_date', '<=', $endDate)
            ->toBase()
            ->get(['employee_id', 'nature', 'days']);

        $leaveByEmp = [];
        foreach ($leaves as $l) {
            $eid = (int) $l->employee_id;
            $nature = (string) $l->nature;
            $days = (float) ($l->days ?? 0);
            $leaveByEmp[$eid][$nature] = ($leaveByEmp[$eid][$nature] ?? 0) + $days;
        }

        $subsTaken = SubstitutionDuty::query()
            ->whereIn('substitute_employee_id', $empIds)
            ->whereIn('status', ['pending', 'completed'])
            ->whereDate('leave_date', '>=', $startDate)
            ->whereDate('leave_date', '<=', $endDate)
            ->selectRaw('substitute_employee_id as emp_id, COUNT(*) as cnt')
            ->groupBy('substitute_employee_id')
            ->pluck('cnt', 'emp_id');

        $subsGiven = SubstitutionDuty::query()
            ->whereIn('original_employee_id', $empIds)
            ->whereIn('status', ['pending', 'completed'])
            ->whereDate('leave_date', '>=', $startDate)
            ->whereDate('leave_date', '<=', $endDate)
            ->selectRaw('original_employee_id as emp_id, COUNT(*) as cnt')
            ->groupBy('original_employee_id')
            ->pluck('cnt', 'emp_id');

        $compTable = Schema::hasTable('compensation')
            ? 'compensation'
            : (Schema::hasTable('compensations') ? 'compensations' : null);

        $compCompleted = $compTable
            ? DB::table($compTable)
                ->whereIn('substitute_employee_id', $empIds)
                ->whereIn('status', ['completed', 'approved'])
                ->whereDate('leave_date', '>=', $startDate)
                ->whereDate('leave_date', '<=', $endDate)
                ->selectRaw('substitute_employee_id as emp_id, COUNT(*) as cnt')
                ->groupBy('substitute_employee_id')
                ->pluck('cnt', 'emp_id')
            : collect();

        $rows = $employees->map(function ($e) use ($leaveByEmp, $subsTaken, $subsGiven, $compCompleted) {
            $eid = (int) $e->id;
            $lv = $leaveByEmp[$eid] ?? [];
            $cl = (float) ($lv['casual'] ?? 0);
            $ml = (float) ($lv['medical'] ?? 0);
            $od = (float) ($lv['onduty'] ?? 0);
            $el = (float) ($lv['earned'] ?? 0);
            $dep = (float) ($lv['deputation'] ?? 0);
            $lop = (float) ($lv['loss_of_pay'] ?? 0);
            $earlyPerm = (float) ($lv['early_permission'] ?? 0);
            $latePerm = (float) ($lv['late_permission'] ?? 0);

            return [
                'id' => $eid,
                'emp_id' => $e->emp_id,
                'name' => $e->name,
                'designation' => $e->designation ?? '',
                'department_id' => $e->department_id !== null ? (int) $e->department_id : null,
                'department_name' => $e->department?->name ?? '—',
                'casual' => $cl,
                'medical' => $ml,
                'onduty' => $od,
                'earned' => $el,
                'deputation' => $dep,
                'lop' => $lop,
                'early_permission' => $earlyPerm,
                'late_permission' => $latePerm,
                'total_leave_days' => round($cl + $ml + $od + $el + $dep + $lop, 1),
                'subs_covered' => (int) ($subsTaken[$eid] ?? 0),
                'subs_given' => (int) ($subsGiven[$eid] ?? 0),
                'compensations_done' => (int) ($compCompleted[$eid] ?? 0),
            ];
        })->values();

        $departments = collect(ReferenceCache::departments())
            ->when($user->isHOD(), fn ($c) => $c->filter(fn ($d) => in_array((int) $d['id'], $hodDeptIds, true)))
            ->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])
            ->values();

        return [
            'month' => $month,
            'monthLabel' => $start->format('F Y'),
            'rows' => $rows,
            'departments' => $departments,
            'isFullAccess' => $isFullAccess,
        ];
        });
    }

    public function index()
    {
        $month = (string) request('month', now()->format('Y-m'));

        return Inertia::render('MonthlyReport/Index', $this->buildReportData($month));
    }

    public function export()
    {
        $month = (string) request('month', now()->format('Y-m'));
        $deptId = request('department_id');
        $data = $this->buildReportData($month);

        $rows = $data['rows'];
        if ($deptId !== null && $deptId !== '') {
            $rows = $rows->filter(fn ($r) => (string) $r['department_id'] === (string) $deptId)->values();
        }

        $filename = "monthly_hr_report_{$data['month']}.csv";
        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ];

        $callback = function () use ($rows) {
            $handle = fopen('php://output', 'w');
            fwrite($handle, "\xEF\xBB\xBF");

            fputcsv($handle, [
                'Emp ID', 'Name', 'Designation', 'Department',
                'CL', 'ML', 'OD', 'EL', 'Deputation', 'LOP',
                'Early Perm (hrs)', 'Late Perm (hrs)', 'Total Leave Days',
                'Subs Covered', 'Subs Given', 'Compensations Done',
            ]);

            foreach ($rows as $r) {
                fputcsv($handle, array_map(self::csvCell(...), [
                    $r['emp_id'],
                    $r['name'],
                    $r['designation'],
                    $r['department_name'],
                    $r['casual'],
                    $r['medical'],
                    $r['onduty'],
                    $r['earned'],
                    $r['deputation'],
                    $r['lop'],
                    $r['early_permission'],
                    $r['late_permission'],
                    $r['total_leave_days'],
                    $r['subs_covered'],
                    $r['subs_given'],
                    $r['compensations_done'],
                ]));
            }

            fclose($handle);
        };

        audit_log('monthly_report_export', "Exported monthly HR report for {$data['month']}");

        return response()->stream($callback, 200, $headers);
    }

    private static function csvCell(mixed $value): string
    {
        $value = (string) ($value ?? '');
        if ($value !== '' && preg_match('/\A[=+\-@\t\r]/', $value) === 1) {
            $value = "'" . $value;
        }

        return $value;
    }
}
