<?php

namespace App\Services;

use App\Models\BookingRequest;
use App\Models\Employee;
use App\Models\ExamInvigilation;
use App\Models\HelpdeskTicket;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\Notice;
use App\Models\NoticeRead;
use App\Models\PayrollRun;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

class UserAlertService
{
    private const ALERTS_CACHE_TTL = 30;

    private static function tableExists(string $table): bool
    {
        return (bool) Cache::remember("schema.exists.{$table}", 600, fn () => Schema::hasTable($table));
    }

    public static function forget(int $employeeId, ?string $role = null): void
    {
        if ($role) {
            Cache::forget("user.alerts.{$employeeId}.{$role}");
        }
        foreach (['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'] as $r) {
            Cache::forget("user.alerts.{$employeeId}.{$r}");
        }
    }

    /**
     * Build role-specific, priority-sorted pending action alerts for an authenticated user.
     *
     * @return list<array{id: string, type: string, icon: string, title: string, count: int, message: string, href: string, cta: string, urgent?: bool, badge?: string|null}>
     */
    public function forUser(Employee $user): array
    {
        $cacheKey = 'user.alerts.v' . ReportCache::version() . ".{$user->id}.{$user->role}";

        return Cache::remember($cacheKey, self::ALERTS_CACHE_TTL, fn () => $this->computeForUser($user));
    }

    /**
     * @return list<array{id: string, type: string, icon: string, title: string, count: int, message: string, href: string, cta: string, urgent?: bool, badge?: string|null}>
     */
    private function computeForUser(Employee $user): array
    {
        $alerts = [];

        if ($user->isOfficeAdmin()) {
            $bookingPending = BookingRequest::where('status', 'pending_approval')->count();
            if ($bookingPending > 0) {
                $alerts[] = [
                    'id' => 'bookings_pending',
                    'type' => 'danger',
                    'icon' => 'clipboard-check',
                    'title' => 'Resource Bookings Pending',
                    'count' => $bookingPending,
                    'message' => "{$bookingPending} resource booking request(s) need review.",
                    'href' => '/resource-booking/admin',
                    'cta' => 'Manage Bookings',
                    'urgent' => true,
                    'badge' => 'Action Needed',
                ];
            }

            $this->appendHelpdeskAlerts($alerts);
            $this->appendPayrollDraftAlerts($alerts, $user);
            $this->appendUnreadNoticeAlerts($alerts, $user);

            return $this->sortAlerts($alerts);
        }

        if ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal()) {
            $statuses = $user->isPrincipal() ? ['pending_principal'] : ['pending_hod', 'pending_principal'];

            $pendingLeaveCount = LeaveRequest::whereIn('status', $statuses)->count();
            $ttPending = TimetableSlot::forActiveSemester()->whereIn('status', $statuses)->count();
            $pendingPlanCount = LessonPlan::forActiveSemester()->whereIn('status', $statuses)->count();
            $bookingPending = ($user->isAdmin() || $user->isPrincipal())
                ? BookingRequest::where('status', 'pending_approval')->count()
                : 0;

            if ($bookingPending > 0) {
                $alerts[] = [
                    'id' => 'bookings_pending',
                    'type' => 'danger',
                    'icon' => 'clipboard-check',
                    'title' => 'Resource Bookings Pending',
                    'count' => $bookingPending,
                    'message' => "{$bookingPending} resource booking request(s) awaiting review.",
                    'href' => '/resource-booking/admin',
                    'cta' => 'Manage Bookings',
                    'urgent' => true,
                    'badge' => 'Urgent',
                ];
            }
            if ($pendingLeaveCount > 0) {
                $alerts[] = [
                    'id' => 'leave_approvals',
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
                    'id' => 'timetable_approvals',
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
                    'id' => 'lesson_plan_approvals',
                    'type' => 'info',
                    'icon' => 'journal-check',
                    'title' => 'Lesson Plan Approvals Pending',
                    'count' => $pendingPlanCount,
                    'message' => "{$pendingPlanCount} lesson plan(s) awaiting approval.",
                    'href' => '/lesson-plans',
                    'cta' => 'Review Plans',
                ];
            }

            if ($user->isAdmin()) {
                $this->appendHelpdeskAlerts($alerts);
            }
            $this->appendPayrollDraftAlerts($alerts, $user);
            $this->appendUnreadNoticeAlerts($alerts, $user);

            return $this->sortAlerts($alerts);
        }

