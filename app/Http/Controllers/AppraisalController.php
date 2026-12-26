<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\EmployeeSubject;
use App\Models\ExamInvigilation;
use App\Models\FacultyFdp;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\ResearchRecord;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use App\Services\ReferenceCache;
use App\Services\ReportCache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;

class AppraisalController extends Controller
{
    private function buildRows(?string $year = null, ?string $deptFilter = null): array
    {
        $user = Auth::user();
        $year = $year && preg_match('/^\d{4}$/', $year) ? $year : now()->format('Y');
        $startStr = "{$year}-01-01";
        $endStr = "{$year}-12-31";
        $semester = (string) setting('academic_semester', 'Odd');
        $scopeKey = ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin())
            ? 'all_' . ($deptFilter ?: 'any')
            : ($user->isHOD() ? 'hod_' . implode('_', $user->managedDepartmentIds()) : 'emp_' . $user->id);

        return ReportCache::remember("appraisal.{$semester}.{$year}.{$scopeKey}", 300, function () use ($user, $year, $deptFilter, $startStr, $endStr, $semester) {

        $query = Employee::query()
            ->with('department:id,name')
            ->where('is_active', true)
            ->where('role', '!=', 'admin')
            ->orderBy('name');

        if ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin()) {
            if ($deptFilter !== null && $deptFilter !== '' && ctype_digit($deptFilter)) {
                $query->where('department_id', (int) $deptFilter);
            }
        } elseif ($user->isHOD()) {
            $deptIds = $user->managedDepartmentIds();
            $query->where(fn ($q) => $q->whereIn('department_id', $deptIds)->orWhere('id', $user->id));
        } else {
            $query->where('id', $user->id);
        }

        $employees = $query->get([
            'id', 'emp_id', 'name', 'designation', 'department_id', 'role', 'mode',
            'earned_leave_limit', 'earned_leave_availed',
        ]);
        $empIds = $employees->pluck('id')->all();
        if ($empIds === []) {
            return [];
        }

        $weeklyHours = TimetableSlot::whereIn('employee_id', $empIds)
            ->forActiveSemester($semester)
            ->selectRaw('employee_id, COUNT(*) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id');

        $subjectCounts = EmployeeSubject::whereIn('employee_id', $empIds)
            ->forActiveSemester($semester)
            ->selectRaw('employee_id, COUNT(DISTINCT subject_id) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id');

        $lessonTotal = LessonPlan::whereIn('employee_id', $empIds)
            ->whereDate('plan_date', '>=', $startStr)
            ->whereDate('plan_date', '<=', $endStr)
            ->selectRaw('employee_id, COUNT(*) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id');

        $lessonApproved = LessonPlan::whereIn('employee_id', $empIds)
            ->where('status', 'approved')
            ->whereDate('plan_date', '>=', $startStr)
            ->whereDate('plan_date', '<=', $endStr)
            ->selectRaw('employee_id, COUNT(*) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id');

        $subsCovered = SubstitutionDuty::whereIn('substitute_employee_id', $empIds)
            ->where('status', 'completed')
            ->whereDate('leave_date', '>=', $startStr)
            ->whereDate('leave_date', '<=', $endStr)
            ->selectRaw('substitute_employee_id as emp_id, COUNT(*) as cnt')
            ->groupBy('substitute_employee_id')
            ->pluck('cnt', 'emp_id');

        $examDuties = ExamInvigilation::whereIn('employee_id', $empIds)
            ->whereHas('schedule', fn ($q) => $q->whereDate('exam_date', '>=', $startStr)->whereDate('exam_date', '<=', $endStr))
            ->selectRaw('employee_id, COUNT(*) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id');

        $leaveRows = LeaveRequest::whereIn('employee_id', $empIds)
            ->where('status', 'approved')
            ->whereDate('leave_date', '>=', $startStr)
            ->whereDate('leave_date', '<=', $endStr)
            ->toBase()
            ->get(['employee_id', 'nature', 'days']);

        $leaveTotals = [];
        $lopTotals = [];
        $odTotals = [];
        foreach ($leaveRows as $lr) {
            $eid = (int) $lr->employee_id;
            $days = (float) ($lr->days ?? 0);
            if ($lr->nature === 'loss_of_pay') {
                $lopTotals[$eid] = ($lopTotals[$eid] ?? 0.0) + $days;
            } elseif ($lr->nature === 'onduty' || $lr->nature === 'deputation') {
                $odTotals[$eid] = ($odTotals[$eid] ?? 0.0) + $days;
            } elseif (! in_array($lr->nature, ['early_permission', 'late_permission'], true)) {
                $leaveTotals[$eid] = ($leaveTotals[$eid] ?? 0.0) + $days;
            }
        }

        $fdpCounts = [];
        $fdpSupport = [];
        if (Schema::hasTable('faculty_fdps')) {
            $fdpRows = FacultyFdp::whereIn('employee_id', $empIds)
                ->where('status', 'verified')
                ->where('start_date', '>=', $startStr)
                ->where('start_date', '<=', $endStr)
                ->selectRaw('employee_id, COUNT(*) as cnt, COALESCE(SUM(financial_support_amount), 0) as amt')
                ->groupBy('employee_id')
                ->get();
            foreach ($fdpRows as $fr) {
                $fdpCounts[(int) $fr->employee_id] = (int) $fr->cnt;
                $fdpSupport[(int) $fr->employee_id] = (float) $fr->amt;
            }
        }

        $researchCounts = [];
        $researchGrants = [];
        if (Schema::hasTable('research_records')) {
            $rrRows = ResearchRecord::whereIn('employee_id', $empIds)
                ->where('status', 'verified')
                ->where('publication_date', '>=', $startStr)
                ->where('publication_date', '<=', $endStr)
                ->selectRaw('employee_id, COUNT(*) as cnt, COALESCE(SUM(grant_amount), 0) as amt')
                ->groupBy('employee_id')
                ->get();
            foreach ($rrRows as $rr) {
                $researchCounts[(int) $rr->employee_id] = (int) $rr->cnt;
                $researchGrants[(int) $rr->employee_id] = (float) $rr->amt;
            }
        }

        $rows = [];
        foreach ($employees as $emp) {
            $eid = (int) $emp->id;
            $lpTotal = (int) ($lessonTotal[$eid] ?? 0);
            $lpApp = (int) ($lessonApproved[$eid] ?? 0);
            $approvalRate = $lpTotal > 0 ? round(($lpApp / $lpTotal) * 100, 1) : 0;

            $rows[] = [
                'employee_id' => $eid,
                'emp_id' => $emp->emp_id,
                'name' => $emp->name,
                'designation' => $emp->designation ?? '',
                'department_name' => $emp->department?->name ?? '—',
                'mode' => $emp->mode ?? '',
                'weekly_hours' => (int) ($weeklyHours[$eid] ?? 0),
                'subjects_count' => (int) ($subjectCounts[$eid] ?? 0),
                'lesson_plans_total' => $lpTotal,
                'lesson_plans_approved' => $lpApp,
                'approval_rate' => $approvalRate,
                'subs_covered' => (int) ($subsCovered[$eid] ?? 0),
                'exam_duties' => (int) ($examDuties[$eid] ?? 0),
                'verified_fdps' => (int) ($fdpCounts[$eid] ?? 0),
                'verified_research' => (int) ($researchCounts[$eid] ?? 0),
                'total_grants' => round((float) ($fdpSupport[$eid] ?? 0) + (float) ($researchGrants[$eid] ?? 0), 2),
                'leave_days' => round((float) ($leaveTotals[$eid] ?? 0), 1),
                'od_days' => round((float) ($odTotals[$eid] ?? 0), 1),
                'lop_days' => round((float) ($lopTotals[$eid] ?? 0), 1),
                'el_balance' => max(0, (int) $emp->earned_leave_limit - (int) $emp->earned_leave_availed),
            ];
        }

        return $rows;
        });
    }

    public function index()
    {
        $user = Auth::user();
        $year = (string) request('year', now()->format('Y'));
        if (! preg_match('/^\d{4}$/', $year)) {
            $year = now()->format('Y');
        }
        $deptFilter = (string) request('department_id', '');
        $rows = $this->buildRows($year, $deptFilter);

        $canFilterDept = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin();
        $departments = $canFilterDept
            ? collect(ReferenceCache::departments())->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])->values()
            : [];

        return Inertia::render('Appraisal/Index', [
            'rows' => $rows,
            'year' => $year,
            'departmentId' => $deptFilter,
            'departments' => $departments,
            'canFilterDept' => $canFilterDept,
            'institution' => (string) setting('institution_name', config('app.name', 'Master Timetable')),
        ]);
    }

    public function exportCsv()
    {
        $year = (string) request('year', now()->format('Y'));
        if (! preg_match('/^\d{4}$/', $year)) {
            $year = now()->format('Y');
        }
        $deptFilter = (string) request('department_id', '');
        $rows = $this->buildRows($year, $deptFilter);

        $filename = "faculty_appraisal_{$year}.csv";
        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ];

        $csvCell = static function (mixed $value): string {
            $s = (string) ($value ?? '');
            if ($s !== '' && preg_match('/\A[=+\-@\t\r]/', $s) === 1) {
                $s = "'" . $s;
            }

            return $s;
        };

        $callback = function () use ($rows, $csvCell) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'Emp ID', 'Name', 'Designation', 'Department', 'Weekly Hours', 'Subjects',
                'Lesson Plans Total', 'Lesson Plans Approved', 'Approval %',
                'Substitutions Covered', 'Exam Duties', 'Verified FDPs', 'Verified Research', 'Grants / Support (INR)',
                'Paid Leave Days', 'OD/Deputation Days', 'LOP Days', 'EL Balance',
            ]);
            foreach ($rows as $r) {
                fputcsv($out, array_map($csvCell, [
                    $r['emp_id'], $r['name'], $r['designation'], $r['department_name'],
                    $r['weekly_hours'], $r['subjects_count'],
                    $r['lesson_plans_total'], $r['lesson_plans_approved'], $r['approval_rate'],
                    $r['subs_covered'], $r['exam_duties'],
                    $r['verified_fdps'] ?? 0, $r['verified_research'] ?? 0, $r['total_grants'] ?? 0,
                    $r['leave_days'], $r['od_days'], $r['lop_days'], $r['el_balance'],
                ]));
            }
            fclose($out);
        };

        audit_log('appraisal_export', "Exported annual faculty appraisal CSV for {$year}");

        return response()->stream($callback, 200, $headers);
    }
}
