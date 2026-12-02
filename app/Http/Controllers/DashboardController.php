<?php

namespace App\Http\Controllers;

use App\Models\Department;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\TimetableSlot;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index()
    {
        $user = Auth::user();

        $stats = [];
        $pendingLeaves = [];
        $recentPlans = [];
        $todaySlots = [];

        if ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal()) {
            $stats = [
                'departments_count' => Department::count(),
                'employees_count' => Employee::where('is_active', true)->count(),
                'classes_count' => SchoolClass::count(),
                'subjects_count' => Subject::count(),
            ];
            $pendingLeaves = LeaveRequest::select(['id', 'employee_id', 'nature', 'leave_date', 'status'])
                ->with('employee:id,name')
                ->whereIn('status', $user->isPrincipal() ? ['pending_principal'] : ['pending_hod', 'pending_principal'])
                ->orderByDesc('leave_date')
                ->take(5)
                ->get()
                ->map(fn($l) => [
                    'id' => $l->id,
                    'employee' => $l->employee ? ['name' => $l->employee->name] : null,
                    'nature' => $l->nature,
                    'leave_date' => $l->leave_date,
                    'status' => $l->status,
                ]);
        } elseif ($user->isHOD()) {
            $deptIds = Employee::where('department_id', $user->department_id)->pluck('id');
            $stats = [
                'departments_count' => 1,
                'employees_count' => Employee::where('department_id', $user->department_id)->where('is_active', true)->count(),
                'classes_count' => SchoolClass::where('department_id', $user->department_id)->count(),
                'subjects_count' => Subject::where('department_id', $user->department_id)->count(),
            ];
            $pendingLeaves = LeaveRequest::select(['id', 'employee_id', 'nature', 'leave_date', 'status'])
                ->with('employee:id,name')
                ->whereIn('employee_id', $deptIds)
                ->where('status', 'pending_hod')
                ->orderByDesc('leave_date')
                ->take(5)
                ->get()
                ->map(fn($l) => [
                    'id' => $l->id,
                    'employee' => $l->employee ? ['name' => $l->employee->name] : null,
                    'nature' => $l->nature,
                    'leave_date' => $l->leave_date,
                    'status' => $l->status,
                ]);
        } else {
            $today = now()->dayOfWeek;
            $today = $today === 0 ? 7 : $today;

            $leaveStats = LeaveRequest::where('employee_id', $user->id)
                ->selectRaw("COUNT(*) as total, SUM(CASE WHEN status = 'pending_hod' THEN 1 ELSE 0 END) as pending")
                ->first();

            $rawTodaySlots = TimetableSlot::select(['id', 'class_id', 'subject_id', 'period_no', 'combined_group_id', 'room_no'])
                ->with(['class:id,name', 'subject:id,name,code'])
                ->where('employee_id', $user->id)
                ->where('day_of_week', $today)
                ->forActiveSemester()
                ->orderBy('period_no')
                ->get();

            $stats = [
                'my_leave_count' => (int) ($leaveStats->total ?? 0),
                'my_pending_leave' => (int) ($leaveStats->pending ?? 0),
                'my_plans_count' => LessonPlan::where('employee_id', $user->id)->forActiveSemester()->count(),
                'my_classes_today' => $rawTodaySlots->count(),
            ];

            $recentPlans = LessonPlan::select(['id', 'class_id', 'subject_id', 'topic', 'plan_date', 'status'])
                ->with(['class:id,name', 'subject:id,name'])
                ->where('employee_id', $user->id)
                ->forActiveSemester()
                ->orderByDesc('plan_date')
                ->take(5)
                ->get()
                ->map(fn($p) => [
                    'id' => $p->id,
                    'topic' => $p->topic,
                    'class' => $p->class ? ['name' => $p->class->name] : null,
                    'subject' => $p->subject ? ['name' => $p->subject->name] : null,
                    'plan_date' => $p->plan_date,
                    'status' => $p->status,
                ]);

            $todaySlots = $rawTodaySlots
                ->groupBy('period_no')
                ->flatMap(function ($group) {
                    $rows = collect();

                    $group->filter(fn($s) => $s->combined_group_id)
                        ->groupBy('combined_group_id')
                        ->each(function ($cg) use ($rows) {
                            $first = $cg->first();
                            $rows->push([
                                'id' => $first->id,
                                'period_no' => $first->period_no,
                                'class' => ['name' => $cg->map(fn($s) => $s->class?->name)->filter()->join(', ')],
                                'is_combined' => true,
                                'subject' => $first->subject ? ['name' => $first->subject->name, 'code' => $first->subject->code] : null,
                                'room_no' => $first->room_no,
                            ]);
                        });

                    $group->filter(fn($s) => !$s->combined_group_id)
                        ->each(function ($s) use ($rows) {
                            $rows->push([
                                'id' => $s->id,
                                'period_no' => $s->period_no,
                                'class' => $s->class ? ['name' => $s->class->name] : null,
                                'is_combined' => false,
                                'subject' => $s->subject ? ['name' => $s->subject->name, 'code' => $s->subject->code] : null,
                                'room_no' => $s->room_no,
                            ]);
                        });

                    return $rows;
                })
                ->sortBy('period_no')
                ->values();
        }

        return Inertia::render('Dashboard', [
            'stats' => $stats,
            'pendingLeaves' => $pendingLeaves,
            'recentPlans' => $recentPlans,
            'todaySlots' => $todaySlots,
        ]);
    }
}
