<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\ExamInvigilation;
use App\Models\FacultyFdp;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\ResearchRecord;
use App\Models\TimetableSlot;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;

class AskCampusController extends Controller
{
    private function canViewAll(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin());
    }

    public function index()
    {
        return Inertia::render('AskCampus/Index', [
            'suggestions' => [
                'Who is free on Day 2 Period 3?',
                'Which faculty have less than 12 hours per week?',
                'Show pending leaves older than 2 days',
                'Total verified research grants in ' . now()->format('Y'),
                'Show verified FDPs this year',
                'Which rooms are free on Day 1 Period 2?',
                'Who is on leave today?',
                'How many pending lesson plans need approval?',
            ],
        ]);
    }

    public function query()
    {
        $user = Auth::user();
        $raw = mb_substr(trim((string) request('q', '')), 0, 200);
        if ($raw === '') {
            return response()->json(['title' => 'Empty query', 'columns' => [], 'rows' => [], 'summary' => 'Please enter a question.']);
        }

        $q = mb_strtolower($raw);
        $semester = (string) setting('academic_semester', 'Odd');
        $year = now()->format('Y');
        $yearMatch = [];
        if (preg_match('/\b(20\d{2})\b/', $q, $yearMatch)) {
            $year = $yearMatch[1];
        }
        $deptIds = $this->canViewAll() ? null : ($user->actsAsHOD() ? $user->managedDepartmentIds() : [(int) $user->department_id]);

        // Intent 1: Free rooms on Day X Period Y
        if (str_contains($q, 'room') && (str_contains($q, 'free') || str_contains($q, 'empty') || str_contains($q, 'available'))) {
            $day = $this->extractDay($q) ?? 1;
            $period = $this->extractPeriod($q) ?? 1;
            $allRooms = TimetableSlot::forActiveSemester($semester)
                ->whereNotNull('room_no')->where('room_no', '!=', '')
                ->distinct()->orderBy('room_no')->pluck('room_no')->all();
            $busy = TimetableSlot::forActiveSemester($semester)
                ->where('day_of_week', $day)->where('period_no', $period)->where('status', 'approved')
                ->whereNotNull('room_no')->pluck('room_no')->map(fn ($r) => strtolower(trim((string) $r)))->all();
            $busySet = array_flip($busy);
            $free = array_values(array_filter($allRooms, fn ($r) => ! isset($busySet[strtolower(trim((string) $r))])));

            return response()->json([
                'intent' => 'free_rooms',
                'title' => "Free Rooms — Day {$day}, Period {$period}",
                'summary' => count($free) . ' room(s) available.',
                'columns' => ['Room No', 'Status'],
                'rows' => array_map(fn ($r) => [$r, 'Available'], $free),
                'link' => '/room-heatmap',
            ]);
        }

        // Intent 2: Free faculty on Day X Period Y
        if (str_contains($q, 'free') && (str_contains($q, 'faculty') || str_contains($q, 'staff') || str_contains($q, 'who'))) {
            $day = $this->extractDay($q) ?? 1;
            $period = $this->extractPeriod($q) ?? 1;
            $busyIds = TimetableSlot::forActiveSemester($semester)
                ->where('day_of_week', $day)->where('period_no', $period)->where('status', 'approved')
                ->pluck('employee_id')->all();

            $free = Employee::with('department:id,name')
                ->where('is_active', true)->where('role', '!=', 'admin')
                ->when($deptIds !== null, fn ($qb) => $qb->whereIn('department_id', $deptIds))
                ->when($busyIds !== [], fn ($qb) => $qb->whereNotIn('id', $busyIds))
                ->orderBy('name')->limit(50)->get(['id', 'emp_id', 'name', 'department_id']);

            return response()->json([
                'intent' => 'free_faculty',
                'title' => "Free Faculty — Day {$day}, Period {$period}",
                'summary' => $free->count() . ' faculty member(s) free in your scope.',
                'columns' => ['Emp ID', 'Name', 'Department'],
                'rows' => $free->map(fn ($e) => [$e->emp_id, $e->name, $e->department?->name ?? '—'])->all(),
                'link' => '/command-center',
            ]);
        }

        // Intent 3: Low / High workload faculty
        if (str_contains($q, 'hour') || str_contains($q, 'workload') || str_contains($q, 'load')) {
            $threshold = 12;
            if (preg_match('/\b(\d{1,2})\b/', $q, $m)) {
                $threshold = (int) $m[1];
            }
            $isHigh = str_contains($q, 'more') || str_contains($q, 'above') || str_contains($q, 'over') || str_contains($q, 'high');

            $employees = Employee::with('department:id,name')
                ->where('is_active', true)->where('role', '!=', 'admin')
                ->when($deptIds !== null, fn ($qb) => $qb->whereIn('department_id', $deptIds))
                ->get(['id', 'emp_id', 'name', 'department_id']);
            $hours = TimetableSlot::forActiveSemester($semester)
                ->where('status', 'approved')
                ->selectRaw('employee_id, COUNT(*) as cnt')
                ->groupBy('employee_id')
                ->pluck('cnt', 'employee_id');

            $matched = [];
            foreach ($employees as $e) {
                $h = (int) ($hours[$e->id] ?? 0);
                if (($isHigh && $h >= $threshold) || (! $isHigh && $h < $threshold)) {
                    $matched[] = [$e->emp_id, $e->name, $e->department?->name ?? '—', "{$h} hrs/wk"];
                }
            }

            return response()->json([
                'intent' => 'workload',
                'title' => $isHigh ? "Faculty with ≥ {$threshold} hrs/week" : "Faculty with < {$threshold} hrs/week",
                'summary' => count($matched) . ' faculty member(s) matched.',
                'columns' => ['Emp ID', 'Name', 'Department', 'Weekly Hours'],
                'rows' => array_slice($matched, 0, 100),
                'link' => '/fairness-radar',
            ]);
        }

        // Intent 4: Leaves today or pending leaves
        if (str_contains($q, 'leave')) {
            $today = now()->toDateString();
            if (str_contains($q, 'pending')) {
                $daysOld = 0;
                if (preg_match('/(\d+)\s*day/', $q, $m)) {
                    $daysOld = (int) $m[1];
                }
                $rows = LeaveRequest::with(['employee:id,emp_id,name,department_id', 'employee.department:id,name'])
                    ->whereIn('status', ['pending_hod', 'pending_principal'])
                    ->when($deptIds !== null, fn ($qb) => $qb->whereHas('employee', fn ($e) => $e->whereIn('department_id', $deptIds)))
                    ->when($daysOld > 0, fn ($qb) => $qb->where('leave_date', '<=', now()->subDays($daysOld)->toDateString()))
                    ->orderBy('leave_date')->limit(50)->get();

                return response()->json([
                    'intent' => 'pending_leaves',
                    'title' => $daysOld > 0 ? "Pending Leaves (≥ {$daysOld} days old)" : 'Pending Leave Requests',
                    'summary' => $rows->count() . ' pending request(s) found.',
                    'columns' => ['Faculty', 'Department', 'Date', 'Nature', 'Status'],
                    'rows' => $rows->map(fn ($l) => [
                        $l->employee?->name ?? '—',
                        $l->employee?->department?->name ?? '—',
                        $l->leave_date?->toDateString() ?? '—',
                        $l->nature,
                        $l->status,
                    ])->all(),
                    'link' => '/leave',
                ]);
            }

            $rows = LeaveRequest::with(['employee:id,emp_id,name,department_id', 'employee.department:id,name'])
                ->where('status', 'approved')
                ->whereDate('leave_date', '<=', $today)
                ->where(fn ($w) => $w->whereDate('due_date', '>=', $today)->orWhere(fn ($w2) => $w2->whereNull('due_date')->whereDate('leave_date', '=', $today)))
                ->when($deptIds !== null, fn ($qb) => $qb->whereHas('employee', fn ($e) => $e->whereIn('department_id', $deptIds)))
                ->get();

            return response()->json([
                'intent' => 'leaves_today',
                'title' => "Faculty on Approved Leave Today ({$today})",
                'summary' => $rows->count() . ' faculty on leave today.',
                'columns' => ['Faculty', 'Department', 'Nature', 'Days'],
                'rows' => $rows->map(fn ($l) => [
                    $l->employee?->name ?? '—',
                    $l->employee?->department?->name ?? '—',
                    $l->nature,
                    (string) $l->days,
                ])->all(),
                'link' => '/leave-calendar',
            ]);
        }

        // Intent 5: Research grants / publications
        if (str_contains($q, 'research') || str_contains($q, 'grant') || str_contains($q, 'patent') || str_contains($q, 'paper')) {
            if (! Schema::hasTable('research_records')) {
                return response()->json(['title' => 'Research Records', 'summary' => 'Module not available.', 'columns' => [], 'rows' => []]);
            }
            $rows = ResearchRecord::with(['employee:id,name,department_id', 'employee.department:id,name'])
                ->where('status', 'verified')
                ->where('publication_date', '>=', "{$year}-01-01")
                ->where('publication_date', '<=', "{$year}-12-31")
                ->when($deptIds !== null, fn ($qb) => $qb->whereHas('employee', fn ($e) => $e->whereIn('department_id', $deptIds)))
                ->orderByDesc('grant_amount')->limit(50)->get();
            $totalGrants = (float) $rows->sum('grant_amount');

            return response()->json([
                'intent' => 'research',
                'title' => "Verified Research & Grants ({$year})",
                'summary' => $rows->count() . ' verified record(s) • Total Grants: ₹' . number_format($totalGrants, 2),
                'columns' => ['Title', 'Faculty', 'Type', 'Indexing', 'Grant (INR)'],
                'rows' => $rows->map(fn ($r) => [$r->title, $r->employee?->name ?? '—', $r->record_type, $r->indexing ?? '—', number_format((float) $r->grant_amount, 2)])->all(),
                'link' => '/research-fdp?tab=research',
            ]);
        }

        // Intent 6: FDPs / Workshops
        if (str_contains($q, 'fdp') || str_contains($q, 'workshop') || str_contains($q, 'seminar')) {
            if (! Schema::hasTable('faculty_fdps')) {
                return response()->json(['title' => 'FDP Records', 'summary' => 'Module not available.', 'columns' => [], 'rows' => []]);
            }
            $rows = FacultyFdp::with('employee:id,name,department_id')
                ->where('status', 'verified')
                ->where('start_date', '>=', "{$year}-01-01")
                ->where('start_date', '<=', "{$year}-12-31")
                ->when($deptIds !== null, fn ($qb) => $qb->whereHas('employee', fn ($e) => $e->whereIn('department_id', $deptIds)))
                ->orderByDesc('start_date')->limit(50)->get();
            $totalSupport = (float) $rows->sum('financial_support_amount');

            return response()->json([
                'intent' => 'fdps',
                'title' => "Verified FDPs & Workshops ({$year})",
                'summary' => $rows->count() . ' verified event(s) • Institutional Support: ₹' . number_format($totalSupport, 2),
                'columns' => ['Title', 'Faculty', 'Organizer', 'Days', 'Support (INR)'],
                'rows' => $rows->map(fn ($f) => [$f->title, $f->employee?->name ?? '—', $f->organizer, (string) $f->duration_days, number_format((float) $f->financial_support_amount, 2)])->all(),
                'link' => '/research-fdp?tab=fdp',
            ]);
        }

        // Intent 7: Pending lesson plans
        if (str_contains($q, 'lesson')) {
            $rows = LessonPlan::with(['employee:id,name,department_id', 'subject:id,code,name'])
                ->whereIn('status', ['pending_hod', 'pending_principal'])
                ->when($deptIds !== null, fn ($qb) => $qb->whereHas('employee', fn ($e) => $e->whereIn('department_id', $deptIds)))
                ->orderBy('plan_date')->limit(50)->get();

            return response()->json([
                'intent' => 'lesson_plans',
                'title' => 'Pending Lesson Plan Approvals',
                'summary' => $rows->count() . ' lesson plan(s) awaiting approval.',
                'columns' => ['Date', 'Faculty', 'Subject', 'Topic', 'Status'],
                'rows' => $rows->map(fn ($p) => [$p->plan_date?->toDateString() ?? '—', $p->employee?->name ?? '—', $p->subject?->code ?? '—', $p->topic, $p->status])->all(),
                'link' => '/lesson-plans',
            ]);
        }

        // Intent 8: Exam duties
        if (str_contains($q, 'exam') || str_contains($q, 'invigilat')) {
            $rows = Schema::hasTable('exam_invigilations')
                ? ExamInvigilation::with(['employee:id,name', 'schedule:id,exam_name,exam_date,session'])
                    ->orderByDesc('id')->limit(50)->get()
                : collect();

            return response()->json([
                'intent' => 'exams',
                'title' => 'Recent Exam Invigilation Duties',
                'summary' => $rows->count() . ' duty assignment(s) found.',
                'columns' => ['Exam', 'Date', 'Session', 'Faculty', 'Role'],
                'rows' => $rows->map(fn ($i) => [$i->schedule?->exam_name ?? '—', $i->schedule?->exam_date?->toDateString() ?? '—', $i->schedule?->session ?? '—', $i->employee?->name ?? '—', $i->duty_role])->all(),
                'link' => '/exams',
            ]);
        }

        return response()->json([
            'intent' => 'fallback',
            'title' => 'Try one of these campus questions',
            'summary' => 'I matched no specific intent for "' . $raw . '". Use keywords like free faculty, free rooms, workload, pending leaves, research grants, FDPs, lesson plans, or exam duties.',
            'columns' => [],
            'rows' => [],
            'link' => null,
        ]);
    }

    private function extractDay(string $q): ?int
    {
        if (preg_match('/day\s*(?:order)?\s*([1-6])/i', $q, $m)) {
            return (int) $m[1];
        }
        $romans = ['i' => 1, 'ii' => 2, 'iii' => 3, 'iv' => 4, 'v' => 5, 'vi' => 6];
        if (preg_match('/day\s+(i{1,3}|iv|vi?)\b/i', $q, $m)) {
            return $romans[strtolower($m[1])] ?? null;
        }

        return null;
    }

    private function extractPeriod(string $q): ?int
    {
        if (preg_match('/(?:period|hour|p)\s*([1-9]|1[0-2])\b/i', $q, $m)) {
            return (int) $m[1];
        }

        return null;
    }
}
