<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\BiometricAttendance;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttendanceController extends Controller
{
    public function my(Request $request): JsonResponse
    {
        $user = $request->user();
        $month = (string) $request->query('month', now()->format('Y-m'));

        if (! preg_match('/^\d{4}-\d{2}$/', $month)) {
            $month = now()->format('Y-m');
        }

        $start = $month . '-01';
        $end = date('Y-m-t', strtotime($start));

        $records = BiometricAttendance::query()
            ->where('employee_id', $user->id)
            ->whereBetween('attendance_date', [$start, $end])
            ->orderByDesc('attendance_date')
            ->get()
            ->map(fn (BiometricAttendance $row) => [
                'id' => $row->id,
                'attendance_date' => $row->attendance_date?->toDateString(),
                'check_in' => $row->check_in,
                'check_out' => $row->check_out,
            ])
            ->values();

        return response()->json([
            'success' => true,
            'data' => [
                'month' => $month,
                'total_days' => $records->count(),
                'records' => $records,
            ],
        ]);
    }
}
