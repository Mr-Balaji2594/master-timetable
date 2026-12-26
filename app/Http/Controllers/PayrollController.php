<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\SalaryRevision;
use App\Models\SalaryStructure;
use App\Services\AbacService;
use App\Services\NotificationService;
use App\Services\PayrollService;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class PayrollController extends Controller
{
    private function payrollEnabled(): bool
    {
        return (bool) setting('payroll_enabled', true);
    }

    private function myPayslipsEnabled(): bool
    {
        return (bool) setting('my_payslips_enabled', true);
    }

    private function ensurePayrollEnabled(): void
    {
        if (! $this->payrollEnabled()) {
            abort(403, 'Payroll Management is currently disabled in Settings.');
        }
    }

    private function ensureMyPayslipsEnabled(): void
    {
        if (! $this->myPayslipsEnabled()) {
            abort(403, 'My Payslips is currently disabled in Settings.');
        }
    }

    private function isPayrollViewer(): bool
    {
        $user = Auth::user();

        return $user && AbacService::allows($user, 'payroll');
    }

    private function isPayrollEditor(): bool
    {
        $user = Auth::user();

        return $user && AbacService::allows($user, 'payroll') && ($user->isAdmin() || $user->isOfficeAdmin());
    }

    private function isPayrollApprover(): bool
    {
        $user = Auth::user();

        return $user && AbacService::allows($user, 'payroll') && ($user->isAdmin() || $user->isPrincipal());
    }

    public function index()
    {
        $user = Auth::user();
        if (! $this->payrollEnabled()) {
            if ($this->myPayslipsEnabled() && AbacService::allows($user, 'my_payslips')) {
                return redirect()->route('payroll.my-payslips');
            }
            abort(403, 'Payroll Management is currently disabled in Settings.');
        }

        if (! $this->isPayrollViewer()) {
            if ($this->myPayslipsEnabled() && AbacService::allows($user, 'my_payslips')) {
                return redirect()->route('payroll.my-payslips');
            }
            abort(403, 'Access denied.');
        }

        $runs = PayrollRun::with('generator:id,name')
            ->orderByDesc('month')
            ->get();

        $activeEmployees = Employee::where('is_active', true)->where('role', '!=', 'admin')->count();
        $configuredCount = SalaryStructure::whereHas('employee', fn ($q) => $q->where('is_active', true)->where('role', '!=', 'admin'))->count();

        return Inertia::render('Payroll/Index', [
            'runs' => $runs,
            'stats' => [
                'totalRuns' => $runs->count(),
                'paidRuns' => $runs->where('status', 'paid')->count(),
                'activeEmployees' => $activeEmployees,
                'configuredCount' => $configuredCount,
                'latestNet' => (float) ($runs->first()?->total_net ?? 0),
            ],
            'defaultWorkingDays' => (int) setting('payroll_default_working_days', 26),
            'defaultSubBonus' => (float) setting('payroll_default_sub_bonus', 0),
            'canEdit' => $this->isPayrollEditor(),
            'canApprove' => $this->isPayrollApprover(),
            'isAdmin' => $user->isAdmin(),
        ]);
    }

    public function structures()
    {
        $this->ensurePayrollEnabled();
        if (! $this->isPayrollEditor()) {
            abort(403, 'Only Admin or Office Admin can manage salary structures.');
        }

        $defaultPfPct = (float) setting('payroll_default_pf_percent', 12);
        $defaultEsiPct = (float) setting('payroll_default_esi_percent', 0);

        $employees = Employee::query()
            ->with(['department:id,name', 'salaryStructure'])
            ->where('is_active', true)
            ->where('role', '!=', 'admin')
            ->orderBy('name')
            ->get(['id', 'emp_id', 'name', 'designation', 'department_id', 'role']);

        $rows = $employees->map(function ($e) use ($defaultPfPct, $defaultEsiPct) {
            $s = $e->salaryStructure;
            $basic = (float) ($s?->basic_pay ?? 0);
            $hra = (float) ($s?->hra ?? 0);
            $da = (float) ($s?->da ?? 0);
            $ta = (float) ($s?->ta ?? 0);
            $special = (float) ($s?->special_allowance ?? 0);
            $gross = $basic + $hra + $da + $ta + $special;

            $pfPct = (float) ($s?->pf_percent ?? $defaultPfPct);
            $esiPct = (float) ($s?->esi_percent ?? $defaultEsiPct);
            $pf = round(($basic * $pfPct) / 100, 2);
            $esi = round(($gross * $esiPct) / 100, 2);
            $pt = (float) ($s?->professional_tax ?? 0);
            $tds = (float) ($s?->tds_amount ?? 0);
            $otherDed = (float) ($s?->other_deductions ?? 0);
            $ded = $pf + $esi + $pt + $tds + $otherDed;

            return [
                'employee_id' => (int) $e->id,
                'emp_id' => $e->emp_id,
                'name' => $e->name,
                'designation' => $e->designation ?? '',
                'department_id' => $e->department_id !== null ? (int) $e->department_id : null,
                'department_name' => $e->department?->name ?? '—',
                'configured' => $s !== null,
                'basic_pay' => $basic,
                'hra' => $hra,
                'da' => $da,
                'ta' => $ta,
                'special_allowance' => $special,
                'pf_percent' => $pfPct,
                'esi_percent' => $esiPct,
                'professional_tax' => $pt,
                'tds_amount' => $tds,
                'other_deductions' => $otherDed,
                'bank_name' => $s?->bank_name ?? '',
                'bank_account_no' => $s?->bank_account_no ?? '',
                'ifsc_code' => $s?->ifsc_code ?? '',
                'pan_number' => $s?->pan_number ?? '',
                'effective_from' => $s?->effective_from?->toDateString() ?? '',
                'gross_monthly' => round($gross, 2),
                'deductions_monthly' => round($ded, 2),
                'net_monthly' => max(0, round($gross - $ded, 2)),
            ];
        })->values();

        $departments = collect(ReferenceCache::departments())
            ->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])
            ->values();

        return Inertia::render('Payroll/Structures', [
            'rows' => $rows,
            'departments' => $departments,
            'defaultPfPercent' => $defaultPfPct,
            'defaultEsiPercent' => $defaultEsiPct,
        ]);
    }

    public function saveStructure(Employee $employee)
    {
        $this->ensurePayrollEnabled();
        if (! $this->isPayrollEditor()) {
            abort(403, 'Unauthorized');
        }
        if ($employee->isAdmin()) {
            abort(403, 'Salary structures cannot be configured for administrator accounts.');
        }

        $data = request()->validate([
            'basic_pay' => 'required|numeric|min:0|max:9999999',
            'hra' => 'nullable|numeric|min:0|max:9999999',
            'da' => 'nullable|numeric|min:0|max:9999999',
            'ta' => 'nullable|numeric|min:0|max:9999999',
            'special_allowance' => 'nullable|numeric|min:0|max:9999999',
            'pf_percent' => 'nullable|numeric|min:0|max:100',
            'esi_percent' => 'nullable|numeric|min:0|max:100',
            'professional_tax' => 'nullable|numeric|min:0|max:999999',
            'tds_amount' => 'nullable|numeric|min:0|max:999999',
            'other_deductions' => 'nullable|numeric|min:0|max:999999',
            'bank_name' => 'nullable|string|max:120',
            'bank_account_no' => 'nullable|string|max:60',
            'ifsc_code' => 'nullable|string|max:30',
            'pan_number' => 'nullable|string|max:30',
            'effective_from' => 'nullable|date',
            'revision_reason' => 'nullable|string|max:255',
        ]);

        $structure = SalaryStructure::updateOrCreate(
            ['employee_id' => $employee->id],
            [
                'basic_pay' => (float) ($data['basic_pay'] ?? 0),
                'hra' => (float) ($data['hra'] ?? 0),
                'da' => (float) ($data['da'] ?? 0),
                'ta' => (float) ($data['ta'] ?? 0),
                'special_allowance' => (float) ($data['special_allowance'] ?? 0),
                'pf_percent' => (float) ($data['pf_percent'] ?? setting('payroll_default_pf_percent', 12)),
                'esi_percent' => (float) ($data['esi_percent'] ?? setting('payroll_default_esi_percent', 0)),
                'professional_tax' => (float) ($data['professional_tax'] ?? 0),
                'tds_amount' => (float) ($data['tds_amount'] ?? 0),
                'other_deductions' => (float) ($data['other_deductions'] ?? 0),
                'bank_name' => $data['bank_name'] ?? null,
                'bank_account_no' => $data['bank_account_no'] ?? null,
                'ifsc_code' => ! empty($data['ifsc_code']) ? strtoupper($data['ifsc_code']) : null,
                'pan_number' => ! empty($data['pan_number']) ? strtoupper($data['pan_number']) : null,
                'effective_from' => $data['effective_from'] ?? null,
            ]
        );

        $gross = $structure->basic_pay + $structure->hra + $structure->da + $structure->ta + $structure->special_allowance;
        $ded = round(($structure->basic_pay * $structure->pf_percent) / 100, 2)
            + round(($gross * $structure->esi_percent) / 100, 2)
            + $structure->professional_tax + $structure->tds_amount + $structure->other_deductions;

        SalaryRevision::create([
            'employee_id' => $employee->id,
            'basic_pay' => $structure->basic_pay,
            'hra' => $structure->hra,
            'da' => $structure->da,
            'ta' => $structure->ta,
            'special_allowance' => $structure->special_allowance,
            'pf_percent' => $structure->pf_percent,
            'esi_percent' => $structure->esi_percent,
            'professional_tax' => $structure->professional_tax,
            'tds_amount' => $structure->tds_amount,
            'other_deductions' => $structure->other_deductions,
            'gross_monthly' => round($gross, 2),
            'net_monthly' => max(0, round($gross - $ded, 2)),
            'effective_from' => $structure->effective_from,
            'reason' => ! empty($data['revision_reason']) ? trim($data['revision_reason']) : ($structure->wasRecentlyCreated ? 'Initial salary setup' : 'Salary structure updated'),
            'changed_by' => (int) Auth::id(),
        ]);

        audit_log('salary_structure_update', "Updated salary structure for {$employee->emp_id} ({$employee->name})");

        return redirect()->back()->with('success', "Salary structure saved for {$employee->name}.");
    }

    public function revisions(Employee $employee)
    {
        $this->ensurePayrollEnabled();
        if (! $this->isPayrollEditor()) {
            abort(403, 'Unauthorized');
        }

        $revisions = SalaryRevision::with('changer:id,name')
            ->where('employee_id', $employee->id)
            ->orderByDesc('created_at')
            ->limit(50)
            ->get()
            ->map(fn ($r) => [
                'id' => (int) $r->id,
                'basic_pay' => $r->basic_pay,
                'gross_monthly' => $r->gross_monthly,
                'net_monthly' => $r->net_monthly,
                'effective_from' => $r->effective_from?->toDateString(),
                'reason' => $r->reason,
                'changed_by' => $r->changer?->name ?? 'System',
                'created_at' => $r->created_at?->format('d/m/Y h:i A'),
            ]);

        return response()->json(['revisions' => $revisions]);
    }

    public function exportNeft(PayrollRun $payrollRun)
    {
        $this->ensurePayrollEnabled();
        if (! $this->isPayrollViewer()) {
            abort(403, 'Unauthorized');
        }

        $items = $payrollRun->items()
            ->with(['employee:id,emp_id,name', 'employee.salaryStructure'])
            ->get()
            ->sortBy(fn ($i) => strtolower($i->employee?->name ?? ''))
            ->values();

        $filename = "neft_bank_advice_{$payrollRun->month}.csv";
        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ];

        $callback = function () use ($items, $payrollRun) {
            $handle = fopen('php://output', 'w');
            fwrite($handle, "\xEF\xBB\xBF");
            fputcsv($handle, [
                'Beneficiary Name', 'Emp ID', 'Bank Name', 'Account Number', 'IFSC Code',
                'Amount (INR)', 'Transaction Type', 'Narration',
            ]);
            foreach ($items as $i) {
                $s = $i->employee?->salaryStructure;
                if ((float) $i->net_pay <= 0) {
                    continue;
                }
                fputcsv($handle, array_map(self::csvCell(...), [
                    $i->employee?->name ?? '',
                    $i->employee?->emp_id ?? '',
                    $s?->bank_name ?? '',
                    $s?->bank_account_no ?? '',
                    $s?->ifsc_code ?? '',
                    number_format((float) $i->net_pay, 2, '.', ''),
                    'NEFT',
                    "Salary {$payrollRun->month_label}",
                ]));
            }
            fclose($handle);
        };

        audit_log('payroll_neft_export', "Exported NEFT bank advice for {$payrollRun->month_label}");

        return response()->stream($callback, 200, $headers);
    }

    public function generate()
    {
        $this->ensurePayrollEnabled();
        if (! $this->isPayrollEditor()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'month' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'working_days' => 'nullable|integer|min:1|max:31',
            'per_sub_bonus' => 'nullable|numeric|min:0|max:50000',
            'notes' => 'nullable|string|max:500',
        ]);

        try {
            $run = PayrollService::generateForMonth(
                $data['month'],
                (int) Auth::id(),
                ! empty($data['working_days']) ? (int) $data['working_days'] : null,
                (float) ($data['per_sub_bonus'] ?? 0),
                $data['notes'] ?? null
            );

            audit_log('payroll_generate', "Generated payroll run {$run->month_label} ({$run->employee_count} employees)");

            return redirect()->route('payroll.runs.show', $run)
                ->with('success', "Payroll draft generated for {$run->month_label} ({$run->employee_count} employees).");
        } catch (\RuntimeException $e) {
            return redirect()->back()->with('error', $e->getMessage());
        } catch (\Throwable $e) {
            report($e);

            return redirect()->back()->with('error', 'Failed to generate payroll draft. Please try again.');
        }
    }

    public function showRun(PayrollRun $payrollRun)
    {
        $this->ensurePayrollEnabled();
        if (! $this->isPayrollViewer()) {
            abort(403, 'Unauthorized');
        }

        $items = $payrollRun->items()
            ->with(['employee:id,emp_id,name,designation,department_id', 'employee.department:id,name'])
            ->get()
            ->sortBy(fn ($i) => strtolower($i->employee?->name ?? ''))
            ->values();

        return Inertia::render('Payroll/RunDetail', [
            'run' => $payrollRun->load('generator:id,name'),
            'items' => $items,
            'canEdit' => $this->isPayrollEditor() && $payrollRun->status === 'draft',
            'canApprove' => $this->isPayrollApprover(),
            'isAdmin' => Auth::user()->isAdmin(),
        ]);
    }

    public function updateItem(PayrollItem $payrollItem)
    {
        $this->ensurePayrollEnabled();
        if (! $this->isPayrollEditor()) {
            abort(403, 'Unauthorized');
        }

        $run = $payrollItem->run;
        if (! $run || $run->status !== 'draft') {
            return redirect()->back()->with('error', 'Only draft payroll items can be modified.');
        }

        $data = request()->validate([
            'other_earnings' => 'nullable|numeric|min:0|max:999999',
            'substitution_bonus' => 'nullable|numeric|min:0|max:999999',
            'lop_days' => 'nullable|numeric|min:0|max:31',
            'tds_amount' => 'nullable|numeric|min:0|max:999999',
            'other_deductions' => 'nullable|numeric|min:0|max:999999',
            'remarks' => 'nullable|string|max:300',
        ]);

        $fixedGross = (float) $payrollItem->basic_pay
            + (float) $payrollItem->hra
            + (float) $payrollItem->da
            + (float) $payrollItem->ta
            + (float) $payrollItem->special_allowance;

        $subBonus = (float) ($data['substitution_bonus'] ?? $payrollItem->substitution_bonus);
        $otherEarn = (float) ($data['other_earnings'] ?? $payrollItem->other_earnings);
        $gross = round($fixedGross + $subBonus + $otherEarn, 2);

        $lopDays = (float) ($data['lop_days'] ?? $payrollItem->lop_days);
        $workingDays = max(1, (int) $payrollItem->working_days);
        $payableDays = max(0, round($workingDays - $lopDays, 1));
        $lopDed = $lopDays > 0 ? round(($fixedGross / $workingDays) * $lopDays, 2) : 0.0;

        $tds = (float) ($data['tds_amount'] ?? $payrollItem->tds_amount);
        $otherDed = (float) ($data['other_deductions'] ?? $payrollItem->other_deductions);

        $totalDed = round(
            $lopDed
            + (float) $payrollItem->pf_deduction
            + (float) $payrollItem->esi_deduction
            + (float) $payrollItem->professional_tax
            + $tds
            + $otherDed,
            2
        );
        $net = max(0.0, round($gross - $totalDed, 2));

        $payrollItem->update([
            'substitution_bonus' => $subBonus,
            'other_earnings' => $otherEarn,
            'gross_earnings' => $gross,
            'lop_days' => $lopDays,
            'payable_days' => $payableDays,
            'lop_deduction' => $lopDed,
            'tds_amount' => $tds,
            'other_deductions' => $otherDed,
            'total_deductions' => $totalDed,
            'net_pay' => $net,
            'remarks' => $data['remarks'] ?? $payrollItem->remarks,
        ]);

        PayrollService::recalculateRunTotals($run);
        audit_log('payroll_item_update', "Adjusted payroll item #{$payrollItem->id} in {$run->month_label}");

        return redirect()->back()->with('success', 'Payroll item updated and totals recalculated.');
    }

    public function finalize(PayrollRun $payrollRun)
    {
        $this->ensurePayrollEnabled();
        if (! $this->isPayrollApprover()) {
            abort(403, 'Only Admin or Principal can finalize payroll.');
        }

        if ($payrollRun->status !== 'draft') {
            return redirect()->back()->with('error', "Payroll is already {$payrollRun->status}.");
        }

        $payrollRun->update([
            'status' => 'finalized',
            'finalized_at' => now(),
        ]);
        $payrollRun->items()->update(['status' => 'finalized']);

        audit_log('payroll_finalize', "Finalized payroll run {$payrollRun->month_label}");

        return redirect()->back()->with('success', "Payroll for {$payrollRun->month_label} has been finalized.");
    }

    public function markPaid(PayrollRun $payrollRun)
    {
        $this->ensurePayrollEnabled();
        if (! $this->isPayrollApprover()) {
            abort(403, 'Only Admin or Principal can mark payroll as paid.');
        }

        if ($payrollRun->status !== 'finalized') {
            return redirect()->back()->with('error', 'Payroll must be finalized before marking as paid.');
        }

        $payrollRun->update([
            'status' => 'paid',
            'paid_at' => now(),
        ]);
        $payrollRun->items()->update(['status' => 'paid']);

        $notified = false;
        if ((bool) setting('payroll_auto_notify_paid', true)) {
            $empIds = $payrollRun->items()->pluck('employee_id')->all();
            NotificationService::notifyMany(
                $empIds,
                "Payslip Ready: {$payrollRun->month_label}",
                "Your salary for {$payrollRun->month_label} has been processed. Click to view your payslip.",
                'success',
                '/my-payslips'
            );
            $notified = true;
        }

        audit_log('payroll_paid', "Marked payroll run {$payrollRun->month_label} as paid");

        return redirect()->back()->with(
            'success',
            $notified
                ? "Payroll for {$payrollRun->month_label} marked as Paid and employees notified."
                : "Payroll for {$payrollRun->month_label} marked as Paid."
        );
    }

    public function destroyRun(PayrollRun $payrollRun)
    {
        $this->ensurePayrollEnabled();
        if (! Auth::user()->isAdmin()) {
            abort(403, 'Only administrators can delete payroll runs.');
        }

        if ($payrollRun->status !== 'draft') {
            return redirect()->back()->with('error', 'Only draft payroll runs can be deleted.');
        }

        $label = $payrollRun->month_label;
        $payrollRun->delete();
        audit_log('payroll_delete', "Deleted draft payroll run {$label}");

        return redirect()->route('payroll.index')->with('success', "Deleted draft payroll run for {$label}.");
    }

    public function exportCsv(PayrollRun $payrollRun)
    {
        $this->ensurePayrollEnabled();
        if (! $this->isPayrollViewer()) {
            abort(403, 'Unauthorized');
        }

        $items = $payrollRun->items()
            ->with(['employee:id,emp_id,name,designation,department_id', 'employee.department:id,name', 'employee.salaryStructure'])
            ->get()
            ->sortBy(fn ($i) => strtolower($i->employee?->name ?? ''))
            ->values();

        $filename = "payroll_{$payrollRun->month}.csv";
        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ];

        $callback = function () use ($items) {
            $handle = fopen('php://output', 'w');
            fwrite($handle, "\xEF\xBB\xBF");

            fputcsv($handle, [
                'Emp ID', 'Name', 'Department', 'Bank', 'Account No', 'IFSC',
                'Basic', 'HRA', 'DA', 'TA', 'Special Allow.', 'Sub. Bonus', 'Other Earnings', 'Gross Earnings',
                'Working Days', 'LOP Days', 'Payable Days',
                'LOP Ded.', 'PF', 'ESI', 'Prof. Tax', 'TDS', 'Other Ded.', 'Total Deductions',
                'Net Pay', 'Status', 'Remarks',
            ]);

            foreach ($items as $i) {
                $s = $i->employee?->salaryStructure;
                fputcsv($handle, array_map(self::csvCell(...), [
                    $i->employee?->emp_id ?? '',
                    $i->employee?->name ?? '',
                    $i->employee?->department?->name ?? '',
                    $s?->bank_name ?? '',
                    $s?->bank_account_no ?? '',
                    $s?->ifsc_code ?? '',
                    $i->basic_pay,
                    $i->hra,
                    $i->da,
                    $i->ta,
                    $i->special_allowance,
                    $i->substitution_bonus,
                    $i->other_earnings,
                    $i->gross_earnings,
                    $i->working_days,
                    $i->lop_days,
                    $i->payable_days,
                    $i->lop_deduction,
                    $i->pf_deduction,
                    $i->esi_deduction,
                    $i->professional_tax,
                    $i->tds_amount,
                    $i->other_deductions,
                    $i->total_deductions,
                    $i->net_pay,
                    $i->status,
                    $i->remarks ?? '',
                ]));
            }

            fclose($handle);
        };

        audit_log('payroll_export', "Exported payroll CSV for {$payrollRun->month_label}");

        return response()->stream($callback, 200, $headers);
    }

    public function myPayslips()
    {
        $this->ensureMyPayslipsEnabled();
        $user = Auth::user();
        if (! AbacService::allows($user, 'my_payslips')) {
            abort(403, 'Access denied.');
        }

        $items = PayrollItem::with('run:id,month,month_label,status,paid_at')
            ->where('employee_id', $user->id)
            ->whereIn('status', ['finalized', 'paid'])
            ->get()
            ->sortByDesc(fn ($i) => $i->run?->month ?? '')
            ->values();

        $year = (string) request('year', now()->format('Y'));
        if (! preg_match('/^\d{4}$/', $year)) {
            $year = now()->format('Y');
        }
        $ytdItems = $items->filter(fn ($i) => str_starts_with((string) ($i->run?->month ?? ''), $year));
        $ytd = [
            'year' => $year,
            'months' => $ytdItems->count(),
            'gross' => round((float) $ytdItems->sum('gross_earnings'), 2),
            'deductions' => round((float) $ytdItems->sum('total_deductions'), 2),
            'pf' => round((float) $ytdItems->sum('pf_deduction'), 2),
            'tds' => round((float) $ytdItems->sum('tds_amount'), 2),
            'net' => round((float) $ytdItems->sum('net_pay'), 2),
        ];

        return Inertia::render('Payroll/MyPayslips', [
            'payslips' => $items,
            'ytd' => $ytd,
        ]);
    }

    public function payslip(PayrollItem $payrollItem)
    {
        $user = Auth::user();
        $isOwner = (int) $payrollItem->employee_id === (int) $user->id;
        $canViewAsPayroll = $this->payrollEnabled() && $this->isPayrollViewer();
        $canViewAsOwner = $isOwner && $this->myPayslipsEnabled() && AbacService::allows($user, 'my_payslips');

        if (! $canViewAsPayroll && ! $canViewAsOwner) {
            if ($isOwner && ! $this->myPayslipsEnabled()) {
                abort(403, 'My Payslips is currently disabled in Settings.');
            }
            abort(403, 'You are not authorized to view this payslip.');
        }

        if ($isOwner && ! $canViewAsPayroll && ! in_array($payrollItem->status, ['finalized', 'paid'], true)) {
            abort(403, 'This payslip is not finalized yet.');
        }

        $payrollItem->load([
            'run',
            'employee:id,emp_id,name,designation,email,department_id',
            'employee.department:id,name',
            'employee.salaryStructure',
        ]);

        return Inertia::render('Payroll/Payslip', [
            'item' => $payrollItem,
            'structure' => $payrollItem->employee?->salaryStructure,
            'institution' => (string) setting('institution_name', config('app.name', 'Master Timetable')),
            'address' => (string) setting('institution_address', ''),
        ]);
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
