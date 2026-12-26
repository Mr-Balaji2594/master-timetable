<?php

namespace App\Http\Controllers;

use App\Models\TimetableSlot;
use Inertia\Inertia;

class RoomHeatmapController extends Controller
{
    public function index()
    {
        $semester = (string) setting('academic_semester', 'Odd');
        $periodsPerDay = max(1, min(12, (int) setting('periods_per_day', 6)));
        $selectedDay = request('day') && ctype_digit((string) request('day'))
            ? max(1, min(6, (int) request('day')))
            : 1;

        $slots = TimetableSlot::with(['schoolClass:id,name,year,block,floor', 'subject:id,code', 'employee:id,name'])
            ->where(fn ($q) => $q->whereNull('status')->orWhere('status', '!=', 'rejected'))
            ->forActiveSemester($semester)
            ->get();

        $hasExplicitRooms = $slots->contains(fn ($s) => trim((string) $s->room_no) !== '');

        $resolveRoom = static function (TimetableSlot $s) use ($hasExplicitRooms): string {
            $roomNo = trim((string) $s->room_no);
            if ($roomNo !== '') {
                return $roomNo;
            }
            if ($hasExplicitRooms) {
                return '';
            }
            $block = trim((string) ($s->schoolClass?->block ?? ''));
            $floor = trim((string) ($s->schoolClass?->floor ?? ''));
            if ($block !== '' || $floor !== '') {
                return trim($block . ($floor !== '' ? " - {$floor}" : ''));
            }

            return trim((string) ($s->schoolClass?->name ?? ''));
        };

        $rooms = $slots
            ->map($resolveRoom)
            ->filter(fn ($r) => $r !== '')
            ->unique()
            ->sort()
            ->values()
            ->all();
        $totalPossible = 6 * $periodsPerDay;

        $grid = [];
        $roomStats = [];
        $periodLoad = array_fill(1, $periodsPerDay, 0);

        foreach ($rooms as $r) {
            $roomStats[$r] = ['used' => 0, 'total' => $totalPossible, 'pct' => 0];
            $grid[$r] = [];
        }

        foreach ($slots as $s) {
            $r = $resolveRoom($s);
            $d = (int) $s->day_of_week;
            $p = (int) $s->period_no;
            if ($r === '' || ! isset($roomStats[$r])) {
                continue;
            }
            $roomStats[$r]['used']++;
            if ($d === $selectedDay && $p >= 1 && $p <= $periodsPerDay) {
                $periodLoad[$p] = ($periodLoad[$p] ?? 0) + 1;
                $grid[$r][$p] = [
                    'class_name' => trim(($s->schoolClass?->name ?? '') . ' ' . ($s->schoolClass?->year ?? '')),
                    'subject_code' => $s->subject?->code ?? '',
                    'faculty_name' => $s->employee?->name ?? '',
                ];
            }
        }

        $roomRows = [];
        foreach ($rooms as $r) {
            $used = $roomStats[$r]['used'];
            $pct = $totalPossible > 0 ? round(($used / $totalPossible) * 100, 1) : 0;
            $roomRows[] = [
                'room_no' => $r,
                'used_slots' => $used,
                'total_slots' => $totalPossible,
                'utilization_pct' => $pct,
                'day_periods' => $grid[$r],
            ];
        }

        $avgUtil = count($roomRows) > 0
            ? round(array_sum(array_column($roomRows, 'utilization_pct')) / count($roomRows), 1)
            : 0;
        $peakPeriod = ! empty($periodLoad) ? array_search(max($periodLoad), $periodLoad, true) : 1;

        return Inertia::render('RoomHeatmap/Index', [
            'semester' => $semester,
            'periodsPerDay' => $periodsPerDay,
            'selectedDay' => $selectedDay,
            'rooms' => $roomRows,
            'periodLoad' => $periodLoad,
            'usingFallback' => ! $hasExplicitRooms && count($roomRows) > 0,
            'stats' => [
                'total_rooms' => count($roomRows),
                'avg_utilization' => $avgUtil,
                'peak_period' => (int) $peakPeriod,
                'underutilized' => count(array_filter($roomRows, fn ($r) => $r['utilization_pct'] < 30)),
            ],
        ]);
    }
}
