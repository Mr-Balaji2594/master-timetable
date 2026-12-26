<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\LessonPlan;
use App\Models\Subject;
use App\Models\TimetableSlot;
use App\Services\ReferenceCache;
use App\Services\ReportCache;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class SyllabusProgressController extends Controller
{
    public function index()
    {
        $user = Auth::user();
        $hodDeptIds = $user->isHOD() ? $user->managedDepartmentIds() : [];
        $deptEmployeeIds = $user->isHOD()
            ? Employee::whereIn('department_id', $hodDeptIds)->pluck('id')->all()
            : null;

        $activeSemester = (string) setting('academic_semester', 'Odd');
        $targetWeeks = max(1, (int) request('weeks', 15));

        $scopeKey = $user->isStaff()
            ? 'emp_' . $user->id
            : ($user->isHOD() ? 'hod_' . implode('_', $hodDeptIds) : 'all');

        $progress = ReportCache::remember("syllabus_progress.{$activeSemester}.w{$targetWeeks}.{$scopeKey}", 300, function () use ($user, $deptEmployeeIds, $activeSemester, $targetWeeks) {
            $subjectsById = Subject::query()
            ->with('department:id,name')
            ->get(['id', 'name', 'code', 'department_id', 'lecture_hours_per_week', 'year', 'sem', 'sem_mode'])
            ->keyBy('id');

        $classesById = collect(ReferenceCache::classes())->keyBy('id');
        $employeesById = collect(ReferenceCache::activeEmployees())->keyBy('id');

        // Scheduled timetable slots tell us every (employee, class, subject) pair and weekly periods.
        $slotGroups = TimetableSlot::query()
            ->forActiveSemester($activeSemester)
            ->when($user->isStaff(), fn ($q) => $q->where('employee_id', $user->id))
            ->when($deptEmployeeIds !== null, fn ($q) => $q->whereIn('employee_id', $deptEmployeeIds))
            ->toBase()
            ->get(['employee_id', 'class_id', 'subject_id', 'day_of_week', 'period_no'])
            ->groupBy(fn ($s) => "{$s->employee_id}|{$s->class_id}|{$s->subject_id}");

        // Lesson plans give planned/pending/approved hours and distinct units covered.
        $planRows = LessonPlan::query()
            ->forActiveSemester($activeSemester)
            ->when($user->isStaff(), fn ($q) => $q->where('employee_id', $user->id))
            ->when($deptEmployeeIds !== null, fn ($q) => $q->whereIn('employee_id', $deptEmployeeIds))
            ->toBase()
            ->get(['employee_id', 'class_id', 'subject_id', 'period', 'period_to', 'unit', 'topic', 'status', 'plan_date']);

        $planGroups = $planRows->groupBy(fn ($p) => "{$p->employee_id}|{$p->class_id}|{$p->subject_id}");

        $allKeys = $slotGroups->keys()->merge($planGroups->keys())->unique()->values();

        return $allKeys->map(function (string $key) use ($slotGroups, $planGroups, $subjectsById, $classesById, $employeesById, $targetWeeks) {
            [$empId, $classId, $subjectId] = array_map('intval', explode('|', $key));
            $subject = $subjectsById->get($subjectId);
            $cls = $classesById->get($classId);
            $emp = $employeesById->get($empId);

            $slots = $slotGroups->get($key, collect());
            $plans = $planGroups->get($key, collect());

            $weeklyHours = $slots->count();
            if ($weeklyHours === 0 && $subject && $subject->lecture_hours_per_week > 0) {
                $weeklyHours = (int) $subject->lecture_hours_per_week;
            }
            $plannedHours = $weeklyHours > 0 ? $weeklyHours * $targetWeeks : 0;

            $completedHours = 0;
            $pendingHours = 0;
            $unitDetails = [];
            $lastDate = null;

            foreach ($plans as $p) {
                $span = 1;
                if ($p->period !== null && $p->period_to !== null && (int) $p->period_to > (int) $p->period) {
                    $span = ((int) $p->period_to - (int) $p->period) + 1;
                }

                $status = $p->status ?: 'pending_hod';
                if ($status === 'approved') {
                    $completedHours += $span;
                } elseif (in_array($status, ['pending_hod', 'pending_principal'], true)) {
                    $pendingHours += $span;
                }

                $unitLabel = trim((string) ($p->unit ?? ''));
                if ($unitLabel === '') {
                    $unitLabel = 'General';
                }
                if (! isset($unitDetails[$unitLabel])) {
                    $unitDetails[$unitLabel] = [
                        'unit' => $unitLabel,
                        'approved_hours' => 0,
                        'pending_hours' => 0,
                        'topics' => 0,
                    ];
                }
                $unitDetails[$unitLabel]['topics']++;
                if ($status === 'approved') {
                    $unitDetails[$unitLabel]['approved_hours'] += $span;
                } elseif (in_array($status, ['pending_hod', 'pending_principal'], true)) {
                    $unitDetails[$unitLabel]['pending_hours'] += $span;
                }

                if ($p->plan_date && ($lastDate === null || $p->plan_date > $lastDate)) {
                    $lastDate = substr((string) $p->plan_date, 0, 10);
                }
            }

            ksort($unitDetails, SORT_NATURAL | SORT_FLAG_CASE);
            $percent = $plannedHours > 0 ? min(100, (int) round(($completedHours / $plannedHours) * 100)) : 0;

            $health = $percent >= 75 ? 'on_track' : ($percent >= 40 ? 'in_progress' : 'behind');

            return [
                'key' => $key,
                'employee_id' => $empId,
                'employee_name' => $emp['name'] ?? "Staff #{$empId}",
                'department_id' => $cls['department_id'] ?? ($subject?->department_id),
                'department_name' => $cls['department']['name'] ?? ($subject?->department?->name ?? '—'),
                'class_id' => $classId,
                'class_name' => $cls ? "{$cls['name']} - {$cls['year']}" : "Class #{$classId}",
                'subject_id' => $subjectId,
                'subject_name' => $subject?->name ?? "Subject #{$subjectId}",
                'subject_code' => $subject?->code ?? '',
                'weekly_hours' => $weeklyHours,
                'planned_hours' => $plannedHours,
                'completed_hours' => $completedHours,
                'pending_hours' => $pendingHours,
                'units_count' => count(array_filter(array_keys($unitDetails), fn ($u) => $u !== 'General')),
                'units' => array_values($unitDetails),
                'percent' => $percent,
                'health' => $health,
                'last_plan_date' => $lastDate,
            ];
        })
            ->sortBy(fn ($r) => [$r['percent'], strtolower($r['subject_name'])])
            ->values();
        });

        $departments = collect(ReferenceCache::departments())
            ->when($user->isHOD(), fn ($c) => $c->filter(fn ($d) => in_array((int) $d['id'], $hodDeptIds, true)))
            ->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])
            ->values();

        return Inertia::render('SyllabusProgress/Index', [
            'rows' => $progress,
            'departments' => $departments,
            'targetWeeks' => $targetWeeks,
            'activeSemester' => $activeSemester,
        ]);
    }
}
