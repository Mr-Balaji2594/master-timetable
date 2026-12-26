<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\BiometricAttendance;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Services\ReferenceCache;
use App\Services\ReportCache;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class AttendanceController extends Controller
{
    private const DEFAULT_GRACE_MINUTES = 15;

    private function canManageAttendance(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isOfficeAdmin());
    }

    private function canViewAll(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin());
    }

    private function scopedEmployeesQuery(?string $departmentFilter = null)
    {
        $user = Auth::user();
        $query = Employee::query()
            ->with('department:id,name')
            ->where('is_active', true)
            ->where('role', '!=', 'admin')
            ->orderBy('name');

        if ($this->canViewAll()) {
            if ($departmentFilter !== null && $departmentFilter !== '' && ctype_digit($departmentFilter)) {
                $query->where('department_id', (int) $departmentFilter);
            }
        } elseif ($user->isHOD()) {
            $deptIds = $user->managedDepartmentIds();
            $query->where(function ($q) use ($deptIds, $user) {
                $q->whereIn('department_id', $deptIds)->orWhere('id', $user->id);
            });
            if ($departmentFilter !== null && $departmentFilter !== '' && ctype_digit($departmentFilter)) {
                $query->where('department_id', (int) $departmentFilter);
            }
        } else {
            $query->where('id', $user->id);
        }

        return $query;
    }

    private function timeToMinutes(?string $hhmm): ?int
    {
        if (! $hhmm) {
            return null;
        }
        $parts = explode(':', trim($hhmm));
        if (count($parts) < 2 || ! is_numeric($parts[0]) || ! is_numeric($parts[1])) {
            return null;
        }

        return ((int) $parts[0]) * 60 + ((int) $parts[1]);
    }

    private function buildDailyData(string $date, $employees, int $startMins, int $endMins, int $graceMins): array
    {
        $empIds = $employees->pluck('id')->all();

        $isWorkingDay = true;
        $dayOrder = null;
        $dayRemarks = null;
        try {
            $cal = AcademicCalendar::where('calendar_date', $date)->first();
            if ($cal) {
                $isWorkingDay = (bool) $cal->is_working_day;
                $dayOrder = $cal->day_order;
                $dayRemarks = $cal->remarks;
            }
        } catch (\Throwable) {
            // Fall back to weekday check when attendance DB is unreachable.
            $isWorkingDay = Carbon::parse($date)->dayOfWeek !== Carbon::SUNDAY;
        }

        $punches = $empIds === []
            ? collect()
            : BiometricAttendance::whereIn('employee_id', $empIds)
                ->where('attendance_date', $date)
                ->get()
                ->keyBy('employee_id');

        $leaves = $empIds === []
            ? collect()
            : LeaveRequest::whereIn('employee_id', $empIds)
                ->where('status', 'approved')
                ->where('leave_date', '<=', $date)
                ->where(function ($q) use ($date) {
                    $q->where('due_date', '>=', $date)
                        ->orWhere(fn ($q2) => $q2->whereNull('due_date')->where('leave_date', '=', $date));
                })
                ->get(['employee_id', 'nature', 'days'])
                ->keyBy('employee_id');

        $rows = [];
        $summary = [
            'total' => 0,
            'present' => 0,
            'absent' => 0,
            'late' => 0,
            'early_out' => 0,
            'missing_punch' => 0,
            'on_leave' => 0,
            'alerts' => 0,
        ];

        foreach ($employees as $emp) {
            $p = $punches->get($emp->id);
            $l = $leaves->get($emp->id);
            $checkIn = $p?->check_in ? substr(trim($p->check_in), 0, 5) : null;
            $checkOut = $p?->check_out ? substr(trim($p->check_out), 0, 5) : null;
            $inMins = $this->timeToMinutes($checkIn);
            $outMins = $this->timeToMinutes($checkOut);

            $isLate = $inMins !== null && $inMins > ($startMins + $graceMins);
            $lateMinutes = $isLate ? ($inMins - $startMins) : 0;
            $isEarlyOut = $outMins !== null && $outMins < $endMins;
            $earlyMinutes = $isEarlyOut ? ($endMins - $outMins) : 0;
            $missingPunch = ($checkIn !== null && $checkOut === null) || ($checkIn === null && $checkOut !== null);

            $hasLeave = $l !== null && ! in_array($l->nature, ['early_permission', 'late_permission'], true);
            $hasPunch = $checkIn !== null || $checkOut !== null;

            $status = 'absent';
            $alert = null;

            if ($hasPunch) {
                $status = 'present';
                if ($hasLeave) {
                    $alert = 'Punched in on approved leave';
                } elseif ($missingPunch) {
                    $alert = $checkOut === null ? 'Missing check-out' : 'Missing check-in';
                }
            } elseif ($hasLeave) {
                $status = 'on_leave';
            } elseif (! $isWorkingDay) {
                $status = 'holiday';
            } else {
                $status = 'absent';
                $alert = 'Absent without approved leave';
            }

            $summary['total']++;
            if ($status === 'present') {
                $summary['present']++;
            } elseif ($status === 'on_leave') {
                $summary['on_leave']++;
            } elseif ($status === 'absent') {
                $summary['absent']++;
            }
            if ($isLate) {
                $summary['late']++;
            }
            if ($isEarlyOut) {
                $summary['early_out']++;
            }
            if ($missingPunch) {
                $summary['missing_punch']++;
            }
            if ($alert !== null) {
                $summary['alerts']++;
            }

            $rows[] = [
                'employee_id' => (int) $emp->id,
                'emp_id' => $emp->emp_id,
                'name' => $emp->name,
                'department_name' => $emp->department?->name ?? '—',
                'designation' => $emp->designation ?? '',
                'attendance_date' => $date,
                'check_in' => $checkIn,
                'check_out' => $checkOut,
                'status' => $status,
                'is_late' => $isLate,
                'late_minutes' => $lateMinutes,
                'is_early_out' => $isEarlyOut,
                'early_minutes' => $earlyMinutes,
                'missing_punch' => $missingPunch,
                'leave_nature' => $l?->nature,
                'alert' => $alert,
            ];
        }

        return [
            'rows' => $rows,
            'summary' => $summary,
            'dayMeta' => [
                'is_working_day' => $isWorkingDay,
                'day_order' => $dayOrder,
                'remarks' => $dayRemarks,
            ],
        ];
    }

    private function buildMonthlyData(string $month, $employees, int $startMins, int $endMins, int $graceMins): array
    {
        $start = Carbon::createFromFormat('Y-m', $month)->startOfMonth();
        $end = $start->copy()->endOfMonth();
        $today = now()->toDateString();
        $endCap = $end->toDateString() > $today ? $today : $end->toDateString();
        $startStr = $start->toDateString();
        $endStr = $end->toDateString();

        $empIds = $employees->pluck('id')->all();

        $workingDays = 0;
        try {
            $workingDays = AcademicCalendar::where('is_working_day', true)
                ->whereDate('calendar_date', '>=', $startStr)
                ->whereDate('calendar_date', '<=', $endCap)
                ->count();
        } catch (\Throwable) {
            $workingDays = 0;
        }
        if ($workingDays === 0 && $startStr <= $endCap) {
            for ($d = $start->copy(); $d->toDateString() <= $endCap; $d->addDay()) {
                if ($d->dayOfWeek !== Carbon::SUNDAY) {
                    $workingDays++;
                }
            }
        }

        $punches = $empIds === []
            ? collect()
            : BiometricAttendance::whereIn('employee_id', $empIds)
                ->whereDate('attendance_date', '>=', $startStr)
                ->whereDate('attendance_date', '<=', $endStr)
                ->get()
                ->groupBy('employee_id');

        $leaves = $empIds === []
            ? collect()
            : LeaveRequest::whereIn('employee_id', $empIds)
                ->where('status', 'approved')
                ->whereDate('leave_date', '>=', $startStr)
                ->whereDate('leave_date', '<=', $endStr)
                ->get(['employee_id', 'nature', 'days'])
                ->groupBy('employee_id');

        $rows = [];
        $summary = [
            'total_staff' => 0,
            'working_days' => $workingDays,
            'total_present' => 0,
            'total_late' => 0,
            'total_early_out' => 0,
            'total_missing' => 0,
            'total_leave_days' => 0,
        ];

        foreach ($employees as $emp) {
            $empPunches = $punches->get($emp->id, collect());
            $present = 0;
            $late = 0;
            $earlyOut = 0;
            $missing = 0;

            foreach ($empPunches as $p) {
                $ci = $this->timeToMinutes($p->check_in);
                $co = $this->timeToMinutes($p->check_out);
                if ($ci !== null || $co !== null) {
                    $present++;
                }
                if ($ci !== null && $ci > ($startMins + $graceMins)) {
                    $late++;
                }
                if ($co !== null && $co < $endMins) {
                    $earlyOut++;
                }
                if (($ci !== null && $co === null) || ($ci === null && $co !== null)) {
                    $missing++;
                }
            }

            $empLeaves = $leaves->get($emp->id, collect())
                ->reject(fn ($l) => in_array($l->nature, ['early_permission', 'late_permission'], true));
            $leaveDays = round((float) $empLeaves->sum('days'), 1);
            $absentEst = max(0.0, round($workingDays - $present - $leaveDays, 1));
            $pct = $workingDays > 0 ? min(100, round(($present / $workingDays) * 100, 1)) : 0;

            $summary['total_staff']++;
            $summary['total_present'] += $present;
            $summary['total_late'] += $late;
            $summary['total_early_out'] += $earlyOut;
            $summary['total_missing'] += $missing;
            $summary['total_leave_days'] += $leaveDays;

            $rows[] = [
                'employee_id' => (int) $emp->id,
                'emp_id' => $emp->emp_id,
                'name' => $emp->name,
                'department_name' => $emp->department?->name ?? '—',
                'working_days' => $workingDays,
                'present_days' => $present,
                'leave_days' => $leaveDays,
                'absent_days' => $absentEst,
                'late_count' => $late,
                'early_out_count' => $earlyOut,
                'missing_punch_count' => $missing,
                'attendance_percent' => $pct,
            ];
        }

        $summary['total_leave_days'] = round($summary['total_leave_days'], 1);

        return [
            'rows' => $rows,
            'summary' => $summary,
        ];
    }

    public function index()
    {
        $user = Auth::user();
        $tab = request('tab', 'daily') === 'monthly' ? 'monthly' : 'daily';
        $date = request('date', now()->toDateString());
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            $date = now()->toDateString();
        }
        $month = request('month', now()->format('Y-m'));
        if (! preg_match('/^\d{4}-\d{2}$/', $month)) {
            $month = now()->format('Y-m');
        }
        $deptFilter = request('department_id', '');
        $statusFilter = request('status', 'all');

        $startTime = (string) setting('period_start_time', '09:00');
        $endTime = (string) setting('college_end_time', '14:00');
        $startMins = $this->timeToMinutes($startTime) ?? 540;
        $endMins = $this->timeToMinutes($endTime) ?? 840;
        $graceMins = self::DEFAULT_GRACE_MINUTES;

        $scopeKey = $this->canViewAll()
            ? 'all_' . ($deptFilter ?: 'any')
            : ($user->isHOD() ? 'hod_' . implode('_', $user->managedDepartmentIds()) . '_' . ($deptFilter ?: 'any') : 'emp_' . $user->id);

        $cacheName = $tab === 'monthly'
            ? "attendance.monthly.{$month}.{$scopeKey}"
            : "attendance.daily.{$date}.{$scopeKey}";

        $payload = ReportCache::remember($cacheName, 60, function () use ($tab, $month, $date, $deptFilter, $startMins, $endMins, $graceMins) {
            $employees = $this->scopedEmployeesQuery($deptFilter)->get(['id', 'emp_id', 'name', 'department_id', 'designation']);

            return $tab === 'monthly'
                ? $this->buildMonthlyData($month, $employees, $startMins, $endMins, $graceMins)
                : $this->buildDailyData($date, $employees, $startMins, $endMins, $graceMins);
        });

        $departments = [];
        if ($this->canViewAll()) {
            $departments = collect(ReferenceCache::departments())->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])->values();
        } elseif ($user->isHOD()) {
            $managedIds = $user->managedDepartmentIds();
            $departments = collect(ReferenceCache::departments())
                ->filter(fn ($d) => in_array((int) $d['id'], $managedIds, true))
                ->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])
                ->values();
        }

        return Inertia::render('Attendance/Index', [
            'tab' => $tab,
            'date' => $date,
            'month' => $month,
            'departmentId' => $deptFilter,
            'statusFilter' => $statusFilter,
            'rows' => $payload['rows'],
            'summary' => $payload['summary'],
            'dayMeta' => $payload['dayMeta'] ?? null,
            'departments' => $departments,
            'startTime' => $startTime,
            'endTime' => $endTime,
            'graceMinutes' => $graceMins,
            'canManage' => $this->canManageAttendance(),
            'canViewAll' => $this->canViewAll() || $user->isHOD(),
            'isAdmin' => $user->isAdmin(),
        ]);
    }

    public function quickPunch()
    {
        if (! $this->canManageAttendance()) {
            abort(403, 'Only Admin or Office Admin can update attendance punches.');
        }

        $data = request()->validate([
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'attendance_date' => ['required', 'date'],
            'check_in' => ['nullable', 'date_format:H:i'],
            'check_out' => ['nullable', 'date_format:H:i'],
        ]);

        if (empty($data['check_in']) && empty($data['check_out'])) {
            return redirect()->back()->with('error', 'Provide at least a Check-In or Check-Out time.');
        }

        $dateStr = Carbon::parse($data['attendance_date'])->toDateString();

        BiometricAttendance::updateOrCreate(
            [
                'employee_id' => (int) $data['employee_id'],
                'attendance_date' => $dateStr,
            ],
            [
                'check_in' => ! empty($data['check_in']) ? $data['check_in'] : null,
                'check_out' => ! empty($data['check_out']) ? $data['check_out'] : null,
            ]
        );

        audit_log('attendance_punch_update', "Updated biometric punch for employee #{$data['employee_id']} on {$dateStr}");

        return redirect()->back()->with('success', 'Attendance punch saved successfully.');
    }

    public function exportCsv()
    {
        $tab = request('tab', 'daily') === 'monthly' ? 'monthly' : 'daily';
        $date = request('date', now()->toDateString());
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            $date = now()->toDateString();
        }
        $month = request('month', now()->format('Y-m'));
        if (! preg_match('/^\d{4}-\d{2}$/', $month)) {
            $month = now()->format('Y-m');
        }
        $deptFilter = request('department_id', '');

        $startMins = $this->timeToMinutes((string) setting('period_start_time', '09:00')) ?? 540;
        $endMins = $this->timeToMinutes((string) setting('college_end_time', '14:00')) ?? 840;
        $graceMins = self::DEFAULT_GRACE_MINUTES;

        $employees = $this->scopedEmployeesQuery($deptFilter)->get(['id', 'emp_id', 'name', 'department_id', 'designation']);
        $payload = $tab === 'monthly'
            ? $this->buildMonthlyData($month, $employees, $startMins, $endMins, $graceMins)
            : $this->buildDailyData($date, $employees, $startMins, $endMins, $graceMins);

        $filename = $tab === 'monthly' ? "attendance_monthly_{$month}.csv" : "attendance_daily_{$date}.csv";

        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ];

        $csvCell = static function (mixed $value): string {
            $str = (string) ($value ?? '');
            if ($str !== '' && preg_match('/\A[=+\-@\t\r]/', $str) === 1) {
                $str = "'" . $str;
            }

            return $str;
        };

        $callback = function () use ($tab, $payload, $csvCell) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");

            if ($tab === 'monthly') {
                fputcsv($out, ['Emp ID', 'Name', 'Department', 'Working Days', 'Present', 'Leave Days', 'Est. Absent', 'Late Count', 'Early-Out Count', 'Missing Punches', 'Attendance %']);
                foreach ($payload['rows'] as $r) {
                    fputcsv($out, array_map($csvCell, [
                        $r['emp_id'], $r['name'], $r['department_name'],
                        $r['working_days'], $r['present_days'], $r['leave_days'], $r['absent_days'],
                        $r['late_count'], $r['early_out_count'], $r['missing_punch_count'], $r['attendance_percent'],
                    ]));
                }
            } else {
                fputcsv($out, ['Emp ID', 'Name', 'Department', 'Date', 'Check In', 'Check Out', 'Status', 'Late (mins)', 'Early Out (mins)', 'Leave', 'Alert']);
                foreach ($payload['rows'] as $r) {
                    fputcsv($out, array_map($csvCell, [
                        $r['emp_id'], $r['name'], $r['department_name'], $r['attendance_date'],
                        $r['check_in'] ?? '', $r['check_out'] ?? '', $r['status'],
                        $r['late_minutes'], $r['early_minutes'], $r['leave_nature'] ?? '', $r['alert'] ?? '',
                    ]));
                }
            }

            fclose($out);
        };

        audit_log('attendance_export', "Exported {$tab} attendance CSV");

        return response()->stream($callback, 200, $headers);
    }
}
