<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class AcademicCalendar extends Model
{
    protected $connection = 'attendance';

    protected $table = 'academic_calendar';

    protected $fillable = [
        'calendar_date', 'session', 'academic_year',
        'is_working_day', 'day_order', 'remarks',
    ];

    protected function casts(): array
    {
        return [
            'calendar_date' => 'date',
            'is_working_day' => 'boolean',
        ];
    }

    /**
     * Cached YYYY-MM-DD => day order (1..6) map for auto-filling Day Order.
     *
     * @return array<string, int>
     */
    public static function workingDayMap(): array
    {
        try {
            return Cache::remember('lesson_plan_academic_days', 3600, function () {
                $romanDays = ['I' => 1, 'II' => 2, 'III' => 3, 'IV' => 4, 'V' => 5, 'VI' => 6];

                return static::query()
                    ->where('is_working_day', true)
                    ->whereBetween('calendar_date', [
                        now()->subYear()->toDateString(),
                        now()->addMonths(6)->toDateString(),
                    ])
                    ->get(['calendar_date', 'day_order'])
                    ->mapWithKeys(function ($d) use ($romanDays) {
                        $order = strtoupper(trim((string) $d->day_order));
                        $order = preg_replace('/^DAY\s+/', '', $order);
                        $day = $romanDays[$order] ?? (is_numeric($order) && (int) $order >= 1 && (int) $order <= 6 ? (int) $order : null);

                        if ($day === null) {
                            $isoDay = $d->calendar_date->dayOfWeekIso;
                            $day = $isoDay >= 1 && $isoDay <= 6 ? $isoDay : null;
                        }

                        return $day === null ? [] : [$d->calendar_date->format('Y-m-d') => $day];
                    })
                    ->all();
            });
        } catch (\Throwable) {
            return [];
        }
    }

    public static function clearCaches(?string $academicYear = null, ?string $session = null): void
    {
        Cache::forget('academic_calendar_years_v1');
        Cache::forget('lesson_plan_academic_days');
        \App\Services\ReportCache::bump();

        if ($academicYear && $session) {
            Cache::forget('academic_calendar_v1:' . hash('sha256', $academicYear . '|' . $session));
        }

        try {
            $pairs = static::query()
                ->toBase()
                ->select('academic_year', 'session')
                ->distinct()
                ->get();
            foreach ($pairs as $p) {
                Cache::forget('academic_calendar_v1:' . hash('sha256', $p->academic_year . '|' . $p->session));
            }
        } catch (\Throwable) {
            // Ignore cache clear failures.
        }
    }
}