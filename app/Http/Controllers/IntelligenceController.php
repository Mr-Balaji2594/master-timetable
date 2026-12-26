<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\ApprovalDelegation;
use App\Models\CoPoMapping;
use App\Models\CourseOutcome;
use App\Models\Employee;
use App\Models\ExamInvigilation;
use App\Models\FacultyFdp;
use App\Models\FeedbackCampaign;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\ResearchRecord;
use App\Models\Subject;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;

class IntelligenceController extends Controller
{
    private function canViewAll(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin());
    }

    /**
     * #2 NAAC / IQAC Evidence Readiness & Anomaly Detector
     */
    public function readiness()
    {
        $user = Auth::user();
        $year = (string) request('year', now()->format('Y'));
        if (! preg_match('/^\d{4}$/', $year)) {
            $year = now()->format('Y');
        }
        $semester = (string) setting('academic_semester', 'Odd');
        $startStr = "{$year}-01-01";
        $endStr = "{$year}-12-31";
        $deptIds = $this->canViewAll() ? null : $user->managedDepartmentIds();

        $employees = Employee::with('department:id,name')
            ->where('is_active', true)
            ->where('role', '!=', 'admin')
            ->when($deptIds !== null, fn ($q) => $q->whereIn('department_id', $deptIds))
            ->get(['id', 'emp_id', 'name', 'department_id']);
        $empIds = $employees->pluck('id')->all();
        $empCount = count($empIds);

        $slotsByEmp = $empIds === [] ? [] : TimetableSlot::whereIn('employee_id', $empIds)
            ->where('status', 'approved')
            ->forActiveSemester($semester)
            ->selectRaw('employee_id, COUNT(*) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id')
            ->all();

        $plansByEmp = $empIds === [] ? [] : LessonPlan::whereIn('employee_id', $empIds)
            ->where('plan_date', '>=', $startStr)
            ->where('plan_date', '<=', $endStr)
            ->selectRaw('employee_id, COUNT(*) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id')
            ->all();

        $fdpByEmp = [];
        $fdpMissingCert = 0;
        if ($empIds !== [] && Schema::hasTable('faculty_fdps')) {
            $fdpByEmp = FacultyFdp::whereIn('employee_id', $empIds)
                ->where('status', 'verified')
                ->where('start_date', '>=', $startStr)
                ->where('start_date', '<=', $endStr)
                ->selectRaw('employee_id, COUNT(*) as cnt')
                ->groupBy('employee_id')
                ->pluck('cnt', 'employee_id')
                ->all();

            $fdpMissingCert = FacultyFdp::whereIn('employee_id', $empIds)
                ->where('start_date', '>=', $startStr)
                ->where('start_date', '<=', $endStr)
                ->where(fn ($q) => $q->whereNull('certificate_path')->orWhere('certificate_path', ''))
                ->count();
        }

        $researchPending = 0;
        $researchMissingProof = 0;
        if ($empIds !== [] && Schema::hasTable('research_records')) {
            $researchPending = ResearchRecord::whereIn('employee_id', $empIds)
                ->where('status', 'pending')
                ->count();
            $researchMissingProof = ResearchRecord::whereIn('employee_id', $empIds)
                ->where('publication_date', '>=', $startStr)
                ->where('publication_date', '<=', $endStr)
                ->where(fn ($q) => $q->whereNull('document_path')->orWhere('document_path', ''))
                ->count();
        }

        $subjects = Subject::forActiveSemester($semester)
            ->when($deptIds !== null, fn ($q) => $q->whereIn('department_id', $deptIds))
            ->get(['id', 'code', 'name']);
        $subjectIds = $subjects->pluck('id')->all();

        $subjectsWithCo = [];
        $unmappedCos = 0;
        if ($subjectIds !== [] && Schema::hasTable('course_outcomes')) {
            $cos = CourseOutcome::whereIn('subject_id', $subjectIds)->get(['id', 'subject_id', 'code']);
            $subjectsWithCo = $cos->pluck('subject_id')->unique()->all();
            if ($cos->isNotEmpty() && Schema::hasTable('co_po_mappings')) {
                $mappedCoIds = CoPoMapping::whereIn('course_outcome_id', $cos->pluck('id')->all())
                    ->distinct()->pluck('course_outcome_id')->all();
                $unmappedCos = $cos->whereNotIn('id', $mappedCoIds)->count();
            }
        }
        $subjectsMissingCo = count($subjectIds) - count($subjectsWithCo);

        $openAtrs = 0;
        if ($empIds !== [] && Schema::hasTable('feedback_campaigns')) {
            $openAtrs = FeedbackCampaign::whereIn('employee_id', $empIds)
                ->where('atr_status', 'open')
                ->has('responses')
                ->count();
        }

        $teachingNoPlans = [];
        $noVerifiedFdp = [];
        $noTimetableSlots = [];
        foreach ($employees as $e) {
            $hrs = (int) ($slotsByEmp[$e->id] ?? 0);
            $lp = (int) ($plansByEmp[$e->id] ?? 0);
            $fdp = (int) ($fdpByEmp[$e->id] ?? 0);
            if ($hrs > 0 && $lp === 0) {
                $teachingNoPlans[] = ['name' => $e->name, 'emp_id' => $e->emp_id, 'dept' => $e->department?->name ?? '—', 'detail' => "{$hrs} hrs/wk, 0 lesson plans"];
            }
            if ($fdp === 0) {
                $noVerifiedFdp[] = ['name' => $e->name, 'emp_id' => $e->emp_id, 'dept' => $e->department?->name ?? '—', 'detail' => '0 verified FDPs'];
            }
            if ($hrs === 0) {
                $noTimetableSlots[] = ['name' => $e->name, 'emp_id' => $e->emp_id, 'dept' => $e->department?->name ?? '—', 'detail' => 'No approved slots'];
            }
        }

        $pendingApprovals = LeaveRequest::whereIn('employee_id', $empIds ?: [0])
            ->whereIn('status', ['pending_hod', 'pending_principal'])
            ->count()
            + LessonPlan::whereIn('employee_id', $empIds ?: [0])
                ->whereIn('status', ['pending_hod', 'pending_principal'])
                ->count();

        $checks = [
            [
                'key' => 'teaching_plans',
                'criterion' => 'Criterion 2 — Lesson Delivery',
                'title' => 'Active teaching faculty have lesson plans',
                'passed' => count($teachingNoPlans) === 0,
                'weight' => 20,
                'score' => $empCount > 0 ? round(max(0, ($empCount - count($teachingNoPlans)) / $empCount) * 20, 1) : 20,
                'issues_count' => count($teachingNoPlans),
                'severity' => count($teachingNoPlans) > 0 ? 'high' : 'ok',
                'href' => '/lesson-plans',
                'samples' => array_slice($teachingNoPlans, 0, 8),
            ],
            [
                'key' => 'verified_fdp',
                'criterion' => 'Criterion 6 — Faculty Empowerment',
                'title' => 'Faculty have verified FDP / Workshop records',
                'passed' => count($noVerifiedFdp) === 0,
                'weight' => 15,
                'score' => $empCount > 0 ? round(max(0, ($empCount - count($noVerifiedFdp)) / $empCount) * 15, 1) : 15,
                'issues_count' => count($noVerifiedFdp),
                'severity' => count($noVerifiedFdp) > 0 ? 'medium' : 'ok',
                'href' => '/research-fdp?tab=fdp',
                'samples' => array_slice($noVerifiedFdp, 0, 8),
            ],
            [
                'key' => 'fdp_certs',
                'criterion' => 'Criterion 6 — Documentary Proof',
                'title' => 'All FDP entries have uploaded certificate PDFs',
                'passed' => $fdpMissingCert === 0,
                'weight' => 10,
                'score' => $fdpMissingCert === 0 ? 10 : max(0, 10 - $fdpMissingCert * 2),
                'issues_count' => $fdpMissingCert,
                'severity' => $fdpMissingCert > 0 ? 'medium' : 'ok',
                'href' => '/research-fdp?tab=fdp',
                'samples' => [],
            ],
            [
                'key' => 'research_proof',
                'criterion' => 'Criterion 3 — Research Verification',
                'title' => 'Research outputs verified with supporting proof',
                'passed' => ($researchPending + $researchMissingProof) === 0,
                'weight' => 15,
                'score' => ($researchPending + $researchMissingProof) === 0 ? 15 : max(0, 15 - ($researchPending + $researchMissingProof) * 2),
                'issues_count' => $researchPending + $researchMissingProof,
                'severity' => ($researchPending + $researchMissingProof) > 0 ? 'medium' : 'ok',
                'href' => '/research-fdp?tab=research',
                'samples' => [],
            ],
            [
                'key' => 'obe_cos',
                'criterion' => 'Criterion 1 — OBE & CO–PO',
                'title' => 'All active subjects have COs defined',
                'passed' => $subjectsMissingCo === 0,
                'weight' => 15,
                'score' => count($subjectIds) > 0 ? round(max(0, count($subjectsWithCo) / count($subjectIds)) * 15, 1) : 15,
                'issues_count' => $subjectsMissingCo,
                'severity' => $subjectsMissingCo > 0 ? 'high' : 'ok',
                'href' => '/obe-mapping',
                'samples' => [],
            ],
            [
                'key' => 'unmapped_cos',
                'criterion' => 'Criterion 1 — CO–PO Matrix',
                'title' => 'All defined COs mapped to at least one PO/PSO',
                'passed' => $unmappedCos === 0,
                'weight' => 10,
                'score' => $unmappedCos === 0 ? 10 : max(0, 10 - $unmappedCos),
                'issues_count' => $unmappedCos,
                'severity' => $unmappedCos > 0 ? 'medium' : 'ok',
                'href' => '/obe-mapping',
                'samples' => [],
            ],
            [
                'key' => 'feedback_atr',
                'criterion' => 'Criterion 2 — Feedback Loop',
                'title' => 'Student feedback campaigns have closed ATRs',
                'passed' => $openAtrs === 0,
                'weight' => 10,
                'score' => $openAtrs === 0 ? 10 : max(0, 10 - $openAtrs * 2),
                'issues_count' => $openAtrs,
                'severity' => $openAtrs > 0 ? 'medium' : 'ok',
                'href' => '/student-feedback',
                'samples' => [],
            ],
            [
                'key' => 'pending_approvals',
                'criterion' => 'Criterion 6 — Governance',
                'title' => 'No backlog of pending leave / lesson approvals',
                'passed' => $pendingApprovals === 0,
                'weight' => 5,
                'score' => $pendingApprovals === 0 ? 5 : max(0, 5 - min(5, $pendingApprovals)),
                'issues_count' => $pendingApprovals,
                'severity' => $pendingApprovals > 0 ? 'low' : 'ok',
                'href' => '/lesson-plans',
                'samples' => [],
            ],
        ];

        $readinessScore = (int) round(array_sum(array_column($checks, 'score')));

        return Inertia::render('Intelligence/Readiness', [
            'year' => $year,
            'semester' => $semester,
            'score' => min(100, max(0, $readinessScore)),
            'checks' => $checks,
            'noSlotsCount' => count($noTimetableSlots),
            'noSlotsSamples' => array_slice($noTimetableSlots, 0, 8),
        ]);
    }

    /**
     * #3 Silent Academic Risk & Syllabus Drift Predictor
     */
    public function syllabusDrift()
    {
        $user = Auth::user();
        $semester = (string) setting('academic_semester', 'Odd');
        $targetWeeks = max(1, min(30, (int) request('weeks', 15)));
        $today = now()->toDateString();

        $deptIds = $this->canViewAll()
            ? null
            : ($user->actsAsHOD() ? $user->managedDepartmentIds() : null);

        // Remaining working days per day_order (1..6) from cached Academic Calendar map.
        $workingMap = AcademicCalendar::workingDayMap();
        $remainingByOrder = [];
        $totalRemainingCalendarDays = 0;
        foreach ($workingMap as $dateStr => $do) {
            if ($dateStr >= $today && $do >= 1 && $do <= 6) {
                $remainingByOrder[$do] = ($remainingByOrder[$do] ?? 0) + 1;
                $totalRemainingCalendarDays++;
            }
        }

        // Fallback if calendar isn't filled ahead: assume 8 weeks left with balanced day orders.
        $calendarMode = $totalRemainingCalendarDays > 0 ? 'calendar' : 'estimated';
        if ($calendarMode === 'estimated') {
            for ($d = 1; $d <= 6; $d++) {
                $remainingByOrder[$d] = 6;
            }
            $totalRemainingCalendarDays = 36;
        }

        $slots = TimetableSlot::query()
            ->with(['employee:id,emp_id,name,department_id', 'employee.department:id,name', 'schoolClass:id,name,year', 'subject:id,code,name,lecture_hours_per_week'])
            ->where('status', 'approved')
            ->forActiveSemester($semester)
            ->when($user->isStaff(), fn ($q) => $q->where('employee_id', $user->id))
            ->when($deptIds !== null, fn ($q) => $q->whereHas('employee', fn ($e) => $e->whereIn('department_id', $deptIds)))
            ->get();

        $grouped = $slots->groupBy(fn ($s) => "{$s->employee_id}|{$s->class_id}|{$s->subject_id}");

        $plans = LessonPlan::query()
            ->forActiveSemester($semester)
            ->when($user->isStaff(), fn ($q) => $q->where('employee_id', $user->id))
            ->whereIn('status', ['approved', 'pending_hod', 'pending_principal'])
            ->toBase()
            ->get(['employee_id', 'class_id', 'subject_id', 'period', 'period_to', 'status']);

        $doneByKey = [];
        foreach ($plans as $p) {
            $k = "{$p->employee_id}|{$p->class_id}|{$p->subject_id}";
            $span = 1;
            if ($p->period !== null && $p->period_to !== null && (int) $p->period_to > (int) $p->period) {
                $span = ((int) $p->period_to - (int) $p->period) + 1;
            }
            $doneByKey[$k] = ($doneByKey[$k] ?? 0) + $span;
        }

        $rows = [];
        foreach ($grouped as $key => $groupSlots) {
            $first = $groupSlots->first();
            $weeklyHours = $groupSlots->count();
            $targetHours = max($weeklyHours, ($first->subject?->lecture_hours_per_week ?: $weeklyHours) * $targetWeeks);
            $delivered = (int) ($doneByKey[$key] ?? 0);

            $remainingPotential = 0;
            foreach ($groupSlots as $s) {
                $remainingPotential += (int) ($remainingByOrder[(int) $s->day_of_week] ?? 0);
            }

            $projectedTotal = $delivered + $remainingPotential;
            $gap = $projectedTotal - $targetHours;
            $progressPct = $targetHours > 0 ? min(100, round(($delivered / $targetHours) * 100, 1)) : 0;

            $risk = $gap >= 0 ? 'on_track' : ($gap >= -6 ? 'at_risk' : 'behind');
            $extraPerWeek = ($gap < 0 && $totalRemainingCalendarDays > 0)
                ? round(abs($gap) / max(1, $totalRemainingCalendarDays / 6), 1)
                : 0;

            $rows[] = [
                'key' => $key,
                'employee_name' => $first->employee?->name ?? '—',
                'department_name' => $first->employee?->department?->name ?? '—',
                'class_name' => trim(($first->schoolClass?->name ?? '—') . ' ' . ($first->schoolClass?->year ?? '')),
                'subject_code' => $first->subject?->code ?? '',
                'subject_name' => $first->subject?->name ?? '—',
                'weekly_hours' => $weeklyHours,
                'target_hours' => $targetHours,
                'delivered_hours' => $delivered,
                'remaining_capacity' => $remainingPotential,
                'projected_total' => $projectedTotal,
                'gap_hours' => $gap,
                'progress_pct' => $progressPct,
                'extra_per_week' => $extraPerWeek,
                'risk' => $risk,
            ];
        }

        usort($rows, fn ($a, $b) => $a['gap_hours'] <=> $b['gap_hours']);

        return Inertia::render('Intelligence/SyllabusDrift', [
            'rows' => $rows,
            'semester' => $semester,
            'targetWeeks' => $targetWeeks,
            'calendarMode' => $calendarMode,
            'remainingWorkingDays' => $totalRemainingCalendarDays,
            'stats' => [
                'total' => count($rows),
                'on_track' => count(array_filter($rows, fn ($r) => $r['risk'] === 'on_track')),
                'at_risk' => count(array_filter($rows, fn ($r) => $r['risk'] === 'at_risk')),
                'behind' => count(array_filter($rows, fn ($r) => $r['risk'] === 'behind')),
            ],
        ]);
    }

    /**
     * #4 Fairness & Burnout Radar
     */
    public function fairnessRadar()
    {
        $user = Auth::user();
        $semester = (string) setting('academic_semester', 'Odd');
        $monthStart = now()->startOfMonth()->toDateString();
        $monthEnd = now()->endOfMonth()->toDateString();
        $yearStart = now()->startOfYear()->toDateString();
        $yearEnd = now()->endOfYear()->toDateString();
        $deptIds = $this->canViewAll() ? null : $user->managedDepartmentIds();

        $employees = Employee::with('department:id,name')
            ->where('is_active', true)
            ->where('role', '!=', 'admin')
            ->when($deptIds !== null, fn ($q) => $q->whereIn('department_id', $deptIds))
            ->orderBy('name')
            ->get(['id', 'emp_id', 'name', 'designation', 'department_id', 'role']);
        $empIds = $employees->pluck('id')->all();

        $slots = $empIds === [] ? collect() : TimetableSlot::whereIn('employee_id', $empIds)
            ->where('status', 'approved')
            ->forActiveSemester($semester)
            ->toBase()
            ->get(['employee_id', 'day_of_week', 'period_no']);

        $slotsByEmp = $slots->groupBy('employee_id');

        $monthlySubs = $empIds === [] ? [] : SubstitutionDuty::whereIn('substitute_employee_id', $empIds)
            ->where('leave_date', '>=', $monthStart)
            ->where('leave_date', '<=', $monthEnd)
            ->where('status', '!=', 'cancelled')
            ->selectRaw('substitute_employee_id as emp_id, COUNT(*) as cnt')
            ->groupBy('substitute_employee_id')
            ->pluck('cnt', 'emp_id')
            ->all();

        $examDuties = $empIds === [] ? [] : ExamInvigilation::whereIn('employee_id', $empIds)
            ->whereHas('schedule', fn ($q) => $q->where('exam_date', '>=', $yearStart)->where('exam_date', '<=', $yearEnd))
            ->selectRaw('employee_id, COUNT(*) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id')
            ->all();

        $delegationCounts = [];
        if ($empIds !== [] && Schema::hasTable('approval_delegations')) {
            $today = now()->toDateString();
            $delegationCounts = ApprovalDelegation::whereIn('to_employee_id', $empIds)
                ->where('is_active', true)
                ->where('starts_on', '<=', $today)
                ->where('ends_on', '>=', $today)
                ->selectRaw('to_employee_id as emp_id, COUNT(*) as cnt')
                ->groupBy('to_employee_id')
                ->pluck('cnt', 'emp_id')
                ->all();
        }

        $rows = [];
        foreach ($employees as $e) {
            $mySlots = $slotsByEmp->get($e->id, collect());
            $weeklyHours = $mySlots->count();

            // Compute max consecutive periods streak on any single day.
            $maxStreak = 0;
            $heavyDays = 0;
            foreach ($mySlots->groupBy('day_of_week') as $daySlots) {
                $periods = $daySlots->pluck('period_no')->map(fn ($v) => (int) $v)->unique()->sort()->values()->all();
                if (count($periods) >= 5) {
                    $heavyDays++;
                }
                $streak = 0;
                $prev = null;
                foreach ($periods as $p) {
                    $streak = ($prev !== null && $p === $prev + 1) ? $streak + 1 : 1;
                    $maxStreak = max($maxStreak, $streak);
                    $prev = $p;
                }
            }

            $subs = (int) ($monthlySubs[$e->id] ?? 0);
            $exams = (int) ($examDuties[$e->id] ?? 0);
            $isHodRole = $e->role === 'hod' || ! empty($delegationCounts[$e->id]);

            // Weighted True Faculty Load Index (normalized 0–100+).
            $loadIndex = round(
                ($weeklyHours * 3.0)
                + ($subs * 4.0)
                + ($exams * 2.0)
                + (max(0, $maxStreak - 2) * 8.0)
                + ($heavyDays * 4.0)
                + ($isHodRole ? 10.0 : 0.0),
                1
            );

            $band = $loadIndex >= 85 ? 'overloaded' : ($loadIndex >= 60 ? 'heavy' : ($loadIndex >= 30 ? 'balanced' : 'light'));

            $rows[] = [
                'emp_id' => $e->emp_id,
                'name' => $e->name,
                'designation' => $e->designation ?? '',
                'department_name' => $e->department?->name ?? '—',
                'weekly_hours' => $weeklyHours,
                'max_streak' => $maxStreak,
                'heavy_days' => $heavyDays,
                'monthly_subs' => $subs,
                'exam_duties' => $exams,
                'admin_load' => $isHodRole ? 'HOD / Acting' : '—',
                'load_index' => $loadIndex,
                'band' => $band,
            ];
        }

        usort($rows, fn ($a, $b) => $b['load_index'] <=> $a['load_index']);
        $avgLoad = count($rows) > 0 ? round(array_sum(array_column($rows, 'load_index')) / count($rows), 1) : 0;

        return Inertia::render('Intelligence/FairnessRadar', [
            'rows' => $rows,
            'semester' => $semester,
            'avgLoad' => $avgLoad,
            'stats' => [
                'total' => count($rows),
                'overloaded' => count(array_filter($rows, fn ($r) => $r['band'] === 'overloaded')),
                'heavy' => count(array_filter($rows, fn ($r) => $r['band'] === 'heavy')),
                'balanced' => count(array_filter($rows, fn ($r) => $r['band'] === 'balanced')),
                'light' => count(array_filter($rows, fn ($r) => $r['band'] === 'light')),
            ],
        ]);
    }
}
