<?php

namespace App\Http\Controllers;

use App\Models\BiometricAttendance;
use App\Models\EarnedLeaveCredit;
use App\Models\Employee;
use App\Models\LeaveRequest;
use Carbon\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class EarnedLeaveController extends Controller
{
    private const EL_THRESHOLD = 22;

    public function index()
    {
        $user = Auth::user();
        if (!$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $employees = Employee::select(['id', 'emp_id', 'name', 'department_id', 'earned_leave_limit', 'earned_leave_availed'])
            ->with('department:id,name')
            ->whereIn('role', ['staff', 'hod'])
            ->where('is_active', true)
            ->orderBy('name')
            ->get();

        $employeeIds = $employees->pluck('id')->all();
        $punchByEmployee = $this->loadPunchDatesByEmployee($employeeIds);
        $leaveSetByEmployee = $this->loadLeaveDaysByEmployee($employeeIds);

        $employees = $employees->map(fn($e) => array_merge(
            [
                'id' => $e->id,
                'emp_id' => $e->emp_id,
                'name' => $e->name,
                'department_id' => $e->department_id,
                'dept_name' => $e->department?->name,
                'earned_leave_limit' => $e->earned_leave_limit,
                'earned_leave_availed' => $e->earned_leave_availed,
                'available' => max(0, $e->earned_leave_limit - $e->earned_leave_availed),
            ],
            $this->walkStreaks($punchByEmployee[$e->id] ?? [], $leaveSetByEmployee[$e->id] ?? [])
        ));

        $recentCredits = EarnedLeaveCredit::select(['id', 'employee_id', 'credit_date', 'consecutive_days'])
            ->with('employee:id,emp_id,name')
            ->orderByDesc('credit_date')
            ->take(20)
            ->get()
            ->map(fn($c) => [
                'id' => $c->id,
                'employee' => $c->employee ? ['id' => $c->employee->id, 'emp_id' => $c->employee->emp_id, 'name' => $c->employee->name] : null,
                'credit_date' => $c->credit_date,
                'consecutive_days' => $c->consecutive_days,
            ]);

        return Inertia::render('EarnedLeave/Index', [
            'employees' => $employees,
            'recentCredits' => $recentCredits,
            'elThreshold' => self::EL_THRESHOLD,
        ]);
    }

    public function import()
    {
        $user = Auth::user();
        if (!$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'file' => 'required|file|mimes:csv,tsv,txt|max:5120',
        ]);

        $file = request()->file('file');
        $delimiter = $this->detectDelimiter($file->getClientOriginalExtension());

        $handle = fopen($file->getPathname(), 'r');
        $header = fgetcsv($handle, 0, $delimiter);
        if (!$header) {
            fclose($handle);
            return redirect()->back()->with('error', 'Invalid or empty file');
        }

        $header = array_map(fn($h) => strtolower(trim((string) $h)), $header);
        $map = $this->mapColumns($header);

        $required = ['emp_id', 'date'];
        foreach ($required as $col) {
            if (!isset($map[$col])) {
                fclose($handle);
                return redirect()->back()->with('error', 'Missing required column: ' . $col . ' (expected emp_id, attendance_date, check_in, check_out)');
            }
        }

        $imported = 0;
        $updated = 0;
        $creditsAdded = 0;
        $errors = [];
        $affectedEmployeeIds = [];

        DB::disableQueryLog();

        $pendingRows = [];
        $line = 1;
        while (($row = fgetcsv($handle, 0, $delimiter)) !== false) {
            $line++;
            $row = array_map(fn($v) => trim((string) $v), $row);

            try {
                $empId = $row[$map['emp_id']] ?? '';
                $dateRaw = $row[$map['date']] ?? '';

                $date = $this->parseDate($dateRaw);
                if (!$date) {
                    throw new \Exception("Invalid date '{$dateRaw}'");
                }

                $checkIn = isset($map['check_in']) ? ($row[$map['check_in']] ?? null) : null;
                $checkOut = isset($map['check_out']) ? ($row[$map['check_out']] ?? null) : null;

                $pendingRows[] = [
                    'employee_id' => $empId,
                    'attendance_date' => $date,
                    'check_in' => $checkIn ?: null,
                    'check_out' => $checkOut ?: null,
                ];
            } catch (\Throwable $e) {
                if ($e instanceof \InvalidArgumentException) {
                    $errors[] = 'Row ' . $line . ': ' . $e->getMessage();
                } else {
                    report($e);
                    $errors[] = 'Row ' . $line . ': Could not process this row.';
                }
            }
        }
        fclose($handle);

        if (!empty($pendingRows)) {
            $empIdValues = array_values(array_unique(array_column($pendingRows, 'employee_id')));
            $employeeMap = Employee::whereIn('emp_id', $empIdValues)->get()->keyBy('emp_id');
            $numericIds = $employeeMap->pluck('id')->all();

            $dateValues = array_values(array_unique(array_column($pendingRows, 'attendance_date')));
            $existingKeys = BiometricAttendance::whereIn('attendance_date', $dateValues)
                ->whereIn('employee_id', $numericIds)
                ->get(['id', 'employee_id', 'attendance_date'])
                ->map(fn($r) => $r->employee_id . '|' . $r->attendance_date)
                ->flip();

            $rows = [];
            $seenKeys = [];

            DB::beginTransaction();
            try {
                foreach ($pendingRows as $pending) {
                    $employee = $employeeMap[$pending['employee_id']] ?? null;
                    if (!$employee) {
                        $errors[] = "Employee '{$pending['employee_id']}' not found";
                        continue;
                    }

                    $pending['employee_id'] = $employee->id;
                    $key = $employee->id . '|' . $pending['attendance_date'];

                    if (isset($existingKeys[$key]) || isset($seenKeys[$key])) {
                        $updated++;
                    } else {
                        $imported++;
                        $seenKeys[$key] = true;
                    }

                    $affectedEmployeeIds[] = $employee->id;
                    $rows[] = $pending;
                }

                foreach (array_chunk($rows, 500) as $chunk) {
                    BiometricAttendance::upsert(
                        $chunk,
                        ['employee_id', 'attendance_date'],
                        ['check_in', 'check_out']
                    );
                }

                $affectedIds = array_values(array_unique($affectedEmployeeIds));
                if (count($affectedIds) > 0) {
                    $punchByEmployee = $this->loadPunchDatesByEmployee($affectedIds);
                    $leaveSetByEmployee = $this->loadLeaveDaysByEmployee($affectedIds);
                    $creditsByEmployee = $this->loadCreditsByEmployee($affectedIds);
                    foreach (Employee::whereIn('id', $affectedIds)->get() as $employee) {
                        $creditsAdded += $this->walkStreaks(
                            $punchByEmployee[$employee->id] ?? [],
                            $leaveSetByEmployee[$employee->id] ?? [],
                            $employee,
                            true,
                            $creditsByEmployee[$employee->id] ?? []
                        )['credits_added'];
                    }
                }

                DB::commit();
            } catch (\Throwable $e) {
                DB::rollBack();
                DB::enableQueryLog();
                throw $e;
            }
            DB::enableQueryLog();
        } else {
            DB::enableQueryLog();
        }

        audit_log('biometric_import', "Imported {$imported} new, updated {$updated} biometric records, {$creditsAdded} EL credited");

        $message = "Imported {$imported} new and updated {$updated} biometric attendance record(s).";
        if ($creditsAdded) {
            $message .= " {$creditsAdded} earned leave(s) credited.";
        }
        if ($errors) {
            $message .= ' Errors: ' . implode(' | ', array_slice($errors, 0, 10));
        }

        return redirect()->back()->with('success', $message);
    }

    public function recalculate()
    {
        $user = Auth::user();
        if (!$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $employees = Employee::whereIn('role', ['staff', 'hod'])->where('is_active', true)->get();

        $empIds = $employees->pluck('id')->all();
        $punchByEmployee = $this->loadPunchDatesByEmployee($empIds);
        $leaveSetByEmployee = $this->loadLeaveDaysByEmployee($empIds);
        $creditsByEmployee = $this->loadCreditsByEmployee($empIds);

        $creditsAdded = 0;
        foreach ($employees as $employee) {
            $creditsAdded += $this->walkStreaks(
                $punchByEmployee[$employee->id] ?? [],
                $leaveSetByEmployee[$employee->id] ?? [],
                $employee,
                true,
                $creditsByEmployee[$employee->id] ?? []
            )['credits_added'];
        }

        audit_log('el_recalculate', "Recalculated earned leave, {$creditsAdded} EL credited");

        $message = "Earned leave recalculated for {$employees->count()} employee(s).";
        if ($creditsAdded) {
            $message .= " {$creditsAdded} earned leave(s) credited.";
        }

        return redirect()->back()->with('success', $message);
    }

    /**
     * Load every attendance date for the given employees in a single query.
     *
     * @return array<int, list<string>> employee id => sorted list of 'Y-m-d' dates
     */
    private function loadPunchDatesByEmployee(array $employeeIds): array
    {
        if (empty($employeeIds)) {
            return [];
        }

        return BiometricAttendance::whereIn('employee_id', $employeeIds)
            ->orderBy('attendance_date')
            ->get(['employee_id', 'attendance_date'])
            ->groupBy('employee_id')
            ->map(fn($group) => $group
                ->pluck('attendance_date')
                ->map(fn($d) => Carbon::parse($d)->toDateString())
                ->values()
                ->all())
            ->all();
    }

    /**
     * Load every approved CL/ML leave date for the given employees in a single query.
     *
     * @return array<int, array<string, true>> employee id => set of 'Y-m-d' leave dates
     */
    private function loadLeaveDaysByEmployee(array $employeeIds): array
    {
        if (empty($employeeIds)) {
            return [];
        }

        $result = [];
        LeaveRequest::whereIn('employee_id', $employeeIds)
            ->where('status', 'approved')
            ->whereIn('nature', ['casual', 'medical'])
            ->get(['employee_id', 'leave_date', 'due_date'])
            ->each(function ($leave) use (&$result) {
                $start = Carbon::parse($leave->leave_date);
                $end = Carbon::parse($leave->due_date ?? $leave->leave_date);
                $days = [];
                while ($start->lte($end)) {
                    $days[$start->toDateString()] = true;
                    $start->addDay();
                }
                $result[$leave->employee_id] = ($result[$leave->employee_id] ?? []) + $days;
            });

        return $result;
    }

    /**
     * Walk the attendance calendar for an employee and optionally credit EL.
     *
     * - Sundays are skipped (non-working day, neither counted nor breaking the streak).
     * - An approved CL/ML leave on a Mon-Sat day resets the streak.
     * - A Mon-Sat day with no biometric punch and no approved CL/ML resets the streak.
     * - Every $threshold consecutive working days credits 1 EL.
     *
     * @param list<string> $punchDates sorted 'Y-m-d' attendance dates
     * @param array<string, true> $leaveDaySet 'Y-m-d' leave dates resetting the streak
     *
     * @return array{attendance_days: int, current_streak: int, credits_added: int}
     */
    private function loadCreditsByEmployee(array $employeeIds): array
    {
        if (empty($employeeIds)) {
            return [];
        }

        $rows = EarnedLeaveCredit::whereIn('employee_id', $employeeIds)
            ->toBase()
            ->get(['employee_id', 'credit_date']);

        $out = [];
        foreach ($rows as $row) {
            $out[$row->employee_id][Carbon::parse($row->credit_date)->toDateString()] = true;
        }
        return $out;
    }

    private function walkStreaks(array $punchDates, array $leaveDaySet, ?Employee $employee = null, bool $doCredit = false, ?array $preloadedCredits = null): array
    {
        if (empty($punchDates)) {
            return ['attendance_days' => 0, 'current_streak' => 0, 'credits_added' => 0];
        }

        sort($punchDates);
        $punchSet = array_flip($punchDates);

        $streak = 0;
        $currentStreak = 0;
        $creditsAdded = 0;

        $existingCredits = $preloadedCredits ?? (($doCredit && $employee !== null)
            ? EarnedLeaveCredit::where('employee_id', $employee->id)
                ->pluck('credit_date')
                ->map(fn($d) => Carbon::parse($d)->toDateString())
                ->flip()
                ->all()
            : []);
        $newCredits = [];
        $now = now();

        $walk = Carbon::parse($punchDates[0]);
        $end = Carbon::parse($punchDates[count($punchDates) - 1]);

        while ($walk->lte($end)) {
            if ($walk->dayOfWeek === Carbon::SUNDAY) {
                $walk->addDay();
                continue;
            }

            $date = $walk->toDateString();

            if (isset($leaveDaySet[$date])) {
                $streak = 0;
            } elseif (isset($punchSet[$date])) {
                $streak++;
                if ($doCredit && $employee !== null && $streak >= self::EL_THRESHOLD) {
                    if (!isset($existingCredits[$date])) {
                        $existingCredits[$date] = true;
                        $newCredits[] = [
                            'employee_id' => $employee->id,
                            'credit_date' => $date,
                            'consecutive_days' => self::EL_THRESHOLD,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                        $creditsAdded++;
                    }
                    $streak = 0;
                }
            } else {
                $streak = 0;
            }

            $currentStreak = $streak;
            $walk->addDay();
        }

        if (!empty($newCredits) && $employee !== null) {
            EarnedLeaveCredit::insert($newCredits);
            $employee->increment('earned_leave_limit', count($newCredits));
        }

        return [
            'attendance_days' => count($punchDates),
            'current_streak' => $currentStreak,
            'credits_added' => $creditsAdded,
        ];
    }

    private function detectDelimiter(string $extension): string
    {
        if ($extension === 'tsv') {
            return "\t";
        }
        if ($extension === 'csv') {
            return ',';
        }
        $handle = fopen(request()->file('file')->getPathname(), 'r');
        $first = fgets($handle);
        fclose($handle);
        $tabs = substr_count((string) $first, "\t");
        $commas = substr_count((string) $first, ',');
        return $tabs > $commas ? "\t" : ',';
    }

    private function mapColumns(array $header): array
    {
        $map = [];
        foreach ($header as $i => $col) {
            $key = null;
            if (in_array($col, ['emp_id', 'employee_id', 'employee_code', 'empcode', 'emp_code', 'id'])) {
                $key = 'emp_id';
            } elseif (in_array($col, ['attendance_date', 'date', 'att_date', 'punch_date', 'punching_date', 'work_date'])) {
                $key = 'date';
            } elseif (in_array($col, ['check_in', 'checkin', 'in_time', 'time_in', 'punch_in', 'in'])) {
                $key = 'check_in';
            } elseif (in_array($col, ['check_out', 'checkout', 'out_time', 'time_out', 'punch_out', 'out'])) {
                $key = 'check_out';
            }
            if ($key) {
                $map[$key] = $i;
            }
        }
        return $map;
    }

    private function parseDate(string $raw): ?string
    {
        $raw = trim($raw);
        foreach (['Y-m-d', 'd/m/Y', 'd-m-Y', 'd.m.Y', 'Y/m/d'] as $format) {
            try {
                $date = Carbon::createFromFormat($format, $raw);
                if ($date && $date->format($format) === $raw) {
                    return $date->toDateString();
                }
            } catch (\Throwable $e) {
            }
        }
        return null;
    }
}
