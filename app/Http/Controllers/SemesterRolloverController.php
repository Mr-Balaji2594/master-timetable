<?php

namespace App\Http\Controllers;

use App\Models\EmployeeSubject;
use App\Models\TimetableSlot;
use App\Services\DashboardCacheService;
use App\Services\ReferenceCache;
use App\Services\TimetableCacheService;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class SemesterRolloverController extends Controller
{
    private function authorizeAdmin(): void
    {
        $user = Auth::user();
        if (! $user || ! $user->isAdmin()) {
            abort(403, 'Only administrators can perform semester rollover.');
        }
    }

    private function summarizeSemester(string $semester): array
    {
        return [
            'semester' => $semester,
            'staff_subjects' => EmployeeSubject::query()->forActiveSemester($semester)->count(),
            'timetable_slots' => TimetableSlot::query()->forActiveSemester($semester)->count(),
        ];
    }

    public function index()
    {
        $this->authorizeAdmin();

        return Inertia::render('SemesterRollover/Index', [
            'activeSemester' => (string) setting('academic_semester', 'Odd'),
            'summary' => [
                'Odd' => $this->summarizeSemester('Odd'),
                'Even' => $this->summarizeSemester('Even'),
            ],
        ]);
    }

    public function preview()
    {
        $this->authorizeAdmin();

        $data = request()->validate([
            'source_semester' => 'required|string|in:Odd,Even',
            'target_semester' => 'required|string|in:Odd,Even|different:source_semester',
            'copy_staff_subjects' => 'nullable|boolean',
            'copy_timetable' => 'nullable|boolean',
        ]);

        $source = $data['source_semester'];
        $target = $data['target_semester'];
        $copySubjects = ! empty($data['copy_staff_subjects']);
        $copyTimetable = ! empty($data['copy_timetable']);

        $result = [
            'source_semester' => $source,
            'target_semester' => $target,
            'staff_subjects' => ['source' => 0, 'to_copy' => 0, 'skipped' => 0],
            'timetable_slots' => ['source' => 0, 'to_copy' => 0, 'skipped' => 0],
        ];

        if ($copySubjects) {
            $srcRows = EmployeeSubject::query()->forActiveSemester($source)->toBase()->get(['employee_id', 'subject_id']);
            $existing = EmployeeSubject::query()->forActiveSemester($target)->toBase()->get(['employee_id', 'subject_id'])
                ->mapWithKeys(fn ($r) => ["{$r->employee_id}|{$r->subject_id}" => true])->all();

            $toCopy = 0;
            $skipped = 0;
            foreach ($srcRows as $r) {
                if (isset($existing["{$r->employee_id}|{$r->subject_id}"])) {
                    $skipped++;
                } else {
                    $toCopy++;
                }
            }
            $result['staff_subjects'] = [
                'source' => $srcRows->count(),
                'to_copy' => $toCopy,
                'skipped' => $skipped,
            ];
        }

        if ($copyTimetable) {
            $srcSlots = TimetableSlot::query()->forActiveSemester($source)->toBase()
                ->get(['class_id', 'subject_id', 'employee_id', 'day_of_week', 'period_no']);
            $existingSlots = TimetableSlot::query()->forActiveSemester($target)->toBase()
                ->get(['class_id', 'subject_id', 'day_of_week', 'period_no'])
                ->mapWithKeys(fn ($r) => ["{$r->class_id}|{$r->subject_id}|{$r->day_of_week}|{$r->period_no}" => true])->all();

            $toCopy = 0;
            $skipped = 0;
            foreach ($srcSlots as $r) {
                $k = "{$r->class_id}|{$r->subject_id}|{$r->day_of_week}|{$r->period_no}";
                if (isset($existingSlots[$k])) {
                    $skipped++;
                } else {
                    $toCopy++;
                }
            }
            $result['timetable_slots'] = [
                'source' => $srcSlots->count(),
                'to_copy' => $toCopy,
                'skipped' => $skipped,
            ];
        }

        return response()->json($result);
    }

    public function execute()
    {
        $this->authorizeAdmin();

        $data = request()->validate([
            'source_semester' => 'required|string|in:Odd,Even',
            'target_semester' => 'required|string|in:Odd,Even|different:source_semester',
            'copy_staff_subjects' => 'nullable|boolean',
            'copy_timetable' => 'nullable|boolean',
            'slot_status' => 'nullable|string|in:pending_hod,pending_principal,approved',
        ]);

        $source = $data['source_semester'];
        $target = $data['target_semester'];
        $copySubjects = ! empty($data['copy_staff_subjects']);
        $copyTimetable = ! empty($data['copy_timetable']);
        $slotStatus = $data['slot_status'] ?? 'pending_hod';

        if (! $copySubjects && ! $copyTimetable) {
            return redirect()->back()->with('error', 'Select at least one item to copy.');
        }

        $copiedSubjects = 0;
        $copiedSlots = 0;

        DB::transaction(function () use ($source, $target, $copySubjects, $copyTimetable, $slotStatus, &$copiedSubjects, &$copiedSlots) {
            if ($copySubjects) {
                $srcRows = EmployeeSubject::query()->forActiveSemester($source)->toBase()->get(['employee_id', 'subject_id']);
                $existing = EmployeeSubject::query()->forActiveSemester($target)->toBase()->get(['employee_id', 'subject_id'])
                    ->mapWithKeys(fn ($r) => ["{$r->employee_id}|{$r->subject_id}" => true])->all();

                $now = now();
                $inserts = [];
                foreach ($srcRows as $r) {
                    $key = "{$r->employee_id}|{$r->subject_id}";
                    if (isset($existing[$key])) {
                        continue;
                    }
                    $existing[$key] = true;
                    $inserts[] = [
                        'employee_id' => $r->employee_id,
                        'subject_id' => $r->subject_id,
                        'semester' => $target,
                        'created_at' => $now,
                    ];
                }
                if ($inserts !== []) {
                    foreach (array_chunk($inserts, 200) as $chunk) {
                        EmployeeSubject::insert($chunk);
                    }
                    $copiedSubjects = count($inserts);
                }
            }

            if ($copyTimetable) {
                $srcSlots = TimetableSlot::query()->forActiveSemester($source)->orderBy('id')->toBase()->get([
                    'id', 'class_id', 'subject_id', 'employee_id', 'day_of_week', 'period_no',
                    'room_no', 'combined_group_id', 'is_split',
                ]);
                $existingSlots = TimetableSlot::query()->forActiveSemester($target)->toBase()
                    ->get(['class_id', 'subject_id', 'day_of_week', 'period_no'])
                    ->mapWithKeys(fn ($r) => ["{$r->class_id}|{$r->subject_id}|{$r->day_of_week}|{$r->period_no}" => true])->all();

                $groupMap = [];
                // Insert primary slots first so combined_group_id maps cleanly.
                foreach ($srcSlots->whereNull('combined_group_id') as $s) {
                    $key = "{$s->class_id}|{$s->subject_id}|{$s->day_of_week}|{$s->period_no}";
                    if (isset($existingSlots[$key])) {
                        continue;
                    }
                    $existingSlots[$key] = true;
                    $created = TimetableSlot::create([
                        'class_id' => $s->class_id,
                        'subject_id' => $s->subject_id,
                        'employee_id' => $s->employee_id,
                        'day_of_week' => $s->day_of_week,
                        'period_no' => $s->period_no,
                        'semester' => $target,
                        'room_no' => $s->room_no,
                        'combined_group_id' => null,
                        'is_split' => (bool) $s->is_split,
                        'status' => $slotStatus,
                    ]);
                    $groupMap[$s->id] = $created->id;
                    $copiedSlots++;
                }

                foreach ($srcSlots->whereNotNull('combined_group_id') as $s) {
                    $key = "{$s->class_id}|{$s->subject_id}|{$s->day_of_week}|{$s->period_no}";
                    if (isset($existingSlots[$key])) {
                        continue;
                    }
                    $existingSlots[$key] = true;
                    TimetableSlot::create([
                        'class_id' => $s->class_id,
                        'subject_id' => $s->subject_id,
                        'employee_id' => $s->employee_id,
                        'day_of_week' => $s->day_of_week,
                        'period_no' => $s->period_no,
                        'semester' => $target,
                        'room_no' => $s->room_no,
                        'combined_group_id' => $groupMap[$s->combined_group_id] ?? null,
                        'is_split' => (bool) $s->is_split,
                        'status' => $slotStatus,
                    ]);
                    $copiedSlots++;
                }
            }
        });

        ReferenceCache::flushAll();
        TimetableCacheService::invalidate();
        DashboardCacheService::invalidate();
        audit_log('semester_rollover', "Cloned {$source} -> {$target}: {$copiedSubjects} staff subject(s), {$copiedSlots} timetable slot(s)");

        return redirect()->back()->with('success', "Rollover complete ({$source} → {$target}): copied {$copiedSubjects} staff subject(s) and {$copiedSlots} timetable slot(s). Existing records were preserved.");
    }
}