        // HOD or Acting HOD (via active delegation) — honors multi-department shared HODs too.
        if ($user->actsAsHOD()) {
            $managedDeptIds = $user->managedDepartmentIds();
            $deptEmpIds = $managedDeptIds !== []
                ? Employee::whereIn('department_id', $managedDeptIds)->pluck('id')->all()
                : [];
            $isDelegated = ! $user->isHOD() && $user->hasActiveDelegation();
            $prefix = $isDelegated ? 'Acting HOD: ' : 'HOD ';

            $windowEnabled = (bool) setting('hod_forward_window_enabled', true);
            $windowDays = max(1, (int) setting('hod_forward_window_days', 3));
            $deadlineCutoff = now()->startOfDay()->subDays(max(0, $windowDays - 1))->toDateString();

            if ($deptEmpIds !== []) {
                $pendingLeaveHod = LeaveRequest::whereIn('employee_id', $deptEmpIds)
                    ->where('status', 'pending_hod')->count();
                $expiringLeave = $windowEnabled
                    ? LeaveRequest::whereIn('employee_id', $deptEmpIds)
                        ->where('status', 'pending_hod')
                        ->whereDate('leave_date', '<=', $deadlineCutoff)
                        ->count()
                    : 0;

                if ($pendingLeaveHod > 0) {
                    $alerts[] = [
                        'id' => 'hod_leave_approvals',
                        'type' => $expiringLeave > 0 ? 'danger' : 'warning',
                        'icon' => 'calendar-x',
                        'title' => "{$prefix}Leave Approval",
                        'count' => $pendingLeaveHod,
                        'message' => $expiringLeave > 0
                            ? "{$pendingLeaveHod} leave request(s) pending — {$expiringLeave} nearing/past {$windowDays}-day deadline."
                            : "{$pendingLeaveHod} department leave request(s) need your approval.",
                        'href' => '/leave',
                        'cta' => 'Approve Leaves',
                        'urgent' => $expiringLeave > 0,
                        'badge' => $expiringLeave > 0 ? "{$expiringLeave} Due" : ($isDelegated ? 'Delegated' : null),
                    ];
                }

                $ttPendingHod = TimetableSlot::forActiveSemester()
                    ->whereIn('employee_id', $deptEmpIds)
                    ->where('status', 'pending_hod')->count();
                if ($ttPendingHod > 0) {
                    $alerts[] = [
                        'id' => 'hod_timetable_approvals',
                        'type' => 'info',
                        'icon' => 'calendar-week',
                        'title' => "{$prefix}Timetable Approval",
                        'count' => $ttPendingHod,
                        'message' => "{$ttPendingHod} department timetable slot(s) need review.",
                        'href' => '/timetable',
                        'cta' => 'Approve Timetable',
                        'badge' => $isDelegated ? 'Delegated' : null,
                    ];
                }

                $pendingPlanHod = LessonPlan::forActiveSemester()
                    ->whereIn('employee_id', $deptEmpIds)
                    ->where('status', 'pending_hod')->count();
                $expiringPlans = $windowEnabled
                    ? LessonPlan::forActiveSemester()
                        ->whereIn('employee_id', $deptEmpIds)
                        ->where('status', 'pending_hod')
                        ->whereDate('plan_date', '<=', $deadlineCutoff)
                        ->count()
                    : 0;
                if ($pendingPlanHod > 0) {
                    $alerts[] = [
                        'id' => 'hod_plan_approvals',
                        'type' => $expiringPlans > 0 ? 'danger' : 'info',
                        'icon' => 'journal-check',
                        'title' => "{$prefix}Lesson Plan Approval",
                        'count' => $pendingPlanHod,
                        'message' => $expiringPlans > 0
                            ? "{$pendingPlanHod} lesson plan(s) pending — {$expiringPlans} nearing/past {$windowDays}-day deadline."
                            : "{$pendingPlanHod} department lesson plan(s) need review.",
                        'href' => '/lesson-plans',
                        'cta' => 'Approve Plans',
                        'urgent' => $expiringPlans > 0,
                        'badge' => $expiringPlans > 0 ? "{$expiringPlans} Due" : ($isDelegated ? 'Delegated' : null),
                    ];
                }
            }

            if ($user->isHOD()) {
                $this->appendPersonalStaffAlerts($alerts, $user);
                $this->appendUnreadNoticeAlerts($alerts, $user);
                $this->appendUpcomingExamAlerts($alerts, $user);

                return $this->sortAlerts($alerts);
            }
        }

