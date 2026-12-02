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
     * Map a date/time to the timetable period it falls in.
     */
    public function periodFor(Carbon $dateTime): int
    {
        $start = Carbon::parse($dateTime->format('Y-m-d').' '.$this->startTime());
        $minutes = (int) floor(($dateTime->getTimestamp() - $start->getTimestamp()) / 60);

        if ($minutes < 0) {
            return 1;
        }

        $period = intdiv($minutes, $this->durationMinutes()) + 1;

        return max(1, min($this->periodsPerDay(), $period));
    }

    /**
     * Period number for a clock time (H:i).
     */
    public function periodForTime(string $time): int
    {
        return $this->periodFor(Carbon::parse('2000-01-01 '.$time));
    }
}
