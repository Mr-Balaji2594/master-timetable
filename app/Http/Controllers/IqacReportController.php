<?php

namespace App\Http\Controllers;

use App\Models\CourseOutcome;
use App\Models\Department;
use App\Models\Employee;
use App\Models\ExamInvigilation;
use App\Models\FacultyFdp;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\ResearchRecord;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use App\Services\ReferenceCache;
use App\Services\ReportCache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;

class IqacReportController extends Controller
{
    private function canViewAll(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin());
    }

    private function buildReport(string $year, string $deptFilter, int $ugcNormHours): array
    {
        $user = Auth::user();
        $semester = (string) setting('academic_semester', 'Odd');
        $startStr = "{$year}-01-01";
        $endStr = "{$year}-12-31";
        $canViewAll = $this->canViewAll();

        $scopeKey = $canViewAll
            ? 'all_' . ($deptFilter !== '' && ctype_digit($deptFilter) ? $deptFilter : 'any')
            : 'hod_' . implode('_', $user->managedDepartmentIds());

        return ReportCache::remember("iqac.{$semester}.{$year}.n{$ugcNormHours}.{$scopeKey}", 300, function () use ($user, $canViewAll, $deptFilter, $semester, $startStr, $endStr, $ugcNormHours) {
            $deptIdsFilter = null;
            if ($canViewAll) {
                if ($deptFilter !== '' && ctype_digit($deptFilter)) {
                    $deptIdsFilter = [(int) $deptFilter];
                }
            } else {
                $deptIdsFilter = $user->managedDepartmentIds();
            }

            $departments = Department::query()
                ->when($deptIdsFilter !== null, fn ($q) => $q->whereIn('id', $deptIdsFilter))
                ->orderBy('name')
                ->get(['id', 'name', 'code'])
                ->keyBy('id');

            $deptIds = $departments->keys()->all();

            $employees = Employee::query()
                ->with('department:id,name')
                ->where('is_active', true)
                ->where('role', '!=', 'admin')
                ->when($deptIdsFilter !== null, fn ($q) => $q->whereIn('department_id', $deptIdsFilter))
                ->orderBy('name')
                ->get(['id', 'emp_id', 'name', 'designation', 'role', 'mode', 'department_id']);

            $empIds = $employees->pluck('id')->all();

            $classesCount = SchoolClass::query()
                ->where('year', '!=', 'Passed Out')
                ->when($deptIdsFilter !== null, fn ($q) => $q->whereIn('department_id', $deptIdsFilter))
                ->count();

            $subjectsCount = Subject::query()
                ->forActiveSemester($semester)
                ->when($deptIdsFilter !== null, fn ($q) => $q->whereIn('department_id', $deptIdsFilter))
                ->count();

            $coDefinedSubjects = 0;
            if (Schema::hasTable('course_outcomes')) {
                $coDefinedSubjects = CourseOutcome::query()
                    ->when($deptIdsFilter !== null, fn ($q) => $q->whereHas('subject', fn ($sq) => $sq->whereIn('department_id', $deptIdsFilter)))
                    ->distinct()
                    ->count('subject_id');
            }

            // Per-employee timetable weekly hours.
            $hoursByEmp = $empIds === [] ? [] : TimetableSlot::query()
                ->whereIn('employee_id', $empIds)
                ->forActiveSemester($semester)
                ->selectRaw('employee_id, COUNT(*) as cnt')
                ->groupBy('employee_id')
                ->pluck('cnt', 'employee_id')
                ->all();

            // Per-employee lesson plans.
            $lpTotalByEmp = [];
            $lpApprovedByEmp = [];
            $lpCoTagged = 0;
            if ($empIds !== []) {
                $lpRows = LessonPlan::query()
                    ->whereIn('employee_id', $empIds)
                    ->where('plan_date', '>=', $startStr)
                    ->where('plan_date', '<=', $endStr)
                    ->selectRaw("employee_id, COUNT(*) as total, SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved, SUM(CASE WHEN co_code IS NOT NULL AND co_code != '' THEN 1 ELSE 0 END) as co_tagged")
                    ->groupBy('employee_id')
                    ->get();
                foreach ($lpRows as $row) {
                    $eid = (int) $row->employee_id;
                    $lpTotalByEmp[$eid] = (int) $row->total;
                    $lpApprovedByEmp[$eid] = (int) $row->approved;
                    $lpCoTagged += (int) $row->co_tagged;
                }
            }

            // Per-employee substitutions.
            $subsTotal = 0;
            $subsCompleted = 0;
            $subsByEmp = [];
            if ($empIds !== []) {
                $subRows = SubstitutionDuty::query()
                    ->whereIn('substitute_employee_id', $empIds)
                    ->where('leave_date', '>=', $startStr)
                    ->where('leave_date', '<=', $endStr)
                    ->selectRaw("substitute_employee_id as emp_id, COUNT(*) as total, SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed")
                    ->groupBy('substitute_employee_id')
                    ->get();
                foreach ($subRows as $row) {
                    $subsTotal += (int) $row->total;
                    $subsCompleted += (int) $row->completed;
                    $subsByEmp[(int) $row->emp_id] = (int) $row->completed;
                }
            }

            // Per-employee exam invigilation duties.
            $examByEmp = $empIds === [] ? [] : ExamInvigilation::query()
                ->whereIn('employee_id', $empIds)
                ->whereHas('schedule', fn ($q) => $q->where('exam_date', '>=', $startStr)->where('exam_date', '<=', $endStr))
                ->selectRaw('employee_id, COUNT(*) as cnt')
                ->groupBy('employee_id')
                ->pluck('cnt', 'employee_id')
                ->all();

            // Per-employee leaves.
            $leaveDaysByEmp = [];
            $odDaysByEmp = [];
            $lopDaysByEmp = [];
            if ($empIds !== []) {
                $leaveRows = LeaveRequest::query()
                    ->whereIn('employee_id', $empIds)
                    ->where('status', 'approved')
                    ->where('leave_date', '>=', $startStr)
                    ->where('leave_date', '<=', $endStr)
                    ->toBase()
                    ->get(['employee_id', 'nature', 'days']);
                foreach ($leaveRows as $lr) {
                    $eid = (int) $lr->employee_id;
                    $days = (float) ($lr->days ?? 0);
                    if ($lr->nature === 'loss_of_pay') {
                        $lopDaysByEmp[$eid] = ($lopDaysByEmp[$eid] ?? 0.0) + $days;
                    } elseif ($lr->nature === 'onduty' || $lr->nature === 'deputation') {
                        $odDaysByEmp[$eid] = ($odDaysByEmp[$eid] ?? 0.0) + $days;
                    } elseif (! in_array($lr->nature, ['early_permission', 'late_permission'], true)) {
                        $leaveDaysByEmp[$eid] = ($leaveDaysByEmp[$eid] ?? 0.0) + $days;
                    }
                }
            }

            // Verified FDPs & Research.
            $fdpCountByEmp = [];
            $fdpSupportByEmp = [];
            if ($empIds !== [] && Schema::hasTable('faculty_fdps')) {
                $fdpRows = FacultyFdp::query()
                    ->whereIn('employee_id', $empIds)
                    ->where('status', 'verified')
                    ->where('start_date', '>=', $startStr)
                    ->where('start_date', '<=', $endStr)
                    ->selectRaw('employee_id, COUNT(*) as cnt, COALESCE(SUM(financial_support_amount), 0) as amt')
                    ->groupBy('employee_id')
                    ->get();
                foreach ($fdpRows as $fr) {
                    $fdpCountByEmp[(int) $fr->employee_id] = (int) $fr->cnt;
                    $fdpSupportByEmp[(int) $fr->employee_id] = (float) $fr->amt;
                }
            }

            $researchCountByEmp = [];
            $researchGrantsByEmp = [];
            $indexingBreakdown = [];
            if ($empIds !== [] && Schema::hasTable('research_records')) {
                $rrRows = ResearchRecord::query()
                    ->whereIn('employee_id', $empIds)
                    ->where('status', 'verified')
                    ->where('publication_date', '>=', $startStr)
                    ->where('publication_date', '<=', $endStr)
                    ->selectRaw('employee_id, COUNT(*) as cnt, COALESCE(SUM(grant_amount), 0) as amt')
                    ->groupBy('employee_id')
                    ->get();
                foreach ($rrRows as $rr) {
                    $researchCountByEmp[(int) $rr->employee_id] = (int) $rr->cnt;
                    $researchGrantsByEmp[(int) $rr->employee_id] = (float) $rr->amt;
                }

                $indexingBreakdown = ResearchRecord::query()
                    ->whereIn('employee_id', $empIds)
                    ->where('status', 'verified')
                    ->where('publication_date', '>=', $startStr)
                    ->where('publication_date', '<=', $endStr)
                    ->selectRaw("COALESCE(NULLIF(indexing, ''), 'unspecified') as idx_key, COUNT(*) as cnt")
                    ->groupBy('idx_key')
                    ->pluck('cnt', 'idx_key')
                    ->map(fn ($v) => (int) $v)
                    ->all();
            }

            // Build department & faculty rosters.
            $deptAgg = [];
            foreach ($departments as $did => $dept) {
                $deptAgg[$did] = [
                    'department_id' => (int) $did,
                    'department_name' => $dept->name,
                    'department_code' => $dept->code ?? '',
                    'faculty_count' => 0,
                    'weekly_hours' => 0,
                    'avg_weekly_hours' => 0.0,
                    'within_norm_count' => 0,
                    'lp_total' => 0,
                    'lp_approved' => 0,
                    'lp_approval_pct' => 0.0,
                    'subs_completed' => 0,
                    'exam_duties' => 0,
                    'verified_fdps' => 0,
                    'fdp_support' => 0.0,
                    'verified_research' => 0,
                    'research_grants' => 0.0,
                    'leave_days' => 0.0,
                    'od_days' => 0.0,
                    'lop_days' => 0.0,
                ];
            }

            $designationCounts = [];
            $modeCounts = [];
            $facultyRows = [];
            $totalWeeklyHours = 0;
            $withinNormTotal = 0;

            foreach ($employees as $e) {
                $eid = (int) $e->id;
                $did = $e->department_id !== null ? (int) $e->department_id : null;
                $hrs = (int) ($hoursByEmp[$eid] ?? 0);
                $lpTot = (int) ($lpTotalByEmp[$eid] ?? 0);
                $lpApp = (int) ($lpApprovedByEmp[$eid] ?? 0);
                $subs = (int) ($subsByEmp[$eid] ?? 0);
                $exams = (int) ($examByEmp[$eid] ?? 0);
                $fdps = (int) ($fdpCountByEmp[$eid] ?? 0);
                $fdpAmt = round((float) ($fdpSupportByEmp[$eid] ?? 0), 2);
                $res = (int) ($researchCountByEmp[$eid] ?? 0);
                $resAmt = round((float) ($researchGrantsByEmp[$eid] ?? 0), 2);
                $lv = round((float) ($leaveDaysByEmp[$eid] ?? 0), 1);
                $od = round((float) ($odDaysByEmp[$eid] ?? 0), 1);
                $lop = round((float) ($lopDaysByEmp[$eid] ?? 0), 1);

                $meetsNorm = $hrs >= $ugcNormHours;
                $totalWeeklyHours += $hrs;
                if ($meetsNorm) {
                    $withinNormTotal++;
                }

                $desig = trim((string) ($e->designation ?: 'Unspecified'));
                $designationCounts[$desig] = ($designationCounts[$desig] ?? 0) + 1;

                $mode = strtolower(trim((string) ($e->mode ?: 'unspecified')));
                $modeCounts[$mode] = ($modeCounts[$mode] ?? 0) + 1;

                $facultyRows[] = [
                    'emp_id' => $e->emp_id,
                    'name' => $e->name,
                    'designation' => $desig,
                    'role' => $e->role,
                    'mode' => $mode,
                    'department_name' => $e->department?->name ?? '—',
                    'weekly_hours' => $hrs,
                    'norm_status' => $hrs >= $ugcNormHours ? 'Met' : ($hrs > 0 ? 'Below Norm' : 'No Slots'),
                    'lp_total' => $lpTot,
                    'lp_approved' => $lpApp,
                    'lp_approval_pct' => $lpTot > 0 ? round(($lpApp / $lpTot) * 100, 1) : 0.0,
                    'subs_completed' => $subs,
                    'exam_duties' => $exams,
                    'verified_fdps' => $fdps,
                    'fdp_support' => $fdpAmt,
                    'verified_research' => $res,
                    'research_grants' => $resAmt,
                    'leave_days' => $lv,
                    'od_days' => $od,
                    'lop_days' => $lop,
                ];

                if ($did !== null && isset($deptAgg[$did])) {
                    $deptAgg[$did]['faculty_count']++;
                    $deptAgg[$did]['weekly_hours'] += $hrs;
                    if ($meetsNorm) {
                        $deptAgg[$did]['within_norm_count']++;
                    }
                    $deptAgg[$did]['lp_total'] += $lpTot;
                    $deptAgg[$did]['lp_approved'] += $lpApp;
                    $deptAgg[$did]['subs_completed'] += $subs;
                    $deptAgg[$did]['exam_duties'] += $exams;
                    $deptAgg[$did]['verified_fdps'] += $fdps;
                    $deptAgg[$did]['fdp_support'] += $fdpAmt;
                    $deptAgg[$did]['verified_research'] += $res;
                    $deptAgg[$did]['research_grants'] += $resAmt;
                    $deptAgg[$did]['leave_days'] += $lv;
                    $deptAgg[$did]['od_days'] += $od;
                    $deptAgg[$did]['lop_days'] += $lop;
                }
            }

            $departmentRows = array_values(array_map(function ($d) {
                $d['avg_weekly_hours'] = $d['faculty_count'] > 0
                    ? round($d['weekly_hours'] / $d['faculty_count'], 1)
                    : 0.0;
                $d['lp_approval_pct'] = $d['lp_total'] > 0
                    ? round(($d['lp_approved'] / $d['lp_total']) * 100, 1)
                    : 0.0;
                $d['fdp_support'] = round($d['fdp_support'], 2);
                $d['research_grants'] = round($d['research_grants'], 2);
                $d['leave_days'] = round($d['leave_days'], 1);
                $d['od_days'] = round($d['od_days'], 1);
                $d['lop_days'] = round($d['lop_days'], 1);

                return $d;
            }, $deptAgg));

            $totalLp = array_sum($lpTotalByEmp);
            $totalLpApp = array_sum($lpApprovedByEmp);
            $facultyCount = count($facultyRows);

            return [
                'summary' => [
                    'faculty_count' => $facultyCount,
                    'departments_count' => count($deptIds),
                    'classes_count' => $classesCount,
                    'subjects_count' => $subjectsCount,
                    'co_defined_subjects' => $coDefinedSubjects,
                    'total_weekly_hours' => $totalWeeklyHours,
                    'avg_weekly_hours' => $facultyCount > 0 ? round($totalWeeklyHours / $facultyCount, 1) : 0.0,
                    'within_norm_count' => $withinNormTotal,
                    'ugc_norm_hours' => $ugcNormHours,
                    'lp_total' => $totalLp,
                    'lp_approved' => $totalLpApp,
                    'lp_approval_pct' => $totalLp > 0 ? round(($totalLpApp / $totalLp) * 100, 1) : 0.0,
                    'lp_co_tagged' => $lpCoTagged,
                    'subs_total' => $subsTotal,
                    'subs_completed' => $subsCompleted,
                    'subs_rate_pct' => $subsTotal > 0 ? round(($subsCompleted / $subsTotal) * 100, 1) : 100.0,
                    'exam_duties' => array_sum($examByEmp),
                    'verified_fdps' => array_sum($fdpCountByEmp),
                    'fdp_support' => round(array_sum($fdpSupportByEmp), 2),
                    'verified_research' => array_sum($researchCountByEmp),
                    'research_grants' => round(array_sum($researchGrantsByEmp), 2),
                    'leave_days' => round(array_sum($leaveDaysByEmp), 1),
                    'od_days' => round(array_sum($odDaysByEmp), 1),
                    'lop_days' => round(array_sum($lopDaysByEmp), 1),
                ],
                'designationBreakdown' => $designationCounts,
                'modeBreakdown' => $modeCounts,
                'indexingBreakdown' => $indexingBreakdown,
                'departments' => $departmentRows,
                'faculty' => $facultyRows,
                'semester' => $semester,
            ];
        });
    }

    public function index()
    {
        $year = (string) request('year', now()->format('Y'));
        if (! preg_match('/^\d{4}$/', $year)) {
            $year = now()->format('Y');
        }
        $deptFilter = (string) request('department_id', '');
        $ugcNorm = max(1, min(40, (int) request('norm', 16)));

        $report = $this->buildReport($year, $deptFilter, $ugcNorm);
        $canFilterDept = $this->canViewAll();
        $departmentsList = $canFilterDept
            ? collect(ReferenceCache::departments())->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])->values()
            : [];

        return Inertia::render('IqacReports/Index', [
            'year' => $year,
            'departmentId' => $deptFilter,
            'ugcNorm' => $ugcNorm,
            'report' => $report,
            'departmentsList' => $departmentsList,
            'canFilterDept' => $canFilterDept,
            'institution' => (string) setting('institution_name', config('app.name', 'Master Timetable')),
            'generatedAt' => now()->format('d/m/Y h:i A'),
        ]);
    }

    public function exportCsv()
    {
        $type = in_array(request('type'), ['summary', 'departments', 'faculty'], true)
            ? request('type')
            : 'summary';
        $year = (string) request('year', now()->format('Y'));
        if (! preg_match('/^\d{4}$/', $year)) {
            $year = now()->format('Y');
        }
        $deptFilter = (string) request('department_id', '');
        $ugcNorm = max(1, min(40, (int) request('norm', 16)));

        $report = $this->buildReport($year, $deptFilter, $ugcNorm);
        $csvCell = static function (mixed $value): string {
            $s = (string) ($value ?? '');
            if ($s !== '' && preg_match('/\A[=+\-@\t\r]/', $s) === 1) {
                $s = "'" . $s;
            }

            return $s;
        };

        $filename = "iqac_naac_{$type}_{$year}.csv";
        audit_log('iqac_export', "Exported IQAC/NAAC {$type} CSV for {$year}");

        return response()->stream(function () use ($type, $report, $year, $csvCell) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");

            if ($type === 'departments') {
                fputcsv($out, [
                    'Department', 'Code', 'Faculty', 'Weekly Hours', 'Avg Hrs/Faculty', 'Meets Norm',
                    'Lesson Plans', 'Approved Plans', 'Delivery %', 'Subs Completed', 'Exam Duties',
                    'Verified FDPs', 'FDP Support (INR)', 'Verified Research', 'Research Grants (INR)',
                    'Paid Leave Days', 'OD/Deputation Days', 'LOP Days',
                ]);
                foreach ($report['departments'] as $d) {
                    fputcsv($out, array_map($csvCell, [
                        $d['department_name'], $d['department_code'], $d['faculty_count'],
                        $d['weekly_hours'], $d['avg_weekly_hours'], $d['within_norm_count'],
                        $d['lp_total'], $d['lp_approved'], $d['lp_approval_pct'],
                        $d['subs_completed'], $d['exam_duties'],
                        $d['verified_fdps'], $d['fdp_support'],
                        $d['verified_research'], $d['research_grants'],
                        $d['leave_days'], $d['od_days'], $d['lop_days'],
                    ]));
                }
            } elseif ($type === 'faculty') {
                fputcsv($out, [
                    'Emp ID', 'Name', 'Designation', 'Role', 'Mode', 'Department',
                    'Weekly Hours', 'UGC Norm Status', 'Lesson Plans', 'Approved Plans', 'Delivery %',
                    'Subs Completed', 'Exam Duties', 'Verified FDPs', 'FDP Support (INR)',
                    'Verified Research', 'Research Grants (INR)', 'Paid Leave Days', 'OD/Deputation Days', 'LOP Days',
                ]);
                foreach ($report['faculty'] as $f) {
                    fputcsv($out, array_map($csvCell, [
                        $f['emp_id'], $f['name'], $f['designation'], $f['role'], $f['mode'], $f['department_name'],
                        $f['weekly_hours'], $f['norm_status'], $f['lp_total'], $f['lp_approved'], $f['lp_approval_pct'],
                        $f['subs_completed'], $f['exam_duties'],
                        $f['verified_fdps'], $f['fdp_support'],
                        $f['verified_research'], $f['research_grants'],
                        $f['leave_days'], $f['od_days'], $f['lop_days'],
                    ]));
                }
            } else {
                $s = $report['summary'];
                fputcsv($out, ['NAAC / AISHE Criterion', 'Metric', 'Value', 'Year / Context']);
                $metrics = [
                    ['Criterion 1 — Curricular Aspects', 'Active Subjects (Current Semester)', $s['subjects_count'], $report['semester']],
                    ['Criterion 1 — Curricular Aspects', 'Subjects with OBE Course Outcomes (CO)', $s['co_defined_subjects'], $report['semester']],
                    ['Criterion 2 — Teaching-Learning', 'Active Classes / Batches', $s['classes_count'], $year],
                    ['Criterion 2 — Teaching-Learning', 'Active Faculty (excl. Admin)', $s['faculty_count'], $year],
                    ['Criterion 2 — Teaching-Learning', 'Average Weekly Teaching Hours / Faculty', $s['avg_weekly_hours'], "UGC Norm: {$s['ugc_norm_hours']} hrs"],
                    ['Criterion 2 — Teaching-Learning', 'Faculty Meeting Workload Norm', $s['within_norm_count'], "of {$s['faculty_count']}"],
                    ['Criterion 2 — Teaching-Learning', 'Lesson Plans Approved / Total', "{$s['lp_approved']} / {$s['lp_total']}", "{$s['lp_approval_pct']}%"],
                    ['Criterion 2 — Teaching-Learning', 'Lesson Plans Tagged to COs', $s['lp_co_tagged'], $year],
                    ['Criterion 2 — Evaluation', 'Exam Invigilation Duties Allotted', $s['exam_duties'], $year],
                    ['Criterion 3 — Research & Innovation', 'Verified Research Outputs', $s['verified_research'], $year],
                    ['Criterion 3 — Research & Innovation', 'Verified Research Grants (INR)', number_format($s['research_grants'], 2, '.', ''), $year],
                    ['Criterion 6 — Faculty Empowerment', 'Verified FDPs / Workshops / Seminars', $s['verified_fdps'], $year],
                    ['Criterion 6 — Faculty Empowerment', 'Financial Support for FDPs (INR)', number_format($s['fdp_support'], 2, '.', ''), $year],
                    ['Criterion 6 — Governance', 'Substitution Duties Completed / Total', "{$s['subs_completed']} / {$s['subs_total']}", "{$s['subs_rate_pct']}%"],
                    ['AISHE / HR Summary', 'Approved Paid Leave Days', $s['leave_days'], $year],
                    ['AISHE / HR Summary', 'Approved On-Duty / Deputation Days', $s['od_days'], $year],
                    ['AISHE / HR Summary', 'Approved LOP Days', $s['lop_days'], $year],
                ];
                foreach ($metrics as $m) {
                    fputcsv($out, array_map($csvCell, $m));
                }
            }

            fclose($out);
        }, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ]);
    }
}