        $this->appendPersonalStaffAlerts($alerts, $user);
        $this->appendUnreadNoticeAlerts($alerts, $user);
        $this->appendUpcomingExamAlerts($alerts, $user);

        return $this->sortAlerts($alerts);
    }

    private function appendPersonalStaffAlerts(array &$alerts, Employee $user): void
    {
        $pendingSubs = SubstitutionDuty::where('substitute_employee_id', $user->id)
            ->where('status', 'pending')->count();
        $rejectedPlans = LessonPlan::where('employee_id', $user->id)
            ->forActiveSemester()->where('status', 'rejected')->count();
        $pendingLeaves = LeaveRequest::where('employee_id', $user->id)
            ->whereIn('status', ['pending_hod', 'pending_principal'])->count();

        if ($rejectedPlans > 0) {
            $alerts[] = [
                'id' => 'rejected_plans',
                'type' => 'danger',
                'icon' => 'exclamation-triangle',
                'title' => 'Lesson Plans Need Revision',
                'count' => $rejectedPlans,
                'message' => "{$rejectedPlans} lesson plan(s) were rejected and need updates.",
                'href' => '/lesson-plans',
                'cta' => 'Update Plans',
                'urgent' => true,
                'badge' => 'Revision',
            ];
        }
        if ($pendingSubs > 0) {
            $alerts[] = [
                'id' => 'pending_subs',
                'type' => 'warning',
                'icon' => 'arrow-repeat',
                'title' => 'Substitution Duties Pending',
                'count' => $pendingSubs,
                'message' => "You have {$pendingSubs} pending substitution duty(ies) to cover.",
                'href' => '/substitution',
                'cta' => 'View Duties',
            ];
        }
        if ($pendingLeaves > 0) {
            $alerts[] = [
                'id' => 'my_pending_leaves',
                'type' => 'info',
                'icon' => 'hourglass-split',
                'title' => 'Leave Requests In Progress',
                'count' => $pendingLeaves,
                'message' => "You have {$pendingLeaves} leave request(s) awaiting approval.",
                'href' => '/leave',
                'cta' => 'Track Leaves',
            ];
        }
    }

    private function appendHelpdeskAlerts(array &$alerts): void
    {
        if (! (bool) setting('module_helpdesk_enabled', true)) {
            return;
        }
        try {
            if (! self::tableExists('helpdesk_tickets')) {
                return;
            }
            $row = HelpdeskTicket::query()
                ->whereIn('status', ['open', 'in_progress'])
                ->selectRaw("COUNT(*) as open_cnt, SUM(CASE WHEN status = 'open' AND priority IN ('high','urgent') THEN 1 ELSE 0 END) as urgent_cnt")
                ->first();
            $open = (int) ($row->open_cnt ?? 0);
            $urgent = (int) ($row->urgent_cnt ?? 0);
            if ($open > 0) {
                $alerts[] = [
                    'id' => 'helpdesk_open',
                    'type' => $urgent > 0 ? 'danger' : 'warning',
                    'icon' => 'life-preserver',
                    'title' => 'Helpdesk Tickets Open',
                    'count' => $open,
                    'message' => $urgent > 0
                        ? "{$open} open ticket(s) — {$urgent} high/urgent priority."
                        : "{$open} IT or maintenance ticket(s) awaiting resolution.",
                    'href' => '/helpdesk',
                    'cta' => 'View Tickets',
                    'urgent' => $urgent > 0,
                    'badge' => $urgent > 0 ? "{$urgent} Urgent" : null,
                ];
            }
        } catch (\Throwable) {
            // Skip if schema not migrated yet.
        }
    }

    private function appendPayrollDraftAlerts(array &$alerts, Employee $user): void
    {
        if (! (bool) setting('payroll_enabled', true)) {
            return;
        }
        if (! $user->isAdmin() && ! $user->isPrincipal() && ! $user->isOfficeAdmin()) {
            return;
        }
        try {
            if (! self::tableExists('payroll_runs')) {
                return;
            }
            $statuses = $user->isPrincipal() ? ['draft', 'finalized'] : ['draft'];
            $count = PayrollRun::whereIn('status', $statuses)->count();
            if ($count > 0) {
                $alerts[] = [
                    'id' => 'payroll_pending',
                    'type' => 'warning',
                    'icon' => 'wallet2',
                    'title' => 'Payroll Action Pending',
                    'count' => $count,
                    'message' => "{$count} payroll run(s) waiting to be finalized or paid.",
                    'href' => '/payroll',
                    'cta' => 'Open Payroll',
                ];
            }
        } catch (\Throwable) {
            // Skip if table not migrated yet.
        }
    }

    private function appendUnreadNoticeAlerts(array &$alerts, Employee $user): void
    {
        if (! (bool) setting('module_notices_enabled', true)) {
            return;
        }
        try {
            if (! self::tableExists('notices') || ! self::tableExists('notice_reads')) {
                return;
            }
            $today = now()->toDateString();
            $deptIds = $user->actsAsHOD() ? $user->managedDepartmentIds() : array_filter([(int) $user->department_id]);

            $noticeIds = Notice::query()
                ->where(fn ($q) => $q->whereNull('expires_at')->orWhereDate('expires_at', '>=', $today))
                ->where(fn ($q) => $q->whereNull('target_role')->orWhere('target_role', $user->role))
                ->where(function ($q) use ($deptIds) {
                    $q->whereNull('target_department_id');
                    if ($deptIds !== []) {
                        $q->orWhereIn('target_department_id', $deptIds);
                    }
                })
                ->pluck('id')
                ->all();

            if ($noticeIds === []) {
                return;
            }

            $readCount = NoticeRead::where('employee_id', $user->id)->whereIn('notice_id', $noticeIds)->count();
            $unread = max(0, count($noticeIds) - $readCount);

            if ($unread > 0) {
                $alerts[] = [
                    'id' => 'unread_notices',
                    'type' => 'info',
                    'icon' => 'megaphone',
                    'title' => 'Unread Circulars & Notices',
                    'count' => $unread,
                    'message' => "You have {$unread} unread campus circular(s) to review.",
                    'href' => '/notices',
                    'cta' => 'Read Circulars',
                ];
            }
        } catch (\Throwable) {
            // Skip if schema not migrated yet.
        }
    }

    private function appendUpcomingExamAlerts(array &$alerts, Employee $user): void
    {
        if (! (bool) setting('module_exams_enabled', true)) {
            return;
        }
        try {
            if (! self::tableExists('exam_invigilations') || ! self::tableExists('exam_schedules')) {
                return;
            }
            $today = now()->toDateString();
            $nextWeek = now()->addDays(7)->toDateString();
            $upcoming = ExamInvigilation::where('employee_id', $user->id)
                ->where('status', 'assigned')
                ->whereHas('schedule', fn ($q) => $q->whereDate('exam_date', '>=', $today)->whereDate('exam_date', '<=', $nextWeek))
                ->count();

            if ($upcoming > 0) {
                $alerts[] = [
                    'id' => 'upcoming_exam_duties',
                    'type' => 'warning',
                    'icon' => 'file-earmark-check',
                    'title' => 'Upcoming Invigilation Duties',
                    'count' => $upcoming,
                    'message' => "{$upcoming} exam duty(ies) scheduled within the next 7 days.",
                    'href' => '/exams',
                    'cta' => 'View Duties',
                ];
            }
        } catch (\Throwable) {
            // Skip if schema not migrated yet.
        }
    }

    /**
     * @param  list<array<string, mixed>>  $alerts
     * @return list<array<string, mixed>>
     */
    private function sortAlerts(array $alerts): array
    {
        $weight = ['danger' => 0, 'warning' => 1, 'info' => 2];
        usort($alerts, function ($a, $b) use ($weight) {
            $wa = ($weight[$a['type']] ?? 3) - (! empty($a['urgent']) ? 0.5 : 0);
            $wb = ($weight[$b['type']] ?? 3) - (! empty($b['urgent']) ? 0.5 : 0);
            if ($wa !== $wb) {
                return $wa <=> $wb;
            }

            return (int) ($b['count'] ?? 0) <=> (int) ($a['count'] ?? 0);
        });

        return array_values($alerts);
    }
}
