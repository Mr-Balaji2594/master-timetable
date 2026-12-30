<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\ExamInvigilation;
use App\Models\Notice;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\TimetableSlot;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CampusToolsController extends Controller
{
    public function quickSearch(Request $request): JsonResponse
    {
        $q = trim((string) scalar_input('q', ''));
        if ($q === '' || mb_strlen($q) < 2) {
            return response()->json([
                'success' => true,
                'data' => [
                    'employees' => [],
                    'subjects' => [],
                    'classes' => [],
                    'notices' => [],
                ],
            ]);
        }

        $escaped = like_escape($q);

        $employees = Employee::query()
            ->with('department:id,name')
            ->where('is_active', true)
            ->where(fn ($w) => $w->where('name', 'like', "%{$escaped}%")->orWhere('emp_id', 'like', "%{$escaped}%"))
            ->limit(8)
            ->get(['id', 'emp_id', 'name', 'department_id', 'designation'])
            ->map(fn (Employee $e) => [
                'id' => $e->id,
                'title' => "{$e->name} ({$e->emp_id})",
                'subtitle' => ($e->designation ?: 'Staff') . ' • ' . ($e->department?->name ?? 'College'),
            ]);

        $subjects = Subject::query()
            ->where(fn ($w) => $w->where('name', 'like', "%{$escaped}%")->orWhere('code', 'like', "%{$escaped}%"))
            ->limit(8)
            ->get(['id', 'code', 'name', 'semester'])
            ->map(fn (Subject $s) => [
                'id' => $s->id,
                'title' => "{$s->name} ({$s->code})",
                'subtitle' => "Semester {$s->semester}",
            ]);

        $classes = SchoolClass::query()
            ->where('name', 'like', "%{$escaped}%")
            ->limit(8)
            ->get(['id', 'name', 'year', 'section'])
            ->map(fn (SchoolClass $c) => [
                'id' => $c->id,
                'title' => $c->name,
                'subtitle' => "Year {$c->year} • Sec {$c->section}",
            ]);

        $notices = Notice::query()
            ->where('title', 'like', "%{$escaped}%")
            ->orderByDesc('created_at')
            ->limit(6)
            ->get(['id', 'title', 'category'])
            ->map(fn (Notice $n) => [
                'id' => $n->id,
                'title' => $n->title,
                'subtitle' => ucfirst((string) ($n->category ?: 'general')),
            ]);

        return response()->json([
            'success' => true,
            'data' => [
                'employees' => $employees->values(),
                'subjects' => $subjects->values(),
                'classes' => $classes->values(),
                'notices' => $notices->values(),
            ],
        ]);
    }

    public function freeRooms(Request $request): JsonResponse
    {
        $day = (int) $request->query('day', now()->dayOfWeekIso);
        $period = (int) $request->query('period', 1);

        $allRooms = TimetableSlot::query()
            ->forActiveSemester()
            ->whereNotNull('room_no')
            ->where('room_no', '!=', '')
            ->distinct()
            ->orderBy('room_no')
            ->pluck('room_no')
            ->all();

        $occupied = TimetableSlot::query()
            ->forActiveSemester()
            ->where('day_of_week', $day)
            ->where('period_no', $period)
            ->whereNotNull('room_no')
            ->where('room_no', '!=', '')
            ->distinct()
            ->pluck('room_no')
            ->all();

        $free = array_values(array_diff($allRooms, $occupied));

        return response()->json([
            'success' => true,
            'data' => [
                'day' => $day,
                'period' => $period,
                'free_rooms' => $free,
                'occupied_rooms' => array_values($occupied),
                'total_rooms' => count($allRooms),
            ],
        ]);
    }

    public function workload(Request $request): JsonResponse
    {
        $user = $request->user();
        $isExecutive = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();

        $counts = TimetableSlot::query()
            ->forActiveSemester()
            ->select('employee_id', DB::raw('COUNT(*) as periods_count'))
            ->groupBy('employee_id')
            ->pluck('periods_count', 'employee_id');

        $empQuery = Employee::query()
            ->with('department:id,name')
            ->where('is_active', true)
            ->orderBy('name');

        if (! $isExecutive) {
            if ($user->actsAsHOD()) {
                $empQuery->whereIn('department_id', $user->managedDepartmentIds());
            } else {
                $empQuery->where('id', $user->id);
            }
        }

        $items = $empQuery->limit(80)->get()->map(fn (Employee $e) => [
            'id' => $e->id,
            'emp_id' => $e->emp_id,
            'name' => $e->name,
            'department_name' => $e->department?->name,
            'periods_per_week' => (int) ($counts[$e->id] ?? 0),
        ])->sortByDesc('periods_per_week')->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function myExamDuties(Request $request): JsonResponse
    {
        $user = $request->user();
        $activeSemester = (string) setting('academic_semester', 'Odd');
        $variants = array_values(array_unique([$activeSemester, strtolower($activeSemester), ucfirst(strtolower($activeSemester))]));

        $items = ExamInvigilation::query()
            ->with(['schedule.subject:id,name,code', 'schedule.schoolClass:id,name'])
            ->where('employee_id', $user->id)
            ->whereHas('schedule', function ($q) use ($activeSemester, $variants) {
                $q->whereIn('semester', $variants);
                if (strtolower($activeSemester) === 'odd') {
                    $q->orWhereNull('semester')->orWhere('semester', '');
                }
            })
            ->orderByDesc('id')
            ->limit(40)
            ->get()
            ->map(fn (ExamInvigilation $inv) => [
                'id' => $inv->id,
                'exam_name' => $inv->schedule?->exam_name,
                'exam_date' => $inv->schedule?->exam_date?->toDateString(),
                'session' => $inv->schedule?->session,
                'room_no' => $inv->room_no ?: $inv->schedule?->room_no,
                'duty_role' => $inv->duty_role,
                'status' => $inv->status,
                'subject_name' => $inv->schedule?->subject?->name,
                'class_name' => $inv->schedule?->schoolClass?->name,
            ])
            ->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function livePulse(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user || ! $user->isAdmin() || ! \App\Services\AbacService::allows($user, 'live_pulse')) {
            return response()->json(['success' => false, 'message' => 'Access denied.'], 403);
        }

        $tz = (string) setting('timezone', config('app.timezone', 'Asia/Kolkata'));
        $now = now($tz);
        $today = $now->toDateString();
        $hhmm = $now->format('H:i');

        $rawTimings = (string) setting('period_timings', '09:00-10:00, 10:00-11:00, 11:00-12:00, 12:00-13:00, 13:00-14:00, 14:00-15:00');
        $timingList = array_values(array_filter(array_map('trim', explode(',', $rawTimings))));
        $activePeriod = null;
        $activeTimingLabel = null;

        foreach ($timingList as $idx => $slotStr) {
            if (preg_match('/^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/', $slotStr, $m)) {
                if ($hhmm >= $m[1] && $hhmm <= $m[2]) {
                    $activePeriod = $idx + 1;
                    $activeTimingLabel = $slotStr;
                    break;
                }
            }
        }

        $workingMap = \App\Models\AcademicCalendar::workingDayMap();
        $isWorkingDay = array_key_exists($today, $workingMap) ? true : ($now->dayOfWeek !== 0);
        $dayOrder = $workingMap[$today] ?? ($isWorkingDay && $now->dayOfWeekIso <= 6 ? $now->dayOfWeekIso : null);

        $liveClasses = [];
        $freeRooms = [];

        if ($isWorkingDay && $dayOrder !== null) {
            $allRooms = TimetableSlot::forActiveSemester()
                ->whereNotNull('room_no')
                ->where('room_no', '!=', '')
                ->distinct()
                ->orderBy('room_no')
                ->pluck('room_no')
                ->all();

            $occupied = [];
            if ($activePeriod !== null) {
                $subs = \App\Models\SubstitutionDuty::with('substituteEmployee:id,name')
                    ->where('leave_date', $today)
                    ->where('period_no', $activePeriod)
                    ->where('status', '!=', 'cancelled')
                    ->get()
                    ->keyBy(fn ($s) => "{$s->original_employee_id}|{$s->class_id}|{$s->subject_id}");

                $slots = TimetableSlot::with(['schoolClass:id,name,year', 'subject:id,code,name', 'employee:id,name'])
                    ->where('day_of_week', $dayOrder)
                    ->where('period_no', $activePeriod)
                    ->where(fn ($q) => $q->whereNull('status')->orWhere('status', '!=', 'rejected'))
                    ->forActiveSemester()
                    ->orderBy('room_no')
                    ->get();

                foreach ($slots as $s) {
                    $sub = $subs->get("{$s->employee_id}|{$s->class_id}|{$s->subject_id}");
                    $room = trim((string) ($s->room_no ?: '—'));
                    if ($room !== '—') {
                        $occupied[strtolower($room)] = true;
                    }
                    $liveClasses[] = [
                        'id' => (int) $s->id,
                        'room_no' => $room,
                        'class_name' => trim(($s->schoolClass?->name ?? '—') . ' ' . ($s->schoolClass?->year ?? '')),
                        'subject_name' => $s->subject?->name ?? '—',
                        'subject_code' => $s->subject?->code ?? '',
                        'faculty_name' => $sub ? ($sub->substituteEmployee?->name ?? 'Substitute') : ($s->employee?->name ?? '—'),
                        'is_substituted' => $sub !== null,
                    ];
                }
            }

            foreach ($allRooms as $r) {
                if (! isset($occupied[strtolower(trim((string) $r))])) {
                    $freeRooms[] = $r;
                }
            }
        }

        $notices = \App\Models\Notice::query()
            ->whereNull('target_role')
            ->whereNull('target_department_id')
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>=', $today))
            ->orderByDesc('is_pinned')
            ->orderByDesc('created_at')
            ->limit(8)
            ->get(['id', 'title', 'priority'])
            ->map(fn ($n) => ['id' => (int) $n->id, 'title' => $n->title, 'priority' => (string) $n->priority])
            ->all();

        return response()->json([
            'success' => true,
            'data' => [
                'today' => $today,
                'day_order' => $dayOrder,
                'active_period' => $activePeriod,
                'active_timing_label' => $activeTimingLabel,
                'is_working_day' => $isWorkingDay,
                'live_classes' => $liveClasses,
                'free_rooms' => $freeRooms,
                'notices' => $notices,
            ],
        ]);
    }
}
