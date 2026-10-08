<?php

namespace App\Http\Controllers\Api;

use App\Models\BookingRequest;
use App\Models\BookingRequestItem;
use App\Models\Resource;
use App\Models\ResourceUnit;
use App\Models\TimetableSlot;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\Rule;

class ResourceAvailabilityApiController extends Controller
{
    /**
     * Check resource availability with timetable integration.
     *
     * @param Request $request
     * @return JsonResponse
     */
    public function check(Request $request): JsonResponse
    {
        $user = Auth::user();

        // Parse parameters
        $resourceType = $request->query('resource_type');
        $date = $request->query('date');
        $startTime = $request->query('start_time');
        $endTime = $request->query('end_time');
        $quantity = $request->integer('quantity', 1);

        if (empty($resourceType) || empty($date) || empty($startTime) || empty($endTime)) {
            return response()->json([
                'success' => false,
                'message' => 'Missing required parameters',
            ], 400);
        }

        // Find the resource type and get its units
        $resource = Resource::where('resource_type', $resourceType)->first();

        if (!$resource) {
            return response()->json([
                'success' => false,
                'message' => "Resource type '$resourceType' not found.",
            ], 404);
        }

        // Get all units for this resource
        $unitIds = $resource->units->pluck('id')->toArray();

        if (empty($unitIds)) {
            return response()->json([
                'success' => false,
                'message' => "No units found for resource type '$resourceType'.",
            ], 404);
        }

        // Check availability using the service
        $service = new \App\Services\AvailabilityService();
        $availability = $service->checkAvailability($unitIds, $date, $startTime, $endTime);

        // Get available unit numbers for the response
        $availableUnits = [];
        $unavailableUnits = [];

        foreach ($unitIds as $unitId) {
            $unit = ResourceUnit::find($unitId);
            if ($unit) {
                if (in_array($unitId, $availability['available'])) {
                    $availableUnits[] = [
                        'unit_id' => $unit->id,
                        'unit_number' => $unit->unit_number,
                        'resource_type' => $unit->resource->resource_type,
                    ];
                } else {
                    $unavailableUnits[] = [
                        'unit_id' => $unit->id,
                        'unit_number' => $unit->unit_number,
                        'reason' => $unit->status ?? 'unknown',
                    ];
                }
            }
        }

        return response()->json([
            'success' => true,
            'data' => [
                'resource_type' => $resourceType,
                'date' => $date,
                'time_slot' => "$startTime - $endTime",
                'quantity_requested' => $quantity,
                'total_units' => $resource->quantity,
                'available_units' => $availableUnits,
                'unavailable_units' => $unavailableUnits,
                'availability_percentage' => $resource->quantity > 0
                    ? round(count($availableUnits) / $resource->quantity * 100)
                    : 0,
            ],
            'metadata' => [
                'checked_at' => now()->toISOString(),
            ],
        ]);
    }

    /**
     * Check timetable conflicts for a resource time slot.
     *
     * @param Request $request
     * @return JsonResponse
     */
    public function checkConflict(Request $request): JsonResponse
    {
        $user = Auth::user();

        $resourceType = $request->query('resource_type');
        $date = $request->query('date');
        $startTime = $request->query('start_time');
        $endTime = $request->query('end_time');

        if (empty($resourceType) || empty($date) || empty($startTime) || empty($endTime)) {
            return response()->json([
                'success' => false,
                'message' => 'Missing required parameters',
            ], 400);
        }

        // Find the resource type and its units
        $resource = Resource::where('resource_type', $resourceType)->first();

        if (!$resource) {
            return response()->json([
                'success' => false,
                'message' => "Resource type '$resourceType' not found.",
            ], 404);
        }

        // Get all units for this resource
        $unitIds = $resource->units->pluck('id')->toArray();

        // Check timetable conflicts for each unit
        $conflictingUnits = [];
        $conflictDetails = [];

        foreach ($unitIds as $unitId) {
            $unit = ResourceUnit::find($unitId);
            if (!$unit) continue;

            // Map datetime to timetable day and period
            $startDt = Carbon::parse($date . ' ' . $startTime);
            $endDt = Carbon::parse($date . ' ' . $endTime);
            $dayOfWeek = $this->dateTimeToTimetableDay($startDt);
            $periodNo = $this->dateTimeToPeriodNo($startDt, $endDt);

            // Check for approved timetable slots occupying this room
            $hasTimetableConflict = TimetableSlot::where('room_no', $unit->unit_number)
                ->where('day_of_week', $dayOfWeek)
                ->where('period_no', $periodNo)
                ->where('status', 'approved')
                ->exists();

            if ($hasTimetableConflict) {
                $conflictingUnits[] = $unitId;
                $conflictDetails[$unitId] = [
                    'type' => 'timetable_conflict',
                    'message' => "Resource unit {$unit->unit_number} is occupied by a timetable session during this time.",
                    'day_of_week' => $dayOfWeek,
                    'period_no' => $periodNo,
                ];
            }
        }

        $hasAnyConflict = !empty($conflictingUnits);

        return response()->json([
            'success' => true,
            'data' => [
                'resource_type' => $resourceType,
                'date' => $date,
                'time_slot' => "$startTime - $endTime",
                'has_conflict' => $hasAnyConflict,
                'conflicting_units' => count($conflictingUnits),
                'conflict_details' => $conflictDetails,
                'all_units_available' => count($conflictingUnits) === 0,
            ],
            'metadata' => [
                'checked_at' => now()->toISOString(),
            ],
        ]);
    }

