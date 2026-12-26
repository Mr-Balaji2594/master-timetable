<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\Employee;
use App\Models\EmployeeSubject;
use App\Models\ExamInvigilation;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use App\Services\NotificationService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;

class CommandCenterController extends Controller
{
    private function canManageAll(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal());
    }

    private function buildBoard(string $date): array
    {
        $user = Auth::user();
        $semester = (string) setting('academic_semester', 'Odd');
        $periodsPerDay = max(1, min(12, (int) setting('periods_per_day', 6)));
        $timingsRaw = (string) setting('period_timings', '09:00-10:00, 10:00-11:00, 11:00-12:00, 12:00-13:00, 13:00-14:00, 14:00-15:00');
        $timings = array_values(array_map('trim', explode(',', $timingsRaw)));

        $workingMap = AcademicCalendar::workingDayMap();
        $cal = AcademicCalendar::where('calendar_date', $date)->first();
        $isWorkingDay = array_key_exists($date, $workingMap)
            ? true
            : ($cal ? (bool) $cal->is_working_day : (Carbon::parse($date)->dayOfWeek !== Carbon::SUNDAY));
        $dayOrder = $workingMap[$date] ?? ($isWorkingDay ? (Carbon::parse($date)->dayOfWeekIso <= 6 ? Carbon::parse($date)->dayOfWeekIso : null) : null);
        $dayRemarks = $cal?->remarks;

        $deptIds = $this->canManageAll() ? null : ($user->actsAsHOD() ? $user->managedDepartmentIds() : [(int) $user->department_id]);

        if (! $isWorkingDay || $dayOrder === null) {
            return [
                'date' => $date,
                'is_working_day' => $isWorkingDay,
                'day_order' => $dayOrder,
                'remarks' => $dayRemarks,
                'semester' => $semester,
                'periods_per_day' => $periodsPerDay,
                'timings' => $timings,
                'gaps' => [],
                'stats' => [
                    'absent_faculty' => 0,
                    'total_at_risk' => 0,
                    'covered' => 0,
                    'uncovered' => 0,
                    'coverage_pct' => 100,
                ],
            ];
        }

        // 1. Faculty unavailable today via approved leaves (excluding early/late permissions).
        $leaveEmpIds = LeaveRequest::query()
            ->where('status', 'approved')
            ->whereNotIn('nature', ['early_permission', 'late_permission'])
            ->whereDate('leave_date', '<=', $date)
            ->where(fn ($q) => $q->whereDate('due_date', '>=', $date)
                ->orWhere(fn ($q2) => $q2->whereNull('due_date')->whereDate('leave_date', '=', $date)))
            ->pluck('employee_id')
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->all();

        // 2. Faculty busy with exam invigilation today.
        $examBusyMap = [];
        if (Schema::hasTable('exam_invigilations')) {
            $examRows = ExamInvigilation::with('schedule:id,exam_date,session')
                ->whereHas('schedule', fn ($q) => $q->where('exam_date', $date))
                ->get(['id', 'exam_schedule_id', 'employee_id']);
            foreach ($examRows as $er) {
                $sess = strtoupper((string) ($er->schedule?->session ?? 'FN'));
                $examBusyMap[(int) $er->employee_id][$sess] = true;
            }
        }

        $unavailableAllDay = array_flip($leaveEmpIds);
        $activeEmployees = Employee::query()
            ->with('department:id,name')
            ->where('is_active', true)
            ->where('role', '!=', 'admin')
            ->orderBy('name')
            ->get(['id', 'emp_id', 'name', 'department_id', 'designation']);
        $empById = $activeEmployees->keyBy('id');

        // 3. All approved slots for this Day Order.
        $allSlots = TimetableSlot::query()
            ->with(['schoolClass:id,name,year,department_id', 'subject:id,name,code,department_id', 'employee:id,emp_id,name,department_id'])
            ->where('day_of_week', $dayOrder)
            ->where('status', 'approved')
            ->forActiveSemester($semester)
            ->get();

        $busyByPeriod = [];
        foreach ($allSlots as $s) {
            $busyByPeriod[(int) $s->period_no][(int) $s->employee_id] = true;
        }

        // 4. Existing substitutions today.
        $existingSubs = SubstitutionDuty::query()
            ->with('substituteEmployee:id,emp_id,name')
            ->where('leave_date', $date)
            ->where('status', '!=', 'cancelled')
            ->get();
        $subBySlotKey = [];
        $subCountToday = [];
        foreach ($existingSubs as $sub) {
            $k = "{$sub->original_employee_id}|{$sub->class_id}|{$sub->subject_id}|{$sub->period_no}";
            $subBySlotKey[$k] = $sub;
            $subCountToday[(int) $sub->substitute_employee_id] = ($subCountToday[(int) $sub->substitute_employee_id] ?? 0) + 1;
            $busyByPeriod[(int) $sub->period_no][(int) $sub->substitute_employee_id] = true;
        }

        // 5. Monthly substitution load for fairness ranking.
        $monthStart = Carbon::parse($date)->startOfMonth()->toDateString();
        $monthEnd = Carbon::parse($date)->endOfMonth()->toDateString();
        $monthlyLoad = SubstitutionDuty::query()
            ->where('leave_date', '>=', $monthStart)
            ->where('leave_date', '<=', $monthEnd)
            ->where('status', '!=', 'cancelled')
            ->selectRaw('substitute_employee_id as emp_id, COUNT(*) as cnt')
            ->groupBy('substitute_employee_id')
            ->pluck('cnt', 'emp_id')
            ->map(fn ($v) => (int) $v)
            ->all();

        // 6. Subject expertise map.
        $subjectOwners = [];
        foreach (EmployeeSubject::forActiveSemester($semester)->toBase()->get(['employee_id', 'subject_id']) as $es) {
            $subjectOwners[(int) $es->subject_id][(int) $es->employee_id] = true;
        }

        // 7. Identify at-risk slots inside caller's department scope.
        $absentInScope = [];
        $gaps = [];
        $coveredCount = 0;

        foreach ($allSlots->sortBy([['period_no', 'asc'], ['employee_id', 'asc']]) as $slot) {
            $origId = (int) $slot->employee_id;
            $origDeptId = $slot->employee?->department_id !== null ? (int) $slot->employee->department_id : null;
            if ($deptIds !== null && ($origDeptId === null || ! in_array($origDeptId, $deptIds, true))) {
                continue;
            }

            $p = (int) $slot->period_no;
            $session = $p <= (int) ceil($periodsPerDay / 2) ? 'FN' : 'AN';
            $onLeave = isset($unavailableAllDay[$origId]);
            $onExam = ! empty($examBusyMap[$origId][$session]);
            if (! $onLeave && ! $onExam) {
                continue;
            }

            $absentInScope[$origId] = true;
            $subKey = "{$origId}|{$slot->class_id}|{$slot->subject_id}|{$p}";
            $existing = $subBySlotKey[$subKey] ?? null;
            if ($existing) {
                $coveredCount++;
            }

            // Rank best-fit free faculty for uncovered slots.
            $candidates = [];
            if (! $existing) {
                foreach ($activeEmployees as $cand) {
                    $cid = (int) $cand->id;
                    if ($cid === $origId) {
                        continue;
                    }
                    if (isset($unavailableAllDay[$cid])) {
                        continue;
                    }
                    if (! empty($examBusyMap[$cid][$session])) {
                        continue;
                    }
                    if (! empty($busyByPeriod[$p][$cid])) {
                        continue;
                    }

                    $score = 50;
                    $reasons = [];
                    if (! empty($subjectOwners[(int) $slot->subject_id][$cid])) {
                        $score += 35;
                        $reasons[] = 'Same Subject';
                    }
                    if ($origDeptId !== null && (int) $cand->department_id === $origDeptId) {
                        $score += 20;
                        $reasons[] = 'Same Dept';
                    }
                    $mLoad = $monthlyLoad[$cid] ?? 0;
                    $tLoad = $subCountToday[$cid] ?? 0;
                    $score -= ($mLoad * 2 + $tLoad * 12);
                    if (! empty($busyByPeriod[$p - 1][$cid])) {
                        $score -= 5;
                    }
                    if (! empty($busyByPeriod[$p + 1][$cid])) {
                        $score -= 5;
                    }
                    if ($reasons === []) {
                        $reasons[] = 'Free Slot';
                    }

                    $candidates[] = [
                        'id' => $cid,
                        'name' => $cand->name,
                        'emp_id' => $cand->emp_id,
                        'department_name' => $cand->department?->name ?? '—',
                        'monthly_subs' => $mLoad,
                        'today_subs' => $tLoad,
                        'score' => $score,
                        'reason' => implode(' • ', $reasons),
                    ];
                }

                usort($candidates, fn ($a, $b) => $b['score'] <=> $a['score']);
                $candidates = array_slice($candidates, 0, 8);
            }

            $gaps[] = [
                'slot_id' => (int) $slot->id,
                'period_no' => $p,
                'timing' => $timings[$p - 1] ?? "Period {$p}",
                'original_employee_id' => $origId,
                'original_name' => $slot->employee?->name ?? '—',
                'original_emp_id' => $slot->employee?->emp_id ?? '',
                'department_name' => $empById->get($origId)?->department?->name ?? '—',
                'class_id' => (int) $slot->class_id,
                'class_name' => trim(($slot->schoolClass?->name ?? '—') . ' ' . ($slot->schoolClass?->year ?? '')),
                'subject_id' => (int) $slot->subject_id,
                'subject_name' => $slot->subject?->name ?? '—',
                'subject_code' => $slot->subject?->code ?? '',
                'room_no' => $slot->room_no ?: '—',
                'reason' => $onLeave ? 'Approved Leave' : "Exam Duty ({$session})",
                'substitution_id' => $existing ? (int) $existing->id : null,
                'substitute_name' => $existing?->substituteEmployee?->name,
                'substitute_status' => $existing?->status,
                'candidates' => $candidates,
            ];
        }

        $total = count($gaps);

        return [
            'date' => $date,
            'is_working_day' => $isWorkingDay,
            'day_order' => $dayOrder,
            'remarks' => $dayRemarks,
            'semester' => $semester,
            'periods_per_day' => $periodsPerDay,
            'timings' => $timings,
            'gaps' => $gaps,
            'stats' => [
                'absent_faculty' => count($absentInScope),
                'total_at_risk' => $total,
                'covered' => $coveredCount,
                'uncovered' => $total - $coveredCount,
                'coverage_pct' => $total > 0 ? (int) round(($coveredCount / $total) * 100) : 100,
            ],
        ];
    }

    public function index()
    {
        $date = (string) request('date', now()->toDateString());
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            $date = now()->toDateString();
        }

        $board = $this->buildBoard($date);

        return Inertia::render('CommandCenter/Index', [
            'board' => $board,
        ]);
    }

    public function assign()
    {
        $data = request()->validate([
            'date' => ['required', 'date'],
            'original_employee_id' => ['required', 'integer', 'exists:employees,id'],
            'substitute_employee_id' => ['required', 'integer', 'exists:employees,id', 'different:original_employee_id'],
            'class_id' => ['required', 'integer', 'exists:classes,id'],
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'day_of_week' => ['required', 'integer', 'between:1,6'],
            'period_no' => ['required', 'integer', 'between:1,12'],
        ]);

        $user = Auth::user();
        $origEmp = Employee::findOrFail((int) $data['original_employee_id']);
        if (! $this->canManageAll() && ! $user->managesDepartment($origEmp->department_id !== null ? (int) $origEmp->department_id : null)) {
            abort(403, 'Unauthorized for this department.');
        }

        $duty = SubstitutionDuty::firstOrCreate(
            [
                'original_employee_id' => (int) $data['original_employee_id'],
                'class_id' => (int) $data['class_id'],
                'subject_id' => (int) $data['subject_id'],
                'period_no' => (int) $data['period_no'],
                'leave_date' => $data['date'],
            ],
            [
                'substitute_employee_id' => (int) $data['substitute_employee_id'],
                'day_of_week' => (int) $data['day_of_week'],
                'status' => 'assigned',
                'compensation_hours' => 1,
            ]
        );

        NotificationService::notify(
            (int) $duty->substitute_employee_id,
            "Substitution Assigned — Period {$duty->period_no}",
            "Please cover {$origEmp->name}'s class on {$data['date']}. Tap to open the Proxy Handover Pack.",
            'warning',
            "/substitution/{$duty->id}/handover"
        );

        audit_log('command_center_assign', "Assigned substitution #{$duty->id} on {$data['date']} P{$duty->period_no}");

        return redirect()->back()->with('success', 'Substitute assigned and Proxy Handover Pack sent.');
    }

    public function autoCover()
    {
        $date = (string) request('date', now()->toDateString());
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            $date = now()->toDateString();
        }

        $board = $this->buildBoard($date);
        if (! $board['is_working_day'] || ! $board['day_order']) {
            return redirect()->back()->with('error', 'Selected date is not a scheduled working day.');
        }

        $assignedCount = 0;
        $takenByPeriod = [];

        DB::transaction(function () use ($board, $date, &$assignedCount, &$takenByPeriod) {
            foreach ($board['gaps'] as $gap) {
                if ($gap['substitution_id'] !== null) {
                    continue;
                }
                $p = (int) $gap['period_no'];
                $chosen = null;
                foreach ($gap['candidates'] as $cand) {
                    if (! empty($takenByPeriod[$p][$cand['id']])) {
                        continue;
                    }
                    $chosen = $cand;
                    break;
                }
                if (! $chosen) {
                    continue;
                }

                $duty = SubstitutionDuty::create([
                    'original_employee_id' => $gap['original_employee_id'],
                    'substitute_employee_id' => $chosen['id'],
                    'class_id' => $gap['class_id'],
                    'subject_id' => $gap['subject_id'],
                    'day_of_week' => $board['day_order'],
                    'period_no' => $p,
                    'leave_date' => $date,
                    'status' => 'assigned',
                    'compensation_hours' => 1,
                ]);
                $takenByPeriod[$p][$chosen['id']] = true;
                $assignedCount++;

                NotificationService::notify(
                    (int) $chosen['id'],
                    "Auto-Assigned Substitution — P{$p}",
                    "Covering {$gap['class_name']} ({$gap['subject_code']}) on {$date}. Open Proxy Handover Pack.",
                    'warning',
                    "/substitution/{$duty->id}/handover"
                );
            }
        });

        audit_log('command_center_autocover', "Auto-covered {$assignedCount} period(s) on {$date}");

        return redirect()->back()->with(
            $assignedCount > 0 ? 'success' : 'error',
            $assignedCount > 0
                ? "Auto-covered {$assignedCount} period(s) using fairness ranking and sent Proxy Handover Packs."
                : 'No uncovered periods had eligible free faculty.'
        );
    }

    public function handover(SubstitutionDuty $substitution)
    {
        $user = Auth::user();
        $substitution->load([
            'originalEmployee:id,emp_id,name,designation,department_id',
            'originalEmployee.department:id,name',
            'substituteEmployee:id,emp_id,name,designation',
            'class:id,name,year',
            'subject:id,code,name',
        ]);

        $isInvolved = (int) $substitution->original_employee_id === (int) $user->id
            || (int) $substitution->substitute_employee_id === (int) $user->id;
        $origDept = $substitution->originalEmployee?->department_id !== null ? (int) $substitution->originalEmployee->department_id : null;
        $inScope = $this->canManageAll() || ($user->actsAsHOD() && $user->managesDepartment($origDept));

        if (! $isInvolved && ! $inScope) {
            abort(403, 'You are not authorized to view this handover pack.');
        }

        // Latest approved lesson plans for this exact (class, subject) by the absent faculty.
        $recentPlans = LessonPlan::query()
            ->where('employee_id', $substitution->original_employee_id)
            ->where('class_id', $substitution->class_id)
            ->where('subject_id', $substitution->subject_id)
            ->where('status', 'approved')
            ->orderByDesc('plan_date')
            ->orderByDesc('period')
            ->limit(5)
            ->get()
            ->map(fn ($p) => [
                'id' => (int) $p->id,
                'plan_date' => $p->plan_date?->toDateString(),
                'unit' => $p->unit ?: '—',
                'co_code' => $p->co_code ?: null,
                'bloom_level' => $p->bloom_level ?: null,
                'topic' => $p->topic,
                'description' => $p->description ?? '',
                'resource_url' => $p->resource_url,
                'has_attachment' => ! empty($p->attachment_path),
                'attachment_name' => $p->attachment_name,
            ])
            ->values();

        // Fallback: latest pending plan if no approved one exists yet.
        $latestPlanned = LessonPlan::query()
            ->where('employee_id', $substitution->original_employee_id)
            ->where('class_id', $substitution->class_id)
            ->where('subject_id', $substitution->subject_id)
            ->where('plan_date', '>=', $substitution->leave_date?->toDateString() ?? now()->toDateString())
            ->orderBy('plan_date')
            ->first();

        return Inertia::render('Substitution/Handover', [
            'institution' => (string) setting('institution_name', config('app.name', 'Master Timetable')),
            'duty' => [
                'id' => (int) $substitution->id,
                'leave_date' => $substitution->leave_date?->toDateString(),
                'day_of_week' => (int) $substitution->day_of_week,
                'period_no' => (int) $substitution->period_no,
                'status' => $substitution->status,
                'original_name' => $substitution->originalEmployee?->name ?? '—',
                'original_emp_id' => $substitution->originalEmployee?->emp_id ?? '',
                'department_name' => $substitution->originalEmployee?->department?->name ?? '—',
                'substitute_name' => $substitution->substituteEmployee?->name ?? '—',
                'substitute_emp_id' => $substitution->substituteEmployee?->emp_id ?? '',
                'class_name' => trim(($substitution->class?->name ?? '—') . ' ' . ($substitution->class?->year ?? '')),
                'subject_name' => $substitution->subject?->name ?? '—',
                'subject_code' => $substitution->subject?->code ?? '',
            ],
            'recentPlans' => $recentPlans,
            'nextPlanned' => $latestPlanned ? [
                'id' => (int) $latestPlanned->id,
                'plan_date' => $latestPlanned->plan_date?->toDateString(),
                'unit' => $latestPlanned->unit ?: '—',
                'co_code' => $latestPlanned->co_code ?: null,
                'bloom_level' => $latestPlanned->bloom_level ?: null,
                'topic' => $latestPlanned->topic,
                'description' => $latestPlanned->description ?? '',
                'resource_url' => $latestPlanned->resource_url,
                'has_attachment' => ! empty($latestPlanned->attachment_path),
            ] : null,
        ]);
    }
}
