<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;

class AcademicCalendarController extends Controller
{
    public function index()
    {
        try {
            $years = Cache::remember('academic_calendar_years_v1', 3600, function () {
                return AcademicCalendar::query()
                    ->toBase()
                    ->select('academic_year', 'session')
                    ->distinct()
                    ->orderBy('academic_year')
                    ->orderBy('session')
                    ->get()
                    ->map(fn ($y) => [
                        'academic_year' => $y->academic_year,
                        'session' => $y->session,
                    ])
                    ->all();
            });
        } catch (\Throwable) {
            $years = [];
        }

        $yearsCollection = collect($years);
        $defaultYear = $yearsCollection->firstWhere('academic_year', setting('academic_year'))
            ?? $yearsCollection->last();

        $academicYear = request('academic_year', $defaultYear['academic_year'] ?? null);
        $session = request('session', $defaultYear['session'] ?? null);

        if ($academicYear && $session) {
            try {
                $cacheKey = 'academic_calendar_v1:' . md5($academicYear . '|' . $session);
                $calendar = Cache::remember($cacheKey, 1800, function () use ($academicYear, $session) {
                    return AcademicCalendar::query()
                        ->toBase()
                        ->select(['calendar_date', 'is_working_day', 'day_order', 'remarks'])
                        ->where('academic_year', $academicYear)
                        ->where('session', $session)
                        ->orderBy('calendar_date')
                        ->get()
                        ->map(fn ($d) => [
                            'calendar_date' => substr((string) $d->calendar_date, 0, 10),
                            'is_working_day' => (bool) $d->is_working_day,
                            'day_order' => $d->day_order,
                            'remarks' => $d->remarks,
                        ])
                        ->all();
                });
            } catch (\Throwable) {
                $calendar = [];
            }
        } else {
            $calendar = [];
        }

        return Inertia::render('AcademicCalendar/Index', [
            'years' => $years,
            'academicYear' => $academicYear,
            'session' => $session,
            'calendar' => $calendar,
        ]);
    }
}