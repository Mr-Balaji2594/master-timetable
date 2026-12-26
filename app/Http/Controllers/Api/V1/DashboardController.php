<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\LeaveRequest;
use App\Models\Notice;
use App\Models\NoticeRead;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $todayIso = now()->dayOfWeekIso;
        $todayDate = now()->toDateString();

        $todayClasses = TimetableSlot::query()
            ->forActiveSemester()
            ->with(['schoolClass:id,name', 'subject:id,name,code'])
            ->where('employee_id', $user->id)
            ->where('day_of_week', $todayIso)
            ->orderBy('period_no')
            ->get()
            ->map(fn (TimetableSlot $slot) => [
                'id' => $slot->id,
                'period_no' => (int) $slot->period_no,
                'day_of_week' => (int) $slot->day_of_week,
                'room_no' => $slot->room_no,
                'status' => $slot->status,
                'class_name' => $slot->schoolClass?->name,
                'subject_name' => $slot->subject?->name,
                'subject_code' => $slot->subject?->code,
            ])
            ->values();

        $myPendingLeaves = LeaveRequest::where('employee_id', $user->id)
            ->whereIn('status', ['pending_hod', 'pending_principal'])
            ->count();

        $pendingApprovals = 0;
        if ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal()) {
            $pendingApprovals = LeaveRequest::whereIn('status', ['pending_hod', 'pending_principal'])->count();
        } elseif ($user->actsAsHOD()) {
            $deptIds = $user->managedDepartmentIds();
            $pendingApprovals = LeaveRequest::where('status', 'pending_hod')
                ->whereHas('employee', fn ($q) => $q->whereIn('department_id', $deptIds))
                ->count();
        }

        $todaySubstitutions = SubstitutionDuty::where('substitute_employee_id', $user->id)
            ->whereDate('leave_date', $todayDate)
            ->count();

        $unreadNotices = 0;
        try {
            $visibleNoticeIds = Notice::query()
                ->where(function ($q) use ($todayDate) {
                    $q->whereNull('expires_at')->orWhereDate('expires_at', '>=', $todayDate);
                })
                ->where(function ($q) use ($user) {
                    $q->whereNull('target_department_id')
                        ->orWhere('target_department_id', $user->department_id);
                })
                ->where(function ($q) use ($user) {
                    $q->whereNull('target_role')
                        ->orWhere('target_role', 'all')
                        ->orWhere('target_role', $user->role);
                })
                ->pluck('id');

            if ($visibleNoticeIds->isNotEmpty()) {
                $readIds = NoticeRead::where('employee_id', $user->id)
                    ->whereIn('notice_id', $visibleNoticeIds)
                    ->pluck('notice_id');
                $unreadNotices = $visibleNoticeIds->diff($readIds)->count();
            }
        } catch (\Throwable) {
            $unreadNotices = 0;
        }

        return response()->json([
            'success' => true,
            'data' => [
                'date' => $todayDate,
                'day_of_week' => $todayIso,
                'stats' => [
                    'today_classes_count' => $todayClasses->count(),
                    'today_substitutions_count' => $todaySubstitutions,
                    'my_pending_leaves_count' => $myPendingLeaves,
                    'pending_approvals_count' => $pendingApprovals,
                    'unread_notices_count' => $unreadNotices,
                    'unread_notifications_count' => NotificationService::unreadCount((int) $user->id),
                ],
                'today_classes' => $todayClasses,
                'synced_at' => now()->toIso8601String(),
            ],
        ]);
    }
}
