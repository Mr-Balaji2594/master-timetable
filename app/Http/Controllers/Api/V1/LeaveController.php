<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\LeaveRequest;
use App\Services\ExpoPushService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LeaveController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $scope = (string) $request->query('scope', 'my');

        $query = LeaveRequest::query()
            ->with(['employee:id,emp_id,name,department_id'])
            ->orderByDesc('leave_date')
            ->orderByDesc('id');

        if ($scope === 'approvals' && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal())) {
            $query->whereIn('status', ['pending_hod', 'pending_principal']);
        } elseif ($scope === 'approvals' && $user->actsAsHOD()) {
            $deptIds = $user->managedDepartmentIds();
            $query->where('status', 'pending_hod')
                ->whereHas('employee', fn ($q) => $q->whereIn('department_id', $deptIds));
        } elseif ($scope === 'all' && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal())) {
            // All leaves for executive roles
        } else {
            $query->where('employee_id', $user->id);
        }

        $items = $query->limit(60)->get()->map(fn (LeaveRequest $leave) => [
            'id' => $leave->id,
            'employee_id' => $leave->employee_id,
            'employee_name' => $leave->employee?->name,
            'employee_emp_id' => $leave->employee?->emp_id,
            'department_id' => $leave->employee?->department_id,
            'leave_date' => $leave->leave_date?->toDateString(),
            'due_date' => $leave->due_date?->toDateString(),
            'start_time' => $leave->start_time,
            'due_time' => $leave->due_time,
            'nature' => $leave->nature,
            'days' => (float) ($leave->days ?? 0),
            'reason' => $leave->reason,
            'status' => $leave->status,
            'hod_approved_at' => $leave->hod_approved_at?->toIso8601String(),
            'principal_approved_at' => $leave->principal_approved_at?->toIso8601String(),
        ])->values();

        return response()->json([
            'success' => true,
            'data' => [
                'balance' => $this->balanceFor($user),
                'items' => $items,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'leave_date' => 'required|date',
            'due_date' => 'nullable|date|after_or_equal:leave_date',
            'start_time' => 'nullable|string|max:16',
            'due_time' => 'nullable|string|max:16',
            'nature' => 'required|string|max:40',
            'days' => 'required|numeric|min:0.5|max:60',
            'reason' => 'required|string|max:500',
        ]);

        $initialStatus = ($user->isHOD() || $user->isPrincipal()) ? 'pending_principal' : 'pending_hod';

        $leave = LeaveRequest::create([
            'employee_id' => $user->id,
            'leave_date' => $data['leave_date'],
            'due_date' => $data['due_date'] ?? $data['leave_date'],
            'start_time' => $data['start_time'] ?? null,
            'due_time' => $data['due_time'] ?? null,
            'nature' => $data['nature'],
            'days' => $data['days'],
            'reason' => $data['reason'],
            'status' => $initialStatus,
        ]);

        audit_log('leave_apply_mobile', "Applied leave #{$leave->id} ({$data['nature']}, {$data['days']} day(s))");

        try {
            $approverIds = \App\Models\Employee::query()
                ->where('is_active', true)
                ->where(function ($q) use ($user) {
                    $q->whereIn('role', ['admin', 'principal', 'vice_principal'])
                        ->orWhere(function ($q2) use ($user) {
                            $q2->where('role', 'hod')->where('department_id', $user->department_id);
                        });
                })
                ->where('id', '!=', $user->id)
                ->pluck('id')
                ->all();

            app(ExpoPushService::class)->sendToEmployees(
                $approverIds,
                'New Leave Request',
                "{$user->name} applied for {$data['days']}d {$data['nature']} leave ({$data['leave_date']}).",
                ['type' => 'leave', 'leave_id' => $leave->id]
            );
        } catch (\Throwable) {
            // Push failure must never break API response.
        }

        return response()->json([
            'success' => true,
            'message' => 'Leave request submitted.',
            'data' => [
                'id' => $leave->id,
                'status' => $leave->status,
            ],
        ], 201);
    }

    public function approveHod(Request $request, LeaveRequest $leave): JsonResponse
    {
        $user = $request->user();
        $leave->loadMissing('employee:id,department_id');

        if (! ($user->isAdmin() || $user->isPrincipal() || ($user->actsAsHOD() && $user->managesDepartment($leave->employee?->department_id)))) {
            return response()->json(['success' => false, 'message' => 'Not authorized for HOD approval.'], 403);
        }

        if ($leave->status !== 'pending_hod') {
            return response()->json(['success' => false, 'message' => 'Only pending HOD leave requests can be approved by HOD.'], 422);
        }

        $leave->forceFill([
            'status' => 'pending_principal',
            'hod_approved_by' => $user->id,
            'hod_approved_at' => now(),
        ])->save();

        audit_log('leave_approve_hod_mobile', "HOD approved leave #{$leave->id}");

        try {
            app(ExpoPushService::class)->sendToEmployees(
                [(int) $leave->employee_id],
                'Leave Approved by HOD',
                "Your {$leave->nature} leave ({$leave->leave_date?->toDateString()}) was approved by HOD.",
                ['type' => 'leave', 'leave_id' => $leave->id]
            );
        } catch (\Throwable) {
        }

        return response()->json([
            'success' => true,
            'message' => 'Leave approved by HOD.',
            'data' => ['id' => $leave->id, 'status' => $leave->status],
        ]);
    }

    public function approvePrincipal(Request $request, LeaveRequest $leave): JsonResponse
    {
        $user = $request->user();
        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal())) {
            return response()->json(['success' => false, 'message' => 'Not authorized for Principal approval.'], 403);
        }

        if (! in_array($leave->status, ['pending_hod', 'pending_principal'], true)) {
            return response()->json(['success' => false, 'message' => 'Leave request is already finalized.'], 422);
        }

        $leave->forceFill([
            'status' => 'approved',
            'principal_approved_by' => $user->id,
            'principal_approved_at' => now(),
        ])->save();

        audit_log('leave_approve_principal_mobile', "Principal approved leave #{$leave->id}");

        try {
            app(ExpoPushService::class)->sendToEmployees(
                [(int) $leave->employee_id],
                'Leave Approved',
                "Your {$leave->nature} leave ({$leave->leave_date?->toDateString()}) has been approved.",
                ['type' => 'leave', 'leave_id' => $leave->id]
            );
        } catch (\Throwable) {
        }

        return response()->json([
            'success' => true,
            'message' => 'Leave approved.',
            'data' => ['id' => $leave->id, 'status' => $leave->status],
        ]);
    }

    public function reject(Request $request, LeaveRequest $leave): JsonResponse
    {
        $user = $request->user();
        $leave->loadMissing('employee:id,department_id');

        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || ($user->actsAsHOD() && $user->managesDepartment($leave->employee?->department_id)))) {
            return response()->json(['success' => false, 'message' => 'Not authorized to reject this leave request.'], 403);
        }

        if (! in_array($leave->status, ['pending_hod', 'pending_principal'], true)) {
            return response()->json(['success' => false, 'message' => 'Leave request is already finalized.'], 422);
        }

        $leave->forceFill(['status' => 'rejected'])->save();
        audit_log('leave_reject_mobile', "Rejected leave #{$leave->id}");

        try {
            app(ExpoPushService::class)->sendToEmployees(
                [(int) $leave->employee_id],
                'Leave Request Rejected',
                "Your {$leave->nature} leave ({$leave->leave_date?->toDateString()}) was rejected.",
                ['type' => 'leave', 'leave_id' => $leave->id]
            );
        } catch (\Throwable) {
        }

        return response()->json([
            'success' => true,
            'message' => 'Leave request rejected.',
            'data' => ['id' => $leave->id, 'status' => $leave->status],
        ]);
    }

    public function update(Request $request, LeaveRequest $leave): JsonResponse
    {
        $user = $request->user();
        if ((int) $leave->employee_id !== (int) $user->id && ! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Not authorized to edit this leave request.'], 403);
        }

        if (! in_array($leave->status, ['pending_hod', 'pending_principal'], true)) {
            return response()->json(['success' => false, 'message' => 'Only pending leave requests can be edited.'], 422);
        }

        $data = $request->validate([
            'leave_date' => 'sometimes|required|date',
            'due_date' => 'nullable|date',
            'start_time' => 'nullable|string|max:16',
            'due_time' => 'nullable|string|max:16',
            'nature' => 'sometimes|required|string|max:40',
            'days' => 'sometimes|required|numeric|min:0.5|max:60',
            'reason' => 'sometimes|required|string|max:500',
        ]);

        $leave->fill($data);
        if (isset($data['leave_date']) && ! isset($data['due_date']) && $leave->due_date && $leave->due_date->toDateString() < $data['leave_date']) {
            $leave->due_date = $data['leave_date'];
        }
        $leave->save();

        audit_log('leave_update_mobile', "Updated leave #{$leave->id}");

        return response()->json([
            'success' => true,
            'message' => 'Leave request updated.',
            'data' => ['id' => $leave->id, 'status' => $leave->status],
        ]);
    }

    public function destroy(Request $request, LeaveRequest $leave): JsonResponse
    {
        $user = $request->user();
        if ((int) $leave->employee_id !== (int) $user->id && ! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Not authorized to cancel this leave request.'], 403);
        }

        if (! $user->isAdmin() && ! in_array($leave->status, ['pending_hod', 'pending_principal'], true)) {
            return response()->json(['success' => false, 'message' => 'Only pending leave requests can be cancelled.'], 422);
        }

        $leaveId = $leave->id;
        $leave->delete();

        audit_log('leave_delete_mobile', "Cancelled leave #{$leaveId}");

        return response()->json([
            'success' => true,
            'message' => 'Leave request cancelled.',
        ]);
    }

    private function balanceFor($user): array
    {
        return [
            'casual' => ['limit' => (int) $user->casual_leave_limit, 'availed' => (float) $user->casual_leave_availed],
            'medical' => ['limit' => (int) $user->medical_leave_limit, 'availed' => (int) $user->medical_leave_availed],
            'onduty' => ['limit' => (int) $user->onduty_leave_limit, 'availed' => (int) $user->onduty_leave_availed],
            'earned' => ['limit' => (int) $user->earned_leave_limit, 'availed' => (int) $user->earned_leave_availed],
            'lop' => ['availed' => (float) $user->loss_of_pay_availed],
        ];
    }
}
