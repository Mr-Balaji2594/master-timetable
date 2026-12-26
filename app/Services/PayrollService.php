<?php

namespace App\Services;

use App\Models\AcademicCalendar;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\SalaryStructure;
use App\Models\SubstitutionDuty;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class PayrollService
{
    public static function generateForMonth(
        string $month,
        int $generatedBy,
        ?int $workingDaysOverride = null,
        float $perSubBonus = 0.0,
        ?string $notes = null
    ): PayrollRun {
        $start = Carbon::createFromFormat('Y-m', $month)->startOfMonth();
        $end = $start->copy()->endOfMonth();
        $startStr = $start->toDateString();
        $endStr = $end->toDateString();

        $existing = PayrollRun::where('month', $month)->first();
        if ($existing && in_array($existing->status, ['finalized', 'paid'], true)) {
            throw new \RuntimeException("Payroll for {$existing->month_label} is already {$existing->status} and cannot be regenerated.");
        }

        // Default working days from Academic Calendar if available, else 26 (standard monthly basis).
        $calendarWorkingDays = AcademicCalendar::where('is_working_day', true)
            ->where('calendar_date', '>=', $startStr)
            ->where('calendar_date', '<=', $endStr)
            ->count();

        $defaultWorkingDays = max(1, min(31, (int) setting('payroll_default_working_days', 26)));
        $defaultPfPercent = max(0.0, min(100.0, (float) setting('payroll_default_pf_percent', 12)));
        $defaultEsiPercent = max(0.0, min(100.0, (float) setting('payroll_default_esi_percent', 0)));

        $workingDays = $workingDaysOverride && $workingDaysOverride > 0
            ? $workingDaysOverride
            : ($calendarWorkingDays > 0 ? $calendarWorkingDays : $defaultWorkingDays);

        $employees = Employee::query()
            ->where('is_active', true)
            ->where('role', '!=', 'admin')
            ->orderBy('name')
            ->get(['id', 'emp_id', 'name', 'department_id', 'role']);

        $empIds = $employees->pluck('id')->all();
        $structures = SalaryStructure::whereIn('employee_id', $empIds)->get()->keyBy('employee_id');

        $leaves = LeaveRequest::query()
            ->whereIn('employee_id', $empIds)
            ->where('status', 'approved')
            ->where('leave_date', '>=', $startStr)
            ->where('leave_date', '<=', $endStr)
            ->toBase()
            ->get(['employee_id', 'nature', 'days']);

        $lopByEmp = [];
        $paidLeaveByEmp = [];
        foreach ($leaves as $l) {
            $eid = (int) $l->employee_id;
            $nature = (string) $l->nature;
            $days = (float) ($l->days ?? 0);
            if ($nature === 'loss_of_pay') {
                $lopByEmp[$eid] = ($lopByEmp[$eid] ?? 0.0) + $days;
            } elseif (! in_array($nature, ['early_permission', 'late_permission'], true)) {
                $paidLeaveByEmp[$eid] = ($paidLeaveByEmp[$eid] ?? 0.0) + $days;
            }
        }

        $subsCovered = SubstitutionDuty::query()
            ->whereIn('substitute_employee_id', $empIds)
            ->where('status', 'completed')
            ->where('leave_date', '>=', $startStr)
            ->where('leave_date', '<=', $endStr)
            ->selectRaw('substitute_employee_id as emp_id, COUNT(*) as cnt')
            ->groupBy('substitute_employee_id')
            ->pluck('cnt', 'emp_id');

        return DB::transaction(function () use (
            $existing,
            $month,
            $start,
            $workingDays,
            $generatedBy,
            $notes,
            $employees,
            $structures,
            $lopByEmp,
            $paidLeaveByEmp,
            $subsCovered,
            $perSubBonus,
            $defaultPfPercent,
            $defaultEsiPercent
        ) {
            $run = $existing ?: new PayrollRun(['month' => $month]);
            $run->month_label = $start->format('F Y');
            $run->working_days = $workingDays;
            $run->status = 'draft';
            $run->generated_by = $generatedBy;
            $run->notes = $notes;
            $run->save();

            // Replace draft items cleanly.
            $run->items()->delete();

            $totalGross = 0.0;
            $totalDeductions = 0.0;
            $totalNet = 0.0;
            $now = now();
            $rows = [];

            foreach ($employees as $emp) {
                $eid = (int) $emp->id;
                $s = $structures->get($eid);

                $basic = round((float) ($s?->basic_pay ?? 0), 2);
                $hra = round((float) ($s?->hra ?? 0), 2);
                $da = round((float) ($s?->da ?? 0), 2);
                $ta = round((float) ($s?->ta ?? 0), 2);
                $special = round((float) ($s?->special_allowance ?? 0), 2);

                $subCount = (int) ($subsCovered[$eid] ?? 0);
                $subBonus = $perSubBonus > 0 ? round($subCount * $perSubBonus, 2) : 0.0;
                $otherEarnings = 0.0;

                $fixedGross = $basic + $hra + $da + $ta + $special;
                $gross = round($fixedGross + $subBonus + $otherEarnings, 2);

                $lopDays = round((float) ($lopByEmp[$eid] ?? 0), 1);
                $paidLeaveDays = round((float) ($paidLeaveByEmp[$eid] ?? 0), 1);
                $payableDays = max(0.0, round($workingDays - $lopDays, 1));

                $lopDeduction = ($workingDays > 0 && $lopDays > 0)
                    ? round(($fixedGross / $workingDays) * $lopDays, 2)
                    : 0.0;
                $pfPct = (float) ($s?->pf_percent ?? $defaultPfPercent);
                $esiPct = (float) ($s?->esi_percent ?? $defaultEsiPercent);
                $pfDeduction = round(($basic * $pfPct) / 100, 2);
                $esiDeduction = round(($gross * $esiPct) / 100, 2);
                $profTax = round((float) ($s?->professional_tax ?? 0), 2);
                $tds = round((float) ($s?->tds_amount ?? 0), 2);
                $otherDed = round((float) ($s?->other_deductions ?? 0), 2);

                $dedTotal = round($lopDeduction + $pfDeduction + $esiDeduction + $profTax + $tds + $otherDed, 2);
                $net = max(0.0, round($gross - $dedTotal, 2));

                $totalGross += $gross;
                $totalDeductions += $dedTotal;
                $totalNet += $net;

                $rows[] = [
                    'payroll_run_id' => $run->id,
                    'employee_id' => $eid,
                    'basic_pay' => $basic,
                    'hra' => $hra,
                    'da' => $da,
                    'ta' => $ta,
                    'special_allowance' => $special,
                    'substitution_bonus' => $subBonus,
                    'other_earnings' => $otherEarnings,
                    'gross_earnings' => $gross,
                    'working_days' => $workingDays,
                    'payable_days' => $payableDays,
                    'paid_leave_days' => $paidLeaveDays,
                    'lop_days' => $lopDays,
                    'lop_deduction' => $lopDeduction,
                    'pf_deduction' => $pfDeduction,
                    'esi_deduction' => $esiDeduction,
                    'professional_tax' => $profTax,
                    'tds_amount' => $tds,
                    'other_deductions' => $otherDed,
                    'total_deductions' => $dedTotal,
                    'net_pay' => $net,
                    'subs_covered' => $subCount,
                    'status' => 'draft',
                    'remarks' => $s ? null : 'Salary structure not configured',
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            if ($rows !== []) {
                foreach (array_chunk($rows, 150) as $chunk) {
                    PayrollItem::insert($chunk);
                }
            }

            $run->update([
                'total_gross' => round($totalGross, 2),
                'total_deductions' => round($totalDeductions, 2),
                'total_net' => round($totalNet, 2),
                'employee_count' => count($rows),
            ]);

            return $run;
        });
    }

    public static function recalculateRunTotals(PayrollRun $run): void
    {
        $totals = $run->items()
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(gross_earnings), 0) as gross, COALESCE(SUM(total_deductions), 0) as ded, COALESCE(SUM(net_pay), 0) as net')
            ->first();

        $run->update([
            'employee_count' => (int) ($totals->cnt ?? 0),
            'total_gross' => round((float) ($totals->gross ?? 0), 2),
            'total_deductions' => round((float) ($totals->ded ?? 0), 2),
            'total_net' => round((float) ($totals->net ?? 0), 2),
        ]);
    }
}