    /**
     * Get resource calendar data with timetable integration.
     *
     * @param Request $request
     * @return JsonResponse
     */
    public function calendar(Request $request): JsonResponse
    {
        $user = Auth::user();

        $resourceType = $request->query('resource_type');

        if (empty($resourceType)) {
            return response()->json([
                'success' => false,
                'message' => 'Missing required parameter: resource_type',
            ], 400);
        }

        // Find the resource type
        $resource = Resource::where('resource_type', $resourceType)->first();

        if (!$resource) {
            return response()->json([
                'success' => false,
                'message' => "Resource type '$resourceType' not found.",
            ], 404);
        }

        // Get all units for this resource
        $units = $resource->units()->get();

        // Build calendar data for a date range (e.g., next 30 days)
        // For simplicity, we'll generate data for the next 7 days
        $calendarData = [];
        $today = Carbon::today();

        for ($i = 0; $i < 7; $i++) {
            $currentDate = $today->copy()->addDays($i);
            $dateString = $currentDate->format('Y-m-d');

            $availableCount = 0;
            $totalUnits = $resource->quantity;

            foreach ($units as $unit) {
                // Check if unit is available on this date/time
                // We'll check typical class hours (08:00-12:00 and 13:00-17:00)
                $isOccupied = false;

                // Check typical morning period (periods 1-4: 08:00-12:00)
                for ($period = 1; $period <= 4; $period++) {
                    $hasTimetableSlot = TimetableSlot::where('room_no', $unit->unit_number)
                        ->where('day_of_week', $currentDate->format('N'))
                        ->where('period_no', $period)
                        ->where('status', 'approved')
                        ->exists();

                    if ($hasTimetableSlot) {
                        $isOccupied = true;
                        break;
                    }
                }

                // Check typical afternoon period (period 5: 13:00-14:00)
                if (!$isOccupied) {
                    $hasTimetableSlot = TimetableSlot::where('room_no', $unit->unit_number)
                        ->where('day_of_week', $currentDate->format('N'))
                        ->where('period_no', 5)
                        ->where('status', 'approved')
                        ->exists();

                    if ($hasTimetableSlot) {
                        $isOccupied = true;
                    }
                }

                if (!$isOccupied) {
                    $availableCount++;
                }
            }

            $calendarData[$dateString] = [
                'date' => $dateString,
                'day_name' => $currentDate->format('l'),
                'available_units' => $availableCount,
                'total_units' => $totalUnits,
                'availability_percentage' => $totalUnits > 0
                    ? round($availableCount / $totalUnits * 100)
                    : 0,
                'is_weekend' => in_array($currentDate->format('N'), [6, 7]), // Sat=6, Sun=7
            ];
        }

        return response()->json([
            'success' => true,
            'data' => [
                'resource_type' => $resourceType,
                'resource_name' => $resource->name,
                'total_units' => $resource->quantity,
                'calendar' => $calendarData,
            ],
            'metadata' => [
                'generated_at' => now()->toISOString(),
            ],
        ]);
    }

    /**
     * Convert a Carbon date to timetable day_of_week (1=Monday to 6=Saturday).
     *
     * @param Carbon $dt
     * @return int
     */
    private function dateTimeToTimetableDay(Carbon $dt): int
    {
        // PHP's format('N') returns 1=Monday to 7=Sunday
        // We need 1=Monday to 6=Saturday, and we'll map Sunday to 0 or handle it
        $phpDay = (int) $dt->format('N'); // 1=Mon to 7=Sun

        // Map: 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat, 7=Sun
        // Timetable uses 1=Mon to 6=Sat, and we'll treat Sun as 0 (closed)
        if ($phpDay >= 1 && $phpDay <= 6) {
            return $phpDay;
        }

        // Sunday - return 0 (indicates no timetable sessions / weekend)
        return 0;
    }

    /**
     * Convert datetime to timetable period_no.
     *
     * @param Carbon $startDt
     * @param Carbon $endDt
     * @return int
     */
    private function dateTimeToPeriodNo(Carbon $startDt, Carbon $endDt): int
    {
        // Map hour to period (5-period day: 08:00-13:00)
        // Period 1: 08:00-09:00, Period 2: 09:00-10:00, Period 3: 10:00-11:00
        // Period 4: 11:00-12:00, Period 5: 12:00-13:00
        $hour = (int) $startDt->format('H');
        $minute = (int) $startDt->format('i');

        if ($hour >= 8 && $hour < 13) {
            return $hour - 8 + 1; // 8->1, 9->2, 10->3, 11->4, 12->5
        }

        // If outside range, default to period 1 (morning) or period 5 (afternoon)
        if ($hour < 8) {
            return 1;
        }
        return 5;
    }
}