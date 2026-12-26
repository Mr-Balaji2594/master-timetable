<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\TimetableSlot;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TimetableController extends Controller
{
    public function my(Request $request): JsonResponse
    {
        $user = $request->user();
        $scope = (string) $request->query('scope', 'my');
        $day = $request->query('day_of_week');

        $query = TimetableSlot::query()
            ->forActiveSemester()
            ->with([
                'schoolClass:id,name,department_id',
                'subject:id,name,code',
                'employee:id,emp_id,name',
            ])
            ->orderBy('day_of_week')
            ->orderBy('period_no');

        if ($scope === 'department' && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->actsAsHOD())) {
            $deptIds = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal()
                ? array_filter([(int) $request->query('department_id')])
                : $user->managedDepartmentIds();

            if (! empty($deptIds)) {
                $query->whereHas('schoolClass', fn ($q) => $q->whereIn('department_id', $deptIds));
            }
        } else {
            $query->where('employee_id', $user->id);
        }

        if ($day !== null && is_numeric($day)) {
            $query->where('day_of_week', (int) $day);
        }

        $slots = $query->get()->map(fn (TimetableSlot $slot) => [
            'id' => $slot->id,
            'day_of_week' => (int) $slot->day_of_week,
            'period_no' => (int) $slot->period_no,
            'room_no' => $slot->room_no,
            'semester' => $slot->semester,
            'status' => $slot->status,
            'is_split' => (bool) $slot->is_split,
            'class_id' => $slot->class_id,
            'class_name' => $slot->schoolClass?->name,
            'subject_id' => $slot->subject_id,
            'subject_name' => $slot->subject?->name,
            'subject_code' => $slot->subject?->code,
            'employee_id' => $slot->employee_id,
            'employee_name' => $slot->employee?->name,
        ])->values();

        $payload = [
            'scope' => $scope,
            'active_semester' => (string) setting('academic_semester', 'Odd'),
            'slots' => $slots,
            'count' => $slots->count(),
            'synced_at' => now()->toIso8601String(),
        ];

        $etag = '"' . md5(json_encode($slots)) . '"';
        if ($request->header('If-None-Match') === $etag) {
            return response()->json(null, 304, ['ETag' => $etag]);
        }

        return response()->json([
            'success' => true,
            'data' => $payload,
        ])->header('ETag', $etag);
    }

    public function approveHod(Request $request, TimetableSlot $slot): JsonResponse
    {
        $user = $request->user();
        $slot->loadMissing('schoolClass:id,department_id');

        if (! ($user->isAdmin() || $user->isPrincipal() || ($user->actsAsHOD() && $user->managesDepartment($slot->schoolClass?->department_id)))) {
            return response()->json(['success' => false, 'message' => 'Not authorized for HOD approval.'], 403);
        }

        $slot->forceFill([
            'status' => 'hod_approved',
            'hod_approved_by' => $user->id,
            'hod_approved_at' => now(),
        ])->save();

        audit_log('timetable_approve_hod_mobile', "HOD approved slot #{$slot->id}");

        return response()->json(['success' => true, 'message' => 'Slot approved by HOD.', 'data' => ['id' => $slot->id, 'status' => $slot->status]]);
    }

    public function approvePrincipal(Request $request, TimetableSlot $slot): JsonResponse
    {
        $user = $request->user();
        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal())) {
            return response()->json(['success' => false, 'message' => 'Not authorized for Principal approval.'], 403);
        }

        $slot->forceFill([
            'status' => 'approved',
            'principal_approved_by' => $user->id,
            'principal_approved_at' => now(),
        ])->save();

        audit_log('timetable_approve_principal_mobile', "Principal approved slot #{$slot->id}");

        return response()->json(['success' => true, 'message' => 'Slot approved.', 'data' => ['id' => $slot->id, 'status' => $slot->status]]);
    }

    public function reject(Request $request, TimetableSlot $slot): JsonResponse
    {
        $user = $request->user();
        $slot->loadMissing('schoolClass:id,department_id');

        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || ($user->actsAsHOD() && $user->managesDepartment($slot->schoolClass?->department_id)))) {
            return response()->json(['success' => false, 'message' => 'Not authorized to reject this slot.'], 403);
        }

        $slot->forceFill(['status' => 'rejected'])->save();
        audit_log('timetable_reject_mobile', "Rejected slot #{$slot->id}");

        return response()->json(['success' => true, 'message' => 'Slot rejected.', 'data' => ['id' => $slot->id, 'status' => $slot->status]]);
    }
}
