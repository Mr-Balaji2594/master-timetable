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

        $hasAnyExplicitRoom = $slots->contains(fn ($s) => trim((string) $s->room_no) !== '');
        $usedFallbackCount = 0;

        $resolveRoom = static function (TimetableSlot $s): array {
            $roomNo = trim((string) $s->room_no);
            if ($roomNo !== '') {
                return [$roomNo, false];
            }
            $block = trim((string) ($s->schoolClass?->block ?? ''));
            $floor = trim((string) ($s->schoolClass?->floor ?? ''));
            if ($block !== '' || $floor !== '') {
                return [trim($block . ($floor !== '' ? " - {$floor}" : '')), true];
            }

            return [trim((string) ($s->schoolClass?->name ?? '')), true];
        };

        $resolved = [];
        $roomSet = [];
        foreach ($slots as $s) {
            [$r, $isFallback] = $resolveRoom($s);
            if ($r === '') {
                continue;
            }
            if ($isFallback) {
                $usedFallbackCount++;
            }
            $roomSet[$r] = true;
            $resolved[] = ['slot' => $s, 'room' => $r];
        }

        $rooms = array_keys($roomSet);
        natcasesort($rooms);
        $rooms = array_values($rooms);

        $totalPossible = 6 * $periodsPerDay;

        $grid = [];
        $roomOccupied = []; // unique "day-period" keys per room so combined/clashing slots never inflate %
        $periodLoad = array_fill(1, $periodsPerDay, 0);

        foreach ($rooms as $r) {
            $roomOccupied[$r] = [];
            $grid[$r] = [];
        }

        foreach ($resolved as ['slot' => $s, 'room' => $r]) {
            $d = (int) $s->day_of_week;
            $p = (int) $s->period_no;
            if ($d < 1 || $d > 6 || $p < 1 || $p > $periodsPerDay) {
                continue;
            }

            $cellKey = "{$d}-{$p}";
            $roomOccupied[$r][$cellKey] = true;

            if ($d === $selectedDay) {
                $entry = [
                    'class_name' => trim(($s->schoolClass?->name ?? '') . ' ' . ($s->schoolClass?->year ?? '')),
                    'subject_code' => $s->subject?->code ?? '',
                    'faculty_name' => $s->employee?->name ?? '',
                ];
                if (! isset($grid[$r][$p])) {
                    $periodLoad[$p] = ($periodLoad[$p] ?? 0) + 1;
                    $grid[$r][$p] = [
                        'class_name' => $entry['class_name'],
                        'subject_code' => $entry['subject_code'],
                        'faculty_name' => $entry['faculty_name'],
                        'count' => 1,
                        'entries' => [$entry],
                    ];
                } else {
                    $grid[$r][$p]['count']++;
                    $grid[$r][$p]['entries'][] = $entry;
                }
            }
        }

        $roomRows = [];
        foreach ($rooms as $r) {
            $used = count($roomOccupied[$r]);
            $pct = $totalPossible > 0 ? min(100, round(($used / $totalPossible) * 100, 1)) : 0;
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
        $maxLoad = ! empty($periodLoad) ? max($periodLoad) : 0;
        $peakPeriod = $maxLoad > 0 ? (int) array_search($maxLoad, $periodLoad, true) : null;

        return Inertia::render('RoomHeatmap/Index', [
            'semester' => $semester,
            'periodsPerDay' => $periodsPerDay,
            'selectedDay' => $selectedDay,
            'rooms' => $roomRows,
            'periodLoad' => $periodLoad,
            'usingFallback' => $usedFallbackCount > 0,
            'partialFallback' => $hasAnyExplicitRoom && $usedFallbackCount > 0,
            'stats' => [
                'total_rooms' => count($roomRows),
                'avg_utilization' => $avgUtil,
                'peak_period' => $peakPeriod,
                'underutilized' => count(array_filter($roomRows, fn ($r) => $r['utilization_pct'] < 30)),
            ],
        ]);
    }
}
