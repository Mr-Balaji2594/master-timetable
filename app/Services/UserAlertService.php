<?php

namespace App\Services;

use App\Models\BookingRequest;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;

class UserAlertService
{
    /**
     * Build role-specific pending action alerts for an authenticated user.
     *
     * @return list<array{type: string, icon: string, title: string, count: int, message: string, href: string, cta: string}>
     */
    public function forUser(Employee $user): array
    {
        $alerts = [];

        if ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal()) {
            $statuses = $user->isPrincipal() ? ['pending_principal'] : ['pending_hod', 'pending_principal'];

            $pendingLeaveCount = LeaveRequest::whereIn('status', $statuses)->count();
            $ttPending = TimetableSlot::forActiveSemester()->whereIn('status', $statuses)->count();
            $pendingPlanCount = LessonPlan::forActiveSemester()->whereIn('status', $statuses)->count();
            $bookingPending = ($user->isAdmin() || $user->isPrincipal())
                ? BookingRequest::where('status', 'pending_approval')->count()
                : 0;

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
            if ($bookingPending > 0) {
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

            return $alerts;
        }

        if ($user->isHOD()) {
            $deptIds = Employee::where('department_id', $user->department_id)->pluck('id')->all();

            $pendingLeaveHod = LeaveRequest::whereIn('employee_id', $deptIds)->where('status', 'pending_hod')->count();
            $ttPendingHod = TimetableSlot::forActiveSemester()->whereIn('employee_id', $deptIds)->where('status', 'pending_hod')->count();
            $pendingPlanHod = LessonPlan::forActiveSemester()->whereIn('employee_id', $deptIds)->where('status', 'pending_hod')->count();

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

            return $alerts;
        }

        $pendingSubs = SubstitutionDuty::where('substitute_employee_id', $user->id)->where('status', 'pending')->count();
        $rejectedPlans = LessonPlan::where('employee_id', $user->id)->forActiveSemester()->where('status', 'rejected')->count();
        $pendingLeaves = LeaveRequest::where('employee_id', $user->id)->whereIn('status', ['pending_hod', 'pending_principal'])->count();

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
        if ($rejectedPlans > 0) {
            $alerts[] = [
                'type' => 'danger',
                'icon' => 'exclamation-triangle',
                'title' => 'Lesson Plans Need Revision',
                'count' => $rejectedPlans,
                'message' => "{$rejectedPlans} lesson plan(s) were rejected and may need updates.",
                'href' => '/lesson-plans',
                'cta' => 'View Lesson Plans',
            ];
        }
        if ($pendingLeaves > 0) {
            $alerts[] = [
                'type' => 'info',
                'icon' => 'hourglass-split',
                'title' => 'Leave Requests In Progress',
                'count' => $pendingLeaves,
                'message' => "You have {$pendingLeaves} leave request(s) awaiting approval.",
                'href' => '/leave',
                'cta' => 'Track Leaves',
            ];
        }

        return $alerts;
    }
}
