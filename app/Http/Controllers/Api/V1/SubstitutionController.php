<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\SubstitutionDuty;
use App\Services\ExpoPushService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SubstitutionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $scope = (string) $request->query('scope', 'my');

        $query = SubstitutionDuty::query()
            ->with([
                'originalEmployee:id,emp_id,name,department_id',
                'substituteEmployee:id,emp_id,name,department_id',
                'class:id,name',
                'subject:id,name,code',
            ])
            ->orderByDesc('leave_date')
            ->orderBy('period_no');

        if ($scope === 'all' && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal())) {
            // Full view for leadership
        } elseif ($scope === 'department' && $user->actsAsHOD()) {
            $deptIds = $user->managedDepartmentIds();
            $query->whereHas('originalEmployee', fn ($q) => $q->whereIn('department_id', $deptIds));
        } else {
            $query->where(function ($q) use ($user) {
                $q->where('substitute_employee_id', $user->id)
                    ->orWhere('original_employee_id', $user->id);
            });
        }

        $items = $query->limit(60)->get()->map(fn (SubstitutionDuty $duty) => [
            'id' => $duty->id,
            'leave_date' => $duty->leave_date?->toDateString(),
            'day_of_week' => (int) $duty->day_of_week,
            'period_no' => (int) $duty->period_no,
            'status' => $duty->status,
            'compensation_hours' => (float) ($duty->compensation_hours ?? 0),
            'is_substitute' => (int) $duty->substitute_employee_id === (int) $user->id,
            'original_employee_name' => $duty->originalEmployee?->name,
            'substitute_employee_name' => $duty->substituteEmployee?->name,
            'class_name' => $duty->class?->name,
            'subject_name' => $duty->subject?->name,
            'subject_code' => $duty->subject?->code,
        ])->values();

        return response()->json([
            'success' => true,
            'data' => $items,
        ]);
    }

    public function updateStatus(Request $request, SubstitutionDuty $duty): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'status' => 'required|in:accepted,completed,declined',
        ]);

        $canAct = (int) $duty->substitute_employee_id === (int) $user->id
            || $user->isAdmin()
            || $user->isPrincipal()
            || $user->isVicePrincipal()
            || ($user->actsAsHOD() && $user->managesDepartment($duty->originalEmployee?->department_id));

        if (! $canAct) {
            return response()->json([
                'success' => false,
                'message' => 'You are not authorized to update this substitution duty.',
            ], 403);
        }

        $duty->status = $data['status'];
        $duty->save();

        audit_log('substitution_status_mobile', "Updated substitution #{$duty->id} to {$data['status']}");

        try {
            $notifyId = (int) $user->id === (int) $duty->substitute_employee_id
                ? (int) $duty->original_employee_id
                : (int) $duty->substitute_employee_id;

            if ($notifyId > 0) {
                app(ExpoPushService::class)->sendToEmployees(
                    [$notifyId],
                    'Substitution ' . ucfirst($data['status']),
                    "{$user->name} marked period {$duty->period_no} ({$duty->leave_date?->toDateString()}) as {$data['status']}.",
                    ['type' => 'substitution', 'duty_id' => $duty->id]
                );
            }
        } catch (\Throwable) {
        }

        return response()->json([
            'success' => true,
            'message' => 'Substitution status updated.',
            'data' => [
                'id' => $duty->id,
                'status' => $duty->status,
            ],
        ]);
    }
}
