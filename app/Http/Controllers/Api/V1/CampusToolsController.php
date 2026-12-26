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
}
