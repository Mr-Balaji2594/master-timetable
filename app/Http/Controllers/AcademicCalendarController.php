<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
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

        $academicYear = request('academic_year', $defaultYear['academic_year'] ?? setting('academic_year', '2026-27'));
        $session = request('session', $defaultYear['session'] ?? 'June-November');

        if ($academicYear && $session) {
            try {
                $cacheKey = 'academic_calendar_v1:' . hash('sha256', $academicYear . '|' . $session);
                $calendar = Cache::remember($cacheKey, 1800, function () use ($academicYear, $session) {
                    return AcademicCalendar::query()
                        ->toBase()
                        ->select(['calendar_date', 'is_working_day', 'day_order', 'remarks', 'academic_year', 'session'])
                        ->where('academic_year', $academicYear)
                        ->where('session', $session)
                        ->orderBy('calendar_date')
                        ->get()
                        ->map(fn ($d) => [
                            'calendar_date' => substr((string) $d->calendar_date, 0, 10),
                            'is_working_day' => (bool) $d->is_working_day,
                            'day_order' => $d->day_order,
                            'remarks' => $d->remarks,
                            'academic_year' => $d->academic_year,
                            'session' => $d->session,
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
            'canEdit' => Auth::user()?->isAdmin() ?? false,
        ]);
    }

    public function upsert()
    {
        if (! Auth::user()?->isAdmin()) {
            abort(403, 'Only administrators can edit the academic calendar.');
        }

        $data = request()->validate([
            'calendar_date' => ['required', 'date'],
            'academic_year' => ['required', 'string', 'max:9'],
            'session' => ['required', 'in:June-November,December-April'],
            'is_working_day' => ['required', 'boolean'],
            'day_order' => ['nullable', 'string', 'max:5'],
            'remarks' => ['nullable', 'string', 'max:255'],
        ]);

        $dateStr = Carbon::parse($data['calendar_date'])->toDateString();
        $isWorking = (bool) $data['is_working_day'];
        $dayOrder = $isWorking && filled($data['day_order']) ? strtoupper(trim($data['day_order'])) : null;

        AcademicCalendar::updateOrCreate(
            ['calendar_date' => $dateStr],
            [
                'academic_year' => trim($data['academic_year']),
                'session' => $data['session'],
                'is_working_day' => $isWorking,
                'day_order' => $dayOrder,
                'remarks' => filled($data['remarks']) ? trim($data['remarks']) : null,
            ]
        );

        AcademicCalendar::clearCaches($data['academic_year'], $data['session']);
        audit_log('academic_calendar_save', "Updated academic calendar entry for {$dateStr}");

        return redirect()->back()->with('success', "Calendar entry saved for {$dateStr}.");
    }

    public function bulkUpdate()
    {
        if (! Auth::user()?->isAdmin()) {
            abort(403, 'Only administrators can update the academic calendar.');
        }

        $data = request()->validate([
            'from_date' => ['required', 'date'],
            'to_date' => ['required', 'date', 'after_or_equal:from_date'],
            'academic_year' => ['required', 'string', 'max:9'],
            'session' => ['required', 'in:June-November,December-April'],
            'is_working_day' => ['required', 'boolean'],
            'weekdays' => ['nullable', 'array'],
            'weekdays.*' => ['integer', 'between:0,6'], // 0 = Sun ... 6 = Sat
            'auto_day_order' => ['nullable', 'boolean'],
            'start_day_order' => ['nullable', 'integer', 'between:1,6'],
            'remarks' => ['nullable', 'string', 'max:255'],
        ]);

        $from = Carbon::parse($data['from_date'])->startOfDay();
        $to = Carbon::parse($data['to_date'])->startOfDay();
        if ($from->diffInDays($to) > 366) {
            return redirect()->back()->with('error', 'Bulk update range cannot exceed 366 days.');
        }

        $weekdays = ! empty($data['weekdays']) ? array_map('intval', $data['weekdays']) : null;
        $isWorking = (bool) $data['is_working_day'];
        $autoOrder = $isWorking && ! empty($data['auto_day_order']);
        $roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];
        $orderIdx = max(0, min(5, ((int) ($data['start_day_order'] ?? 1)) - 1));
        $remarks = filled($data['remarks']) ? trim($data['remarks']) : null;
        $year = trim($data['academic_year']);
        $session = $data['session'];

        $updated = 0;
        $now = now();
        $rows = [];

        for ($d = $from->copy(); $d->lte($to); $d->addDay()) {
            if ($weekdays !== null && ! in_array($d->dayOfWeek, $weekdays, true)) {
                continue;
            }
            $dayOrder = null;
            if ($isWorking && $autoOrder) {
                $dayOrder = $roman[$orderIdx];
                $orderIdx = ($orderIdx + 1) % 6;
            }
            $rows[] = [
                'calendar_date' => $d->toDateString(),
                'academic_year' => $year,
                'session' => $session,
                'is_working_day' => $isWorking,
                'day_order' => $dayOrder,
                'remarks' => $remarks,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            $updated++;
        }

        if ($rows === []) {
            return redirect()->back()->with('error', 'No dates matched the selected range and weekdays.');
        }

        DB::connection('attendance')->transaction(function () use ($rows) {
            foreach (array_chunk($rows, 150) as $chunk) {
                AcademicCalendar::upsert(
                    $chunk,
                    ['calendar_date'],
                    ['academic_year', 'session', 'is_working_day', 'day_order', 'remarks', 'updated_at']
                );
            }
        });

        AcademicCalendar::clearCaches($year, $session);
        audit_log('academic_calendar_bulk', "Bulk updated {$updated} calendar day(s) ({$from->toDateString()} to {$to->toDateString()})");

        return redirect()->back()->with('success', "Updated {$updated} calendar day(s) successfully.");
    }

    public function destroy(string $date)
    {
        if (! Auth::user()?->isAdmin()) {
            abort(403, 'Only administrators can delete calendar entries.');
        }

        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            abort(404);
        }

        $entry = AcademicCalendar::where('calendar_date', $date)->first();
        if (! $entry) {
            return redirect()->back()->with('error', 'Calendar entry not found.');
        }

        $year = $entry->academic_year;
        $session = $entry->session;
        $entry->delete();

        AcademicCalendar::clearCaches($year, $session);
        audit_log('academic_calendar_delete', "Deleted academic calendar entry for {$date}");

        return redirect()->back()->with('success', "Removed calendar entry for {$date}.");
    }
}
