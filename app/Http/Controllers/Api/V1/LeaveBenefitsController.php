<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Compensation;
use App\Models\EarnedLeaveCredit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LeaveBenefitsController extends Controller
{
    public function compensations(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Compensation::query()
            ->with([
                'substituteEmployee:id,name',
                'originalEmployee:id,name',
                'class:id,name',
                'subject:id,name,code',
            ])
            ->orderByDesc('leave_date')
            ->orderByDesc('id');

        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal())) {
            $query->where(function ($q) use ($user) {
                $q->where('substitute_employee_id', $user->id)
                    ->orWhere('original_employee_id', $user->id);
            });
        }

        $items = $query->limit(50)->get()->map(fn (Compensation $c) => [
            'id' => $c->id,
            'leave_date' => $c->leave_date?->toDateString(),
            'compensation_date' => $c->compensation_date?->toDateString(),
            'period_no' => (int) ($c->period_no ?? 0),
            'compensation_period' => $c->compensation_period,
            'status' => $c->status,
            'class_name' => $c->class?->name,
            'subject_name' => $c->subject?->name,
            'substitute_name' => $c->substituteEmployee?->name,
            'original_name' => $c->originalEmployee?->name,
        ])->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function earnedLeaves(Request $request): JsonResponse
    {
        $user = $request->user();
        $items = EarnedLeaveCredit::query()
            ->where('employee_id', $user->id)
            ->orderByDesc('credit_date')
            ->limit(50)
            ->get()
            ->map(fn (EarnedLeaveCredit $el) => [
                'id' => $el->id,
                'credit_date' => $el->credit_date?->toDateString(),
                'consecutive_days' => (int) $el->consecutive_days,
            ])
            ->values();

        return response()->json([
            'success' => true,
            'data' => [
                'limit' => (int) $user->earned_leave_limit,
                'availed' => (int) $user->earned_leave_availed,
                'credits' => $items,
            ],
        ]);
    }
}
