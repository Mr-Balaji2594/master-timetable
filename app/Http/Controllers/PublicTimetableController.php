<?php

namespace App\Http\Controllers;

use App\Models\SchoolClass;
use App\Models\TimetableSlot;
use App\Services\AbacService;
use App\Services\ReportCache;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class PublicTimetableController extends Controller
{
    public function directory()
    {
        if (! (bool) setting('module_public_timetable_enabled', true)) {
            abort(403, 'Public timetable boards are disabled in Settings.');
        }

        if (Auth::check() && ! AbacService::allows(Auth::user(), 'public_timetables')) {
            abort(403, 'Access denied.');
        }

        $classes = ReportCache::remember('public_timetable.directory', 300, function () {
            return SchoolClass::with('department:id,name')
                ->where('year', '!=', 'Passed Out')
                ->orderBy('name')
                ->orderBy('year')
                ->get(['id', 'name', 'year', 'department_id'])
                ->map(fn ($c) => [
                    'id' => (int) $c->id,
                    'name' => $c->name,
                    'year' => $c->year,
                    'department' => $c->department?->name ?? '—',
                    'url' => url("/public/timetable/{$c->id}"),
                ])
                ->values()
                ->all();
        });

        return Inertia::render('Public/TimetableDirectory', [
            'classes' => $classes,
            'institution' => (string) setting('institution_name', config('app.name', 'Master Timetable')),
            'semester' => (string) setting('academic_semester', 'Odd'),
            'academicYear' => (string) setting('academic_year', ''),
        ]);
    }

    public function show(SchoolClass $schoolClass)
    {
        if (! (bool) setting('module_public_timetable_enabled', true)) {
            abort(403, 'Public timetable boards are disabled in Settings.');
        }

        if (Auth::check() && ! AbacService::allows(Auth::user(), 'public_timetables')) {
            abort(403, 'Access denied.');
        }

        if ($schoolClass->year === 'Passed Out') {
            abort(404, 'Timetable not available.');
        }

        $schoolClass->load('department:id,name');
        $semester = (string) setting('academic_semester', 'Odd');
        $periodsPerDay = max(1, min(12, (int) setting('periods_per_day', 6)));
        $timingsRaw = (string) setting('period_timings', '09:00-10:00, 10:00-11:00, 11:00-12:00, 12:00-13:00, 13:00-14:00, 14:00-15:00');
        $timings = array_values(array_map('trim', explode(',', $timingsRaw)));

        // Expose ONLY non-sensitive schedule data (no emails, phones, IDs, or salaries).
        $slots = ReportCache::remember("public_timetable.class.{$schoolClass->id}.{$semester}", 300, function () use ($schoolClass, $semester) {
            return TimetableSlot::with(['subject:id,name,code', 'employee:id,name'])
                ->where('class_id', $schoolClass->id)
                ->where('status', 'approved')
                ->forActiveSemester($semester)
                ->orderBy('day_of_week')
                ->orderBy('period_no')
                ->get()
                ->map(fn ($s) => [
                    'id' => (int) $s->id,
                    'day_of_week' => (int) $s->day_of_week,
                    'period_no' => (int) $s->period_no,
                    'room_no' => $s->room_no,
                    'subject_name' => $s->subject?->name ?? '—',
                    'subject_code' => $s->subject?->code ?? '',
                    'faculty_name' => $s->employee?->name ?? '—',
                ])
                ->values()
                ->all();
        });

        return Inertia::render('Public/ClassTimetable', [
            'schoolClass' => [
                'id' => (int) $schoolClass->id,
                'name' => $schoolClass->name,
                'year' => $schoolClass->year,
                'department' => $schoolClass->department?->name ?? '—',
                'url' => url("/public/timetable/{$schoolClass->id}"),
            ],
            'slots' => $slots,
            'periodsPerDay' => $periodsPerDay,
            'timings' => $timings,
            'institution' => (string) setting('institution_name', config('app.name', 'Master Timetable')),
            'semester' => $semester,
            'academicYear' => (string) setting('academic_year', ''),
        ]);
    }
}
