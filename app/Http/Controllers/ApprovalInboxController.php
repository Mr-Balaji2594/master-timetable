<?php

namespace App\Http\Controllers;

use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\TimetableSlot;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class ApprovalInboxController extends Controller
{
    public function index()
    {
        $user = Auth::user();
        $isManager = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
        $isHod = $user->actsAsHOD();

        if (! $isManager && ! $isHod) {
            abort(403, 'Unauthorized');
        }

        $deptIds = (! $isManager && $isHod) ? $user->managedDepartmentIds() : null;
        $pendingStatuses = $isManager ? ['pending_hod', 'pending_principal'] : ['pending_hod'];

        $windowDays = max(1, (int) setting('hod_forward_window_days', 3));
        $now = now();

        $leaves = LeaveRequest::query()
            ->leftJoin('employees as emp', 'emp.id', '=', 'leave_requests.employee_id')
            ->leftJoin('departments as dept', 'dept.id', '=', 'emp.department_id')
            ->where(function ($q) use ($pendingStatuses) {
                $q->whereIn('leave_requests.status', $pendingStatuses);
                if (in_array('pending_hod', $pendingStatuses, true)) {
                    $q->orWhereNull('leave_requests.status');
                }
            })
            ->where('leave_requests.employee_id', '!=', $user->id)
            ->when($deptIds !== null, fn ($q) => $q->whereIn('emp.department_id', $deptIds))
            ->orderByDesc('leave_requests.leave_date')
            ->limit(200)
            ->toBase()
            ->get([
                'leave_requests.id',
                'leave_requests.employee_id',
                'leave_requests.leave_date',
                'leave_requests.due_date',
                'leave_requests.nature',
                'leave_requests.days',
                'leave_requests.status',
                'emp.name as emp_name',
                'dept.name as dept_name',
            ])
            ->map(function ($r) use ($now, $windowDays) {
                $dateStr = $r->leave_date ? substr((string) $r->leave_date, 0, 10) : '';
                $ageDays = $dateStr ? max(0, (int) \Illuminate\Support\Carbon::parse($dateStr)->startOfDay()->diffInDays($now->copy()->startOfDay(), false)) : 0;

                return [
                    'id' => (int) $r->id,
                    'type' => 'leave',
                    'employee_name' => $r->emp_name ?? 'Unknown',
                    'department_name' => $r->dept_name ?? '-',
                    'title' => ucwords(str_replace('_', ' ', (string) ($r->nature ?? 'Leave'))) . ($r->days ? " ({$r->days}d)" : ''),
                    'subtitle' => $dateStr ? $dateStr . ($r->due_date && substr((string) $r->due_date, 0, 10) !== $dateStr ? ' to ' . substr((string) $r->due_date, 0, 10) : '') : '-',
                    'date' => $dateStr,
                    'age_days' => $ageDays,
                    'is_overdue' => $ageDays >= $windowDays,
                    'status' => $r->status ?: 'pending_hod',
                    'forward_url' => "/leave/{$r->id}/approve-hod",
                    'approve_url' => "/leave/{$r->id}/approve-principal",
                    'reject_url' => "/leave/{$r->id}/reject",
                    'module_url' => '/leave',
                ];
            });

        $lessonPlans = LessonPlan::query()
            ->leftJoin('employees as emp', 'emp.id', '=', 'lesson_plans.employee_id')
            ->leftJoin('departments as dept', 'dept.id', '=', 'emp.department_id')
            ->leftJoin('classes as cls', 'cls.id', '=', 'lesson_plans.class_id')
            ->leftJoin('subjects as subj', 'subj.id', '=', 'lesson_plans.subject_id')
            ->where(function ($q) use ($pendingStatuses) {
                $q->whereIn('lesson_plans.status', $pendingStatuses);
                if (in_array('pending_hod', $pendingStatuses, true)) {
                    $q->orWhereNull('lesson_plans.status');
                }
            })
            ->where('lesson_plans.employee_id', '!=', $user->id)
            ->when($deptIds !== null, fn ($q) => $q->whereIn('emp.department_id', $deptIds))
            ->forActiveSemester()
            ->orderByDesc('lesson_plans.plan_date')
            ->limit(200)
            ->toBase()
            ->get([
                'lesson_plans.id',
                'lesson_plans.topic',
                'lesson_plans.plan_date',
                'lesson_plans.period',
                'lesson_plans.status',
                'emp.name as emp_name',
                'dept.name as dept_name',
                'cls.name as class_name',
                'subj.name as subject_name',
            ])
            ->map(function ($r) use ($now, $windowDays) {
                $dateStr = $r->plan_date ? substr((string) $r->plan_date, 0, 10) : '';
                $ageDays = $dateStr ? max(0, (int) \Illuminate\Support\Carbon::parse($dateStr)->startOfDay()->diffInDays($now->copy()->startOfDay(), false)) : 0;

                return [
                    'id' => (int) $r->id,
                    'type' => 'lesson_plan',
                    'employee_name' => $r->emp_name ?? 'Unknown',
                    'department_name' => $r->dept_name ?? '-',
                    'title' => $r->topic ?: 'Lesson Plan',
                    'subtitle' => implode(' · ', array_filter([$dateStr ?: null, $r->class_name, $r->subject_name, $r->period ? "P{$r->period}" : null])),
                    'date' => $dateStr,
                    'age_days' => $ageDays,
                    'is_overdue' => $ageDays >= $windowDays,
                    'status' => $r->status ?: 'pending_hod',
                    'forward_url' => "/lesson-plans/{$r->id}/approve-hod",
                    'approve_url' => "/lesson-plans/{$r->id}/approve-principal",
                    'reject_url' => "/lesson-plans/{$r->id}/reject",
                    'module_url' => '/lesson-plans',
                ];
            });

        $dayLabels = [1 => 'I', 2 => 'II', 3 => 'III', 4 => 'IV', 5 => 'V', 6 => 'VI'];
        $timetable = TimetableSlot::query()
            ->leftJoin('employees as emp', 'emp.id', '=', 'timetable.employee_id')
            ->leftJoin('departments as dept', 'dept.id', '=', 'emp.department_id')
            ->leftJoin('classes as cls', 'cls.id', '=', 'timetable.class_id')
            ->leftJoin('subjects as subj', 'subj.id', '=', 'timetable.subject_id')
            ->whereIn('timetable.status', $pendingStatuses)
            ->where('timetable.employee_id', '!=', $user->id)
            ->when($deptIds !== null, fn ($q) => $q->whereIn('emp.department_id', $deptIds))
            ->forActiveSemester()
            ->orderBy('timetable.day_of_week')
            ->orderBy('timetable.period_no')
            ->limit(200)
            ->toBase()
            ->get([
                'timetable.id',
                'timetable.day_of_week',
                'timetable.period_no',
                'timetable.status',
                'emp.name as emp_name',
                'dept.name as dept_name',
                'cls.name as class_name',
                'subj.name as subject_name',
            ])
            ->map(fn ($r) => [
                'id' => (int) $r->id,
                'type' => 'timetable',
                'employee_name' => $r->emp_name ?? 'Unknown',
                'department_name' => $r->dept_name ?? '-',
                'title' => ($r->subject_name ?: 'Timetable Slot') . ($r->class_name ? " — {$r->class_name}" : ''),
                'subtitle' => 'Day ' . ($dayLabels[(int) $r->day_of_week] ?? $r->day_of_week) . " · P{$r->period_no}",
                'date' => '',
                'age_days' => 0,
                'is_overdue' => false,
                'status' => $r->status ?: 'pending_hod',
                'forward_url' => "/timetable/{$r->id}/approve-hod",
                'approve_url' => "/timetable/{$r->id}/approve-principal",
                'reject_url' => "/timetable/{$r->id}/reject",
                'module_url' => '/timetable',
            ]);

        $items = $leaves
            ->concat($lessonPlans)
            ->concat($timetable)
            ->values();

        $datedItems = $items->filter(fn ($i) => $i['date'] !== '');
        $tat = [
            'overdue_count' => $datedItems->where('is_overdue', true)->count(),
            'avg_age_days' => $datedItems->isNotEmpty() ? round((float) $datedItems->avg('age_days'), 1) : 0,
            'max_age_days' => $datedItems->isNotEmpty() ? (int) $datedItems->max('age_days') : 0,
            'window_days' => $windowDays,
        ];

        return Inertia::render('Approvals/Index', [
            'items' => $items,
            'counts' => [
                'all' => $items->count(),
                'leave' => $leaves->count(),
                'lesson_plan' => $lessonPlans->count(),
                'timetable' => $timetable->count(),
            ],
            'tat' => $tat,
            'canFinalApprove' => $user->isAdmin() || $user->isPrincipal(),
        ]);
    }
}
