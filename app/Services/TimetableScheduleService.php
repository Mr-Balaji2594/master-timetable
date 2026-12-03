<?php

namespace App\Services;

use Carbon\Carbon;

/**
 * Translates the configurable period structure into timetable period numbers.
 */
class TimetableScheduleService
{
    public function __construct(private ?SettingsService $settings = null)
    {
        $this->settings ??= app(SettingsService::class);
    }

    public function periodsPerDay(): int
    {
        return max(1, min(12, (int) $this->settings->get('periods_per_day', 6)));
    }

    public function startTime(): string
    {
        $value = (string) $this->settings->get('period_start_time', '08:00');

        return preg_match('/^\d{2}:\d{2}$/', $value) ? $value : '08:00';
    }

    public function durationMinutes(): int
    {
        return max(15, min(180, (int) $this->settings->get('period_duration_minutes', 60)));
    }

    /**
     * Parsed per-period timings keyed by 1-based period number.
     *
     * @return array<int, array{period: int, start: string, end: string}>
     */
    public function periodTimings(): array
    {
        $count = $this->periodsPerDay();
        $raw = (string) $this->settings->get('period_timings', '');
        $parsed = [];

        foreach (array_filter(array_map('trim', explode(',', $raw))) as $slot) {
            if (preg_match('/^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/', $slot, $m)) {
                $parsed[] = ['start' => $m[1], 'end' => $m[2]];
            }
        }

        $timings = [];
        $duration = $this->durationMinutes();
        $cursor = Carbon::parse('2000-01-01 '.$this->startTime());

        for ($p = 1; $p <= $count; $p++) {
            if (isset($parsed[$p - 1])) {
                $start = $parsed[$p - 1]['start'];
                $end = $parsed[$p - 1]['end'];
                $cursor = Carbon::parse('2000-01-01 '.$end);
            } else {
                $start = $cursor->format('H:i');
                $cursor = $cursor->copy()->addMinutes($duration);
                $end = $cursor->format('H:i');
            }

            $timings[$p] = [
                'period' => $p,
                'start' => $start,
                'end' => $end,
            ];
        }

        return $timings;
    }

    /**
     * Map a date/time to the timetable period it falls in.
     */
    public function periodFor(Carbon $dateTime): int
    {
        $clock = $dateTime->format('H:i');
        $timings = $this->periodTimings();

        foreach ($timings as $periodNo => $slot) {
            if ($clock < $slot['start']) {
                return $periodNo;
            }
            if ($clock >= $slot['start'] && $clock < $slot['end']) {
                return $periodNo;
            }
        }

        return $this->periodsPerDay();
    }

    /**
     * Period number for a clock time (H:i).
     */
    public function periodForTime(string $time): int
    {
        return $this->periodFor(Carbon::parse('2000-01-01 '.$time));
    }
}
