<?php

namespace App\Http\Controllers;

use App\Models\BookingRequest;
use App\Models\Department;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use App\Services\DashboardCacheService;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index()
    {
        $user = Auth::user();
        $payload = DashboardCacheService::rememberForUser($user, fn () => $this->buildDashboardData($user));

        return Inertia::render('Dashboard', $payload);
    }

    private function buildDashboardData($user): array
    {
        $departments = ReferenceCache::departments();
        $deptName = collect($departments)->firstWhere('id', (int) $user->department_id)['name'] ?? null;

        $stats = [];
        $pendingLeaves = [];
        $recentPlans = [];
        $todaySlots = [];
        $alerts = [];
        $charts = [];

        if ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal()) {
            $stats = [
                'departments_count' => count($departments),
                'employees_count' => count(ReferenceCache::activeEmployees()),
                'classes_count' => count(ReferenceCache::classes()),
                'subjects_count' => count(ReferenceCache::subjects()),
            ];

            $leaveStatuses = $user->isPrincipal() ? ['pending_principal'] : ['pending_hod', 'pending_principal'];

            $pendingLeaves = LeaveRequest::select(['id', 'employee_id', 'nature', 'leave_date', 'status'])
                ->with('employee:id,name')
                ->whereIn('status', $leaveStatuses)
                ->orderByDesc('leave_date')
                ->take(5)
                ->get()
                ->map(fn ($l) => [
                    'id' => $l->id,
                    'employee' => $l->employee ? ['name' => $l->employee->name] : null,
                    'nature' => $l->nature,
                    'leave_date' => $l->leave_date?->toDateString(),
                    'status' => $l->status,
                ])
                ->values()
                ->all();

            $leaveAgg = LeaveRequest::toBase()
                ->selectRaw("
                    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
                    SUM(CASE WHEN status = 'pending_hod' THEN 1 ELSE 0 END) as pending_hod,
                    SUM(CASE WHEN status = 'pending_principal' THEN 1 ELSE 0 END) as pending_principal,
                    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected
                ")
                ->first();

            $planAgg = LessonPlan::forActiveSemester()
                ->toBase()
                ->selectRaw("
                    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
                    SUM(CASE WHEN status = 'pending_hod' THEN 1 ELSE 0 END) as pending_hod,
                    SUM(CASE WHEN status = 'pending_principal' THEN 1 ELSE 0 END) as pending_principal,
                    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected
                ")
                ->first();

            $ttPending = TimetableSlot::forActiveSemester()
                ->whereIn('status', $leaveStatuses)
                ->count();

            $bookingPending = BookingRequest::where('status', 'pending_approval')->count();

            $pendingLeaveCount = $user->isPrincipal()
                ? (int) ($leaveAgg->pending_principal ?? 0)
                : (int) (($leaveAgg->pending_hod ?? 0) + ($leaveAgg->pending_principal ?? 0));

            $pendingPlanCount = $user->isPrincipal()
                ? (int) ($planAgg->pending_principal ?? 0)
                : (int) (($planAgg->pending_hod ?? 0) + ($planAgg->pending_principal ?? 0));

            if ($pendingLeaveCount > 0) {
                $alerts[] = [
                    'type' => 'warning',
                    'icon' => 'calendar-x',
                    'title' => 'Leave Approvals Pending',
                    'count' => $pendingLeaveCount,
                    'message' => "{$pendingLeaveCount} leave request(s) awaiting approval.",
                    'href' => '/leave',
                    'cta' => 'Review Leaves',
                ];
            }
            if ($ttPending > 0) {
                $alerts[] = [
                    'type' => 'info',
                    'icon' => 'calendar-week',
                    'title' => 'Timetable Approvals Pending',
                    'count' => $ttPending,
                    'message' => "{$ttPending} timetable slot(s) awaiting approval.",
                    'href' => '/timetable',
                    'cta' => 'Review Timetable',
                ];
            }
            if ($pendingPlanCount > 0) {
                $alerts[] = [
                    'type' => 'info',
                    'icon' => 'journal-check',
                    'title' => 'Lesson Plan Approvals Pending',
                    'count' => $pendingPlanCount,
                    'message' => "{$pendingPlanCount} lesson plan(s) awaiting approval.",
                    'href' => '/lesson-plans',
                    'cta' => 'Review Plans',
                ];
            }
            if ($bookingPending > 0 && ($user->isAdmin() || $user->isPrincipal())) {
                $alerts[] = [
                    'type' => 'danger',
                    'icon' => 'clipboard-check',
                    'title' => 'Resource Bookings Pending',
                    'count' => $bookingPending,
                    'message' => "{$bookingPending} resource booking request(s) need review.",
                    'href' => '/resource-booking/admin',
                    'cta' => 'Manage Bookings',
                ];
            }

            $ttByDay = TimetableSlot::forActiveSemester()
                ->toBase()
                ->selectRaw('day_of_week, COUNT(*) as total')
                ->groupBy('day_of_week')
                ->pluck('total', 'day_of_week')
                ->all();

            $charts = [
                'timetableByDay' => $this->formatDayCounts($ttByDay),
                'leaveByStatus' => $this->formatStatusCounts($leaveAgg),
                'lessonPlanByStatus' => $this->formatStatusCounts($planAgg),
            ];
        } elseif ($user->isHOD()) {
            $deptId = (int) $user->department_id;
            $deptActiveEmployees = collect(ReferenceCache::activeEmployees())->where('department_id', $deptId);
            $deptIds = Employee::where('department_id', $deptId)->pluck('id')->all();

            $stats = [
                'departments_count' => 1,
                'employees_count' => $deptActiveEmployees->count(),
                'classes_count' => collect(ReferenceCache::classes())->where('department_id', $deptId)->count(),
                'subjects_count' => collect(ReferenceCache::subjects())->where('department_id', $deptId)->count(),
            ];

            $pendingLeaves = LeaveRequest::select(['id', 'employee_id', 'nature', 'leave_date', 'status'])
                ->with('employee:id,name')
                ->whereIn('employee_id', $deptIds)
                ->where('status', 'pending_hod')
                ->orderByDesc('leave_date')
                ->take(5)
                ->get()
                ->map(fn ($l) => [
                    'id' => $l->id,
                    'employee' => $l->employee ? ['name' => $l->employee->name] : null,
                    'nature' => $l->nature,
                    'leave_date' => $l->leave_date?->toDateString(),
                    'status' => $l->status,
                ])
                ->values()
                ->all();

            $leaveAgg = LeaveRequest::whereIn('employee_id', $deptIds)
                ->toBase()
                ->selectRaw("
                    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
                    SUM(CASE WHEN status = 'pending_hod' THEN 1 ELSE 0 END) as pending_hod,
                    SUM(CASE WHEN status = 'pending_principal' THEN 1 ELSE 0 END) as pending_principal,
                    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected
                ")
                ->first();

            $planAgg = LessonPlan::forActiveSemester()
                ->whereIn('employee_id', $deptIds)
                ->toBase()
                ->selectRaw("
                    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
                    SUM(CASE WHEN status = 'pending_hod' THEN 1 ELSE 0 END) as pending_hod,
                    SUM(CASE WHEN status = 'pending_principal' THEN 1 ELSE 0 END) as pending_principal,
                    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected
                ")
                ->first();

            $ttPendingHod = TimetableSlot::forActiveSemester()
                ->whereIn('employee_id', $deptIds)
                ->where('status', 'pending_hod')
                ->count();

            $pendingLeaveHod = (int) ($leaveAgg->pending_hod ?? 0);
            $pendingPlanHod = (int) ($planAgg->pending_hod ?? 0);

            if ($pendingLeaveHod > 0) {
                $alerts[] = [
                    'type' => 'warning',
                    'icon' => 'calendar-x',
                    'title' => 'HOD Leave Approval Required',
                    'count' => $pendingLeaveHod,
                    'message' => "{$pendingLeaveHod} department leave request(s) need your approval.",
                    'href' => '/leave',
                    'cta' => 'Approve Leaves',
                ];
            }
            if ($ttPendingHod > 0) {
                $alerts[] = [
                    'type' => 'info',
                    'icon' => 'calendar-week',
                    'title' => 'HOD Timetable Approval Required',
                    'count' => $ttPendingHod,
                    'message' => "{$ttPendingHod} department timetable slot(s) need your approval.",
                    'href' => '/timetable',
                    'cta' => 'Approve Timetable',
                ];
            }
            if ($pendingPlanHod > 0) {
                $alerts[] = [
                    'type' => 'info',
                    'icon' => 'journal-check',
                    'title' => 'HOD Lesson Plan Approval Required',
                    'count' => $pendingPlanHod,
                    'message' => "{$pendingPlanHod} department lesson plan(s) need your approval.",
                    'href' => '/lesson-plans',
                    'cta' => 'Approve Plans',
                ];
            }

            $ttByDay = TimetableSlot::forActiveSemester()
                ->whereIn('employee_id', $deptIds)
                ->toBase()
                ->selectRaw('day_of_week, COUNT(*) as total')
                ->groupBy('day_of_week')
                ->pluck('total', 'day_of_week')
                ->all();

            $charts = [
                'timetableByDay' => $this->formatDayCounts($ttByDay),
                'leaveByStatus' => $this->formatStatusCounts($leaveAgg),
                'lessonPlanByStatus' => $this->formatStatusCounts($planAgg),
            ];
        } else {
            $today = now()->dayOfWeek;
            $today = $today === 0 ? 7 : $today;

            $leaveStats = LeaveRequest::where('employee_id', $user->id)
                ->toBase()
                ->selectRaw("
                    COUNT(*) as total,
                    SUM(CASE WHEN status IN ('pending_hod', 'pending_principal') THEN 1 ELSE 0 END) as pending,
                    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
                    SUM(CASE WHEN status = 'pending_hod' THEN 1 ELSE 0 END) as pending_hod,
                    SUM(CASE WHEN status = 'pending_principal' THEN 1 ELSE 0 END) as pending_principal,
                    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected
                ")
                ->first();

            $planAgg = LessonPlan::where('employee_id', $user->id)
                ->forActiveSemester()
                ->toBase()
                ->selectRaw("
                    COUNT(*) as total,
                    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
                    SUM(CASE WHEN status = 'pending_hod' THEN 1 ELSE 0 END) as pending_hod,
                    SUM(CASE WHEN status = 'pending_principal' THEN 1 ELSE 0 END) as pending_principal,
                    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected
                ")
                ->first();

            $rawTodaySlots = TimetableSlot::select(['id', 'class_id', 'subject_id', 'period_no', 'combined_group_id', 'room_no'])
                ->with(['class:id,name', 'subject:id,name,code'])
                ->where('employee_id', $user->id)
                ->where('day_of_week', $today)
                ->forActiveSemester()
                ->orderBy('period_no')
                ->get();

            $pendingSubs = SubstitutionDuty::where('substitute_employee_id', $user->id)
                ->where('status', 'pending')
                ->count();

            $stats = [
                'my_leave_count' => (int) ($leaveStats->total ?? 0),
                'my_pending_leave' => (int) ($leaveStats->pending ?? 0),
                'my_plans_count' => (int) ($planAgg->total ?? 0),
                'my_classes_today' => $rawTodaySlots->count(),
            ];

            if ($pendingSubs > 0) {
                $alerts[] = [
                    'type' => 'warning',
                    'icon' => 'arrow-repeat',
                    'title' => 'Substitution Duties Pending',
                    'count' => $pendingSubs,
                    'message' => "You have {$pendingSubs} pending substitution duty(ies) assigned.",
                    'href' => '/substitution',
                    'cta' => 'View Duties',
                ];
            }
            if ((int) ($planAgg->rejected ?? 0) > 0) {
                $rejCount = (int) $planAgg->rejected;
                $alerts[] = [
                    'type' => 'danger',
                    'icon' => 'exclamation-triangle',
                    'title' => 'Lesson Plans Need Revision',
                    'count' => $rejCount,
                    'message' => "{$rejCount} lesson plan(s) were rejected and may need updates.",
                    'href' => '/lesson-plans',
                    'cta' => 'View Lesson Plans',
                ];
            }
            if ((int) ($leaveStats->pending ?? 0) > 0) {
                $pendCount = (int) $leaveStats->pending;
                $alerts[] = [
                    'type' => 'info',
                    'icon' => 'hourglass-split',
                    'title' => 'Leave Requests In Progress',
                    'count' => $pendCount,
                    'message' => "You have {$pendCount} leave request(s) awaiting approval.",
                    'href' => '/leave',
                    'cta' => 'Track Leaves',
                ];
            }

            $recentPlans = LessonPlan::select(['id', 'class_id', 'subject_id', 'topic', 'plan_date', 'status'])
                ->with(['class:id,name', 'subject:id,name'])
                ->where('employee_id', $user->id)
                ->forActiveSemester()
                ->orderByDesc('plan_date')
                ->take(5)
                ->get()
                ->map(fn ($p) => [
                    'id' => $p->id,
                    'topic' => $p->topic,
                    'class' => $p->class ? ['name' => $p->class->name] : null,
                    'subject' => $p->subject ? ['name' => $p->subject->name] : null,
                    'plan_date' => $p->plan_date?->toDateString(),
                    'status' => $p->status,
                ])
                ->values()
                ->all();

            $todaySlots = $rawTodaySlots
                ->groupBy('period_no')
                ->flatMap(function ($group) {
                    $rows = collect();

                    $group->filter(fn ($s) => $s->combined_group_id)
                        ->groupBy('combined_group_id')
                        ->each(function ($cg) use ($rows) {
                            $first = $cg->first();
                            $rows->push([
                                'id' => $first->id,
                                'period_no' => $first->period_no,
                                'class' => ['name' => $cg->map(fn ($s) => $s->class?->name)->filter()->join(', ')],
                                'is_combined' => true,
                                'subject' => $first->subject ? ['name' => $first->subject->name, 'code' => $first->subject->code] : null,
                                'room_no' => $first->room_no,
                            ]);
                        });

                    $group->filter(fn ($s) => ! $s->combined_group_id)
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
                ->values()
                ->all();

            $ttByDay = TimetableSlot::where('employee_id', $user->id)
                ->forActiveSemester()
                ->toBase()
                ->selectRaw('day_of_week, COUNT(*) as total')
                ->groupBy('day_of_week')
                ->pluck('total', 'day_of_week')
                ->all();

            $monthStart = now()->startOfMonth()->toDateString();
            $monthEnd = now()->endOfMonth()->toDateString();
            $monthlyPermUsed = LeaveRequest::where('employee_id', $user->id)
                ->whereIn('nature', ['early_permission', 'late_permission'])
                ->where(fn($q) => $q->whereNull('status')->orWhere('status', '!=', 'rejected'))
                ->whereDate('leave_date', '>=', $monthStart)
                ->whereDate('leave_date', '<=', $monthEnd)
                ->count();
            $monthlyPermLimit = max(0, (int) setting('monthly_permission_limit', 2));

            $charts = [
                'timetableByDay' => $this->formatDayCounts($ttByDay),
                'leaveByStatus' => $this->formatStatusCounts($leaveStats),
                'lessonPlanByStatus' => $this->formatStatusCounts($planAgg),
                'leaveBalance' => [
                    ['label' => 'Casual Leave', 'availed' => (float) ($user->casual_leave_availed ?? 0), 'limit' => (int) ($user->casual_leave_limit ?? 0)],
                    ['label' => 'Medical Leave', 'availed' => (float) ($user->medical_leave_availed ?? 0), 'limit' => (int) ($user->medical_leave_limit ?? 0)],
                    ['label' => 'On-Duty', 'availed' => (float) ($user->onduty_leave_availed ?? 0), 'limit' => (int) ($user->onduty_leave_limit ?? 0)],
                    ['label' => 'Permission (Early / Late)', 'availed' => $monthlyPermUsed, 'limit' => $monthlyPermLimit],
                ],
            ];
        }

        return [
            'stats' => $stats,
            'pendingLeaves' => $pendingLeaves,
            'recentPlans' => $recentPlans,
            'todaySlots' => $todaySlots,
            'alerts' => $alerts,
            'charts' => $charts,
            'deptName' => $deptName,
        ];
    }

    /**
     * @param  array<int|string, int|string>  $counts
     * @return list<array{day: string, count: int}>
     */
    private function formatDayCounts(array $counts): array
    {
        $labels = [1 => 'Mon', 2 => 'Tue', 3 => 'Wed', 4 => 'Thu', 5 => 'Fri', 6 => 'Sat'];
        $out = [];
        foreach ($labels as $num => $label) {
            $out[] = ['day' => $label, 'count' => (int) ($counts[$num] ?? 0)];
        }

        return $out;
    }

    /**
     * @return list<array{label: string, value: int, color: string}>
     */
    private function formatStatusCounts(?object $agg): array
    {
        return [
            ['label' => 'Approved', 'value' => (int) ($agg->approved ?? 0), 'color' => '#10b981'],
            ['label' => 'Pending HOD', 'value' => (int) ($agg->pending_hod ?? 0), 'color' => '#f59e0b'],
            ['label' => 'Pending Principal', 'value' => (int) ($agg->pending_principal ?? 0), 'color' => '#06b6d4'],
            ['label' => 'Rejected', 'value' => (int) ($agg->rejected ?? 0), 'color' => '#ef4444'],
        ];
    }
}
