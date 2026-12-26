<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CalendarController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $month = (string) $request->query('month', now()->format('Y-m'));

        if (! preg_match('/^\d{4}-\d{2}$/', $month)) {
            $month = now()->format('Y-m');
        }

        $start = $month . '-01';
        $end = date('Y-m-t', strtotime($start));

        try {
            $days = AcademicCalendar::query()
                ->whereBetween('calendar_date', [$start, $end])
                ->orderBy('calendar_date')
                ->get()
                ->map(fn (AcademicCalendar $day) => [
                    'calendar_date' => $day->calendar_date?->toDateString(),
                    'is_working_day' => (bool) $day->is_working_day,
                    'day_order' => $day->day_order,
                    'session' => $day->session,
                    'academic_year' => $day->academic_year,
                    'remarks' => $day->remarks,
                ])
                ->values();
        } catch (\Throwable) {
            $days = collect();
        }

        return response()->json([
            'success' => true,
            'data' => [
                'month' => $month,
                'days' => $days,
            ],
        ]);
    }
}
