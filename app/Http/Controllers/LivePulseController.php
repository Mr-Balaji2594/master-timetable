<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\ExamSchedule;
use App\Models\Notice;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use App\Services\AbacService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Inertia\Inertia;

class LivePulseController extends Controller
{
    public function show()
    {
        if (! (bool) setting('module_live_pulse_enabled', true)) {
            abort(403, 'Live campus display is disabled in Settings.');
        }

        if (Auth::check() && ! AbacService::allows(Auth::user(), 'live_pulse')) {
            abort(403, 'Access denied.');
        }

        $tz = (string) setting('timezone', config('app.timezone', 'Asia/Kolkata'));
        $now = Carbon::now($tz);
        $today = $now->toDateString();
        $hhmm = $now->format('H:i');
        $semester = (string) setting('academic_semester', 'Odd');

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

        // Optional ?period=N override for previewing.
        $selectedPeriod = null;
        if (request('period') !== null && ctype_digit((string) request('period'))) {
            $override = max(1, min(max(12, count($timingList)), (int) request('period')));
            $selectedPeriod = $override;
            $activePeriod = $override;
            $activeTimingLabel = $timingList[$override - 1] ?? "Period {$override}";
        }

        $workingMap = AcademicCalendar::workingDayMap();
        $cal = AcademicCalendar::where('calendar_date', $today)->first();
        $isWorkingDay = array_key_exists($today, $workingMap)
            ? true
            : ($cal ? (bool) $cal->is_working_day : ($now->dayOfWeek !== Carbon::SUNDAY));
        $dayOrder = $workingMap[$today] ?? ($isWorkingDay ? ($now->dayOfWeekIso <= 6 ? $now->dayOfWeekIso : null) : null);

        // Optional ?day=1..6 override for previewing another day order.
        $selectedDay = null;
        if (request('day') !== null && ctype_digit((string) request('day'))) {
            $dayOverride = max(1, min(6, (int) request('day')));
            $selectedDay = $dayOverride;
            $dayOrder = $dayOverride;
            $isWorkingDay = true;
        }

        $liveClasses = [];
        $freeRooms = [];
        $departmentsMap = [];
        $yearsMap = [];
        $blocksMap = [];
        $floorsMap = [];
        $periodCounts = [];
        $substitutionsSummary = [];
        $departmentStats = [];
        $roomSchedules = [];
        $facultyStatus = [];
        $conflicts = ['rooms' => [], 'faculty' => [], 'total' => 0];
        $totalRooms = 0;
        $occupiedRoomsCount = 0;
        $upNext = null;

        if ($isWorkingDay && $dayOrder !== null) {
            $resolveRoom = static function ($slot): array {
                $explicit = trim((string) ($slot->room_no ?? ''));
                $cls = $slot->schoolClass;
                $block = trim((string) ($cls?->block ?? ''));
                $floor = trim((string) ($cls?->floor ?? ''));

                if ($explicit !== '') {
                    return ['room' => $explicit, 'block' => $block, 'floor' => $floor, 'is_fallback' => false];
                }

                $parts = array_filter([
                    $block !== '' ? $block : null,
                    $floor !== '' ? (stripos($floor, 'floor') !== false ? $floor : "Floor {$floor}") : null,
                ]);
                if (! empty($parts)) {
                    return ['room' => implode(' · ', $parts), 'block' => $block, 'floor' => $floor, 'is_fallback' => true];
                }

                $className = trim((string) ($cls?->name ?? ''));

                return [
                    'room' => $className !== '' ? $className : '—',
                    'block' => $block,
                    'floor' => $floor,
                    'is_fallback' => true,
                ];
            };

            // Per-period class counts for P1..Pn badges (single grouped query).
            $periodCounts = TimetableSlot::forActiveSemester($semester)
                ->where('day_of_week', $dayOrder)
                ->where(fn ($q) => $q->whereNull('status')->orWhere('status', '!=', 'rejected'))
                ->selectRaw('period_no, COUNT(*) as total')
                ->groupBy('period_no')
                ->pluck('total', 'period_no')
                ->map(fn ($v) => (int) $v)
                ->all();

            // Collect all known rooms used in the active semester (plus fallback block/class info).
            $allRoomRows = TimetableSlot::with('schoolClass:id,name,block,floor')
                ->forActiveSemester($semester)
                ->where(fn ($q) => $q->whereNull('status')->orWhere('status', '!=', 'rejected'))
                ->select(['room_no', 'class_id'])
                ->distinct()
                ->get();

            $knownRooms = [];
            foreach ($allRoomRows as $row) {
                $info = $resolveRoom($row);
                $label = $info['room'];
                if ($label === '—') {
                    continue;
                }
                if ($info['block'] !== '') {
                    $blocksMap[$info['block']] = true;
                }
                if ($info['floor'] !== '') {
                    $floorsMap[$info['floor']] = true;
                }
                $key = strtolower($label);
                if (! isset($knownRooms[$key])) {
                    $knownRooms[$key] = [
                        'room_no' => $label,
                        'block' => $info['block'],
                        'floor' => $info['floor'],
                    ];
                }
            }
            ksort($knownRooms, SORT_NATURAL | SORT_FLAG_CASE);
            $totalRooms = count($knownRooms);

            $isLabSubject = static function ($subject): bool {
                $text = trim(($subject?->name ?? '') . ' ' . ($subject?->code ?? ''));
                if ($text === '') {
                    return false;
                }

                return (bool) preg_match('/(\blab\b|laboratory|practical|workshop|studio)/i', $text);
            };

            // Build full-day room schedule map & faculty roster for the active dayOrder (single query, no N+1).
            $dayAllSlots = TimetableSlot::with([
                'schoolClass:id,name,year,department_id,block,floor',
                'schoolClass.department:id,name,code',
                'subject:id,code,name,is_common',
                'employee:id,name',
            ])
                ->where('day_of_week', $dayOrder)
                ->where(fn ($q) => $q->whereNull('status')->orWhere('status', '!=', 'rejected'))
                ->forActiveSemester($semester)
                ->orderBy('period_no')
                ->get();

            $facultyRoster = [];
            foreach ($dayAllSlots as $ds) {
                $rInfo = $resolveRoom($ds);
                $roomKey = strtolower($rInfo['room']);
                if ($rInfo['room'] !== '—') {
                    $roomSchedules[$roomKey][] = [
                        'period_no' => (int) $ds->period_no,
                        'class_name' => trim(($ds->schoolClass?->name ?? '—') . ' ' . ($ds->schoolClass?->year ?? '')),
                        'subject_name' => $ds->subject?->name ?? '—',
                        'faculty_name' => $ds->employee?->name ?? '—',
                    ];
                }
                $empName = trim((string) ($ds->employee?->name ?? ''));
                if ($empName !== '' && ! isset($facultyRoster[strtolower($empName)])) {
                    $facultyRoster[strtolower($empName)] = [
                        'name' => $empName,
                        'department' => $ds->schoolClass?->department?->code ?: ($ds->schoolClass?->department?->name ?? ''),
                        'is_free' => true,
                        'room_no' => null,
                        'class_name' => null,
                        'subject_name' => null,
                    ];
                }
            }

            $occupiedRooms = [];
            $roomUsageCounts = [];
            $facultyUsageCounts = [];
            $deptBuckets = [];

            $formatClassItem = static function ($s, $sub) use ($resolveRoom, $isLabSubject, &$departmentsMap, &$yearsMap, &$blocksMap, &$floorsMap): array {
                $roomInfo = $resolveRoom($s);
                $deptName = trim((string) ($s->schoolClass?->department?->name ?? ''));
                $deptCode = trim((string) ($s->schoolClass?->department?->code ?? ''));
                $year = trim((string) ($s->schoolClass?->year ?? ''));

                if ($deptName !== '') {
                    $departmentsMap[$deptName] = $deptCode !== '' ? $deptCode : $deptName;
                }
                if ($year !== '') {
                    $yearsMap[$year] = true;
                }
                if ($roomInfo['block'] !== '') {
                    $blocksMap[$roomInfo['block']] = true;
                }
                if ($roomInfo['floor'] !== '') {
                    $floorsMap[$roomInfo['floor']] = true;
                }

                return [
                    'id' => (int) $s->id,
                    'class_id' => $s->class_id ? (int) $s->class_id : null,
                    'room_no' => $roomInfo['room'],
                    'block' => $roomInfo['block'],
                    'floor' => $roomInfo['floor'],
                    'is_fallback_room' => $roomInfo['is_fallback'],
                    'class_name' => trim(($s->schoolClass?->name ?? '—') . ($year !== '' ? " {$year}" : '')),
                    'year' => $year,
                    'department_name' => $deptName,
                    'department_code' => $deptCode,
                    'subject_name' => $s->subject?->name ?? '—',
                    'subject_code' => $s->subject?->code ?? '',
                    'is_lab' => $isLabSubject($s->subject),
                    'is_common' => (bool) ($s->subject?->is_common ?? false),
                    'faculty_name' => $sub ? ($sub->substituteEmployee?->name ?? 'Substitute') : ($s->employee?->name ?? '—'),
                    'original_faculty_name' => $s->employee?->name ?? '—',
                    'is_substituted' => $sub !== null,
                    'has_room_conflict' => false,
                    'has_faculty_conflict' => false,
                ];
            };

            if ($activePeriod !== null) {
                $subsToday = $selectedDay === null
                    ? SubstitutionDuty::with('substituteEmployee:id,name')
                        ->where('leave_date', $today)
                        ->where('period_no', $activePeriod)
                        ->where('status', '!=', 'cancelled')
                        ->get()
                        ->keyBy(fn ($s) => "{$s->original_employee_id}|{$s->class_id}|{$s->subject_id}")
                    : collect();

                $slots = $dayAllSlots->where('period_no', $activePeriod)->sortBy('room_no')->values();

                foreach ($slots as $s) {
                    $subKey = "{$s->employee_id}|{$s->class_id}|{$s->subject_id}";
                    $sub = $subsToday->get($subKey);
                    $item = $formatClassItem($s, $sub);

                    if ($item['room_no'] !== '—') {
                        $rKey = strtolower($item['room_no']);
                        $occupiedRooms[$rKey] = true;
                        if (! $item['is_fallback_room']) {
                            $roomUsageCounts[$rKey] = ($roomUsageCounts[$rKey] ?? 0) + 1;
                        }
                    }

                    $fKey = strtolower(trim((string) $item['faculty_name']));
                    if ($fKey !== '' && $fKey !== '—') {
                        $facultyUsageCounts[$fKey] = ($facultyUsageCounts[$fKey] ?? 0) + 1;
                        if (! isset($facultyRoster[$fKey])) {
                            $facultyRoster[$fKey] = [
                                'name' => $item['faculty_name'],
                                'department' => $item['department_code'] ?: $item['department_name'],
                                'is_free' => false,
                                'room_no' => $item['room_no'],
                                'class_name' => $item['class_name'],
                                'subject_name' => $item['subject_name'],
                            ];
                        } else {
                            $facultyRoster[$fKey]['is_free'] = false;
                            $facultyRoster[$fKey]['room_no'] = $item['room_no'];
                            $facultyRoster[$fKey]['class_name'] = $item['class_name'];
                            $facultyRoster[$fKey]['subject_name'] = $item['subject_name'];
                        }
                    }

                    $deptKey = $item['department_name'] ?: 'General';
                    if (! isset($deptBuckets[$deptKey])) {
                        $deptBuckets[$deptKey] = [
                            'name' => $deptKey,
                            'code' => $item['department_code'] ?: $deptKey,
                            'total' => 0,
                            'labs' => 0,
                            'substituted' => 0,
                        ];
                    }
                    $deptBuckets[$deptKey]['total']++;
                    if ($item['is_lab']) {
                        $deptBuckets[$deptKey]['labs']++;
                    }
                    if ($item['is_substituted']) {
                        $deptBuckets[$deptKey]['substituted']++;
                    }

                    if ($item['is_substituted']) {
                        $substitutionsSummary[] = [
                            'id' => $item['id'],
                            'room_no' => $item['room_no'],
                            'class_name' => $item['class_name'],
                            'subject_name' => $item['subject_name'],
                            'original_faculty' => $item['original_faculty_name'],
                            'substitute_faculty' => $item['faculty_name'],
                        ];
                    }
                    $liveClasses[] = $item;
                }

                // Mark double-booking conflicts.
                $conflictRooms = array_keys(array_filter($roomUsageCounts, fn ($cnt) => $cnt > 1));
                $conflictFaculty = array_keys(array_filter($facultyUsageCounts, fn ($cnt) => $cnt > 1));
                if (! empty($conflictRooms) || ! empty($conflictFaculty)) {
                    foreach ($liveClasses as &$lc) {
                        $lc['has_room_conflict'] = ! $lc['is_fallback_room'] && in_array(strtolower($lc['room_no']), $conflictRooms, true);
                        $lc['has_faculty_conflict'] = in_array(strtolower(trim($lc['faculty_name'])), $conflictFaculty, true);
                    }
                    unset($lc);
                    $conflicts = [
                        'rooms' => $conflictRooms,
                        'faculty' => $conflictFaculty,
                        'total' => count($conflictRooms) + count($conflictFaculty),
                    ];
                }

                $departmentStats = array_values($deptBuckets);
                usort($departmentStats, fn ($a, $b) => $b['total'] <=> $a['total']);
            }

            $facultyStatus = array_values($facultyRoster);
            usort($facultyStatus, fn ($a, $b) => strcmp($a['name'], $b['name']));

            // Determine next period for both "Up Next" preview and "free next period" room badges.
            $nextPeriod = null;
            if ($activePeriod !== null && $activePeriod < count($timingList)) {
                $nextPeriod = $activePeriod + 1;
            } elseif ($activePeriod === null && count($timingList) > 0) {
                foreach ($timingList as $idx => $slotStr) {
                    if (preg_match('/^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/', $slotStr, $m)) {
                        if ($hhmm < $m[1]) {
                            $nextPeriod = $idx + 1;
                            break;
                        }
                    }
                }
            }

            $nextOccupiedRooms = [];
            if ($nextPeriod !== null) {
                $nextSlots = TimetableSlot::with([
                    'schoolClass:id,name,year,department_id,block,floor',
                    'schoolClass.department:id,name,code',
                    'subject:id,code,name,is_common',
                    'employee:id,name',
                ])
                    ->where('day_of_week', $dayOrder)
                    ->where('period_no', $nextPeriod)
                    ->where(fn ($q) => $q->whereNull('status')->orWhere('status', '!=', 'rejected'))
                    ->forActiveSemester($semester)
                    ->orderBy('room_no')
                    ->get();

                foreach ($nextSlots as $ns) {
                    $rInfo = $resolveRoom($ns);
                    if ($rInfo['room'] !== '—') {
                        $nextOccupiedRooms[strtolower($rInfo['room'])] = true;
                    }
                }

                if ($nextSlots->isNotEmpty()) {
                    $upNext = [
                        'period' => $nextPeriod,
                        'timing_label' => $timingList[$nextPeriod - 1] ?? "Period {$nextPeriod}",
                        'total_count' => $nextSlots->count(),
                        'classes' => $nextSlots->take(12)->map(function ($s) use ($resolveRoom) {
                            $roomInfo = $resolveRoom($s);

                            return [
                                'id' => (int) $s->id,
                                'class_id' => $s->class_id ? (int) $s->class_id : null,
                                'room_no' => $roomInfo['room'],
                                'class_name' => trim(($s->schoolClass?->name ?? '—') . ' ' . ($s->schoolClass?->year ?? '')),
                                'subject_name' => $s->subject?->name ?? '—',
                                'faculty_name' => $s->employee?->name ?? '—',
                            ];
                        })->values()->all(),
                    ];
                }
            }

            $occupiedRoomsCount = count($occupiedRooms);
            foreach ($knownRooms as $key => $info) {
                if (! isset($occupiedRooms[$key])) {
                    $freeRooms[] = [
                        'room_no' => $info['room_no'],
                        'block' => $info['block'],
                        'floor' => $info['floor'],
                        'free_next_period' => $nextPeriod !== null ? ! isset($nextOccupiedRooms[$key]) : null,
                    ];
                }
            }
        }

        ksort($departmentsMap, SORT_NATURAL | SORT_FLAG_CASE);
        $departments = [];
        foreach ($departmentsMap as $name => $code) {
            $departments[] = ['name' => $name, 'code' => $code];
        }
        $years = array_keys($yearsMap);
        sort($years, SORT_NATURAL);
        $blocks = array_keys($blocksMap);
        sort($blocks, SORT_NATURAL | SORT_FLAG_CASE);
        $floors = array_keys($floorsMap);
        sort($floors, SORT_NATURAL | SORT_FLAG_CASE);

        $notices = [];
        if (Schema::hasTable('notices')) {
            $notices = Notice::whereNull('target_role')
                ->whereNull('target_department_id')
                ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>=', $today))
                ->orderByDesc('is_pinned')
                ->orderByDesc('created_at')
                ->limit(10)
                ->get(['id', 'title', 'body', 'category', 'priority', 'is_pinned', 'expires_at'])
                ->map(fn ($n) => [
                    'id' => (int) $n->id,
                    'title' => $n->title,
                    'excerpt' => Str::limit(trim(strip_tags((string) ($n->body ?? ''))), 90),
                    'body' => (string) ($n->body ?? ''),
                    'category' => (string) ($n->category ?? 'General'),
                    'priority' => (string) ($n->priority ?? 'normal'),
                    'is_pinned' => (bool) $n->is_pinned,
                    'expires_at' => $n->expires_at?->toDateString(),
                ])
                ->all();
        }

        $todayExams = [];
        if (Schema::hasTable('exam_schedules')) {
            $todayExams = ExamSchedule::with(['schoolClass:id,name,year', 'subject:id,code,name'])
                ->whereDate('exam_date', $today)
                ->orderBy('start_time')
                ->limit(10)
                ->get()
                ->map(fn ($e) => [
                    'id' => (int) $e->id,
                    'exam_name' => (string) $e->exam_name,
                    'session' => (string) ($e->session ?? ''),
                    'time' => trim(($e->start_time ?? '') . ($e->end_time ? " - {$e->end_time}" : '')),
                    'room_no' => (string) ($e->room_no ?? ''),
                    'class_name' => trim(($e->schoolClass?->name ?? '') . ' ' . ($e->schoolClass?->year ?? '')),
                    'subject_name' => (string) ($e->subject?->name ?? ''),
                ])
                ->all();
        }

        $todayEvents = [
            'remarks' => trim((string) ($cal?->remarks ?? '')),
            'exams' => $todayExams,
        ];

        return Inertia::render('Public/LivePulse', [
            'institution' => (string) setting('institution_name', config('app.name', 'Master Timetable')),
            'today' => $today,
            'currentTime' => $now->format('h:i:s A'),
            'syncedAt' => $now->format('h:i:s A'),
            'isWorkingDay' => $isWorkingDay,
            'dayOrder' => $dayOrder,
            'selectedDay' => $selectedDay,
            'activePeriod' => $activePeriod,
            'selectedPeriod' => $selectedPeriod,
            'activeTimingLabel' => $activeTimingLabel,
            'periods' => $timingList,
            'periodCounts' => $periodCounts,
            'liveClasses' => $liveClasses,
            'substitutionsSummary' => $substitutionsSummary,
            'departmentStats' => $departmentStats,
            'roomSchedules' => $roomSchedules,
            'facultyStatus' => $facultyStatus,
            'conflicts' => $conflicts,
            'todayEvents' => $todayEvents,
            'departments' => $departments,
            'years' => $years,
            'blocks' => $blocks,
            'floors' => $floors,
            'freeRooms' => $freeRooms,
            'totalRooms' => $totalRooms,
            'occupiedRoomsCount' => $occupiedRoomsCount,
            'upNext' => $upNext,
            'notices' => $notices,
            'isKiosk' => request('kiosk') === '1',
            'initialFilters' => [
                'dept' => (string) request('dept', ''),
                'year' => (string) request('year', ''),
                'block' => (string) request('block', ''),
                'floor' => (string) request('floor', ''),
                'type' => (string) request('type', ''),
                'sort' => (string) request('sort', 'room'),
                'sub' => request('sub') === '1',
            ],
        ]);
    }
}
