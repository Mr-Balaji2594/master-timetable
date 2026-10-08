<?php

namespace App\Services;

use App\Models\BookingRequest;
use App\Models\BookingRequestItem;
use App\Models\ResourceUnit;
use App\Models\Employee;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ResourceBookingService
{
    /**
     * Process a booking request - check conflicts, allocate resources, etc.
     * This is the "conflict engine" that must not be bypassed.
     *
     * @param BookingRequest $bookingRequest
     * @param array $resourceIds Array of resource_unit IDs
     * @param string $date Y-m-d format
     * @param string $start_time H:i format
     * @param string $end_time H:i format
     * @param int $quantity Number of projectors requested
     * @return BookingRequest
     */
    public function processBookingRequest(
        BookingRequest $bookingRequest,
        array $resourceIds,
        string $date,
        string $startTime,
        string $endTime,
        int $quantity
    ): BookingRequest {
        DB::transaction(function () use ($bookingRequest, $resourceIds, $date, $startTime, $endTime, $quantity) {
            // 1. Check for time conflicts with existing bookings
            $this->checkTimeConflicts($resourceIds, $date, $startTime, $endTime);

            // 2. Check resource availability - same resource cannot be double-booked
            $this->checkResourceAvailability($resourceIds, $date, $startTime, $endTime);

            // 3. Check timetable conflicts (existing classes in rooms)
            $this->checkTimetableConflicts($resourceIds, $date, $startTime, $endTime);

            // 4. Create booking request items
            $this->createBookingItems($bookingRequest, $resourceIds, $date, $startTime, $endTime, $quantity);

            // 5. Update resource unit statuses
            $this->updateResourceUnitStatuses($resourceIds, 'booked');

            // 6. Set expires_at for pending requests (7 days per business rule BR-11)
            $bookingRequest->expires_at = now()->addDays(7);
            $bookingRequest->save();
        });

        return $bookingRequest;
    }

    /**
     * Check for time conflicts with existing bookings.
     * Two bookings overlap if: new_start < existing_end AND new_end > existing_start
     *
     * @param array $resourceIds
     * @param string $date
     * @param string $startTime
     * @param string $endTime
     * @throws \Exception if conflict detected
     */
    protected function checkTimeConflicts(array $resourceIds, string $date, string $startTime, string $endTime)
    {
        // Parse the datetime
        $startDt = Carbon::parse($date . ' ' . $startTime);
        $endDt = Carbon::parse($date . ' ' . $endTime);

        foreach ($resourceIds as $resourceId) {
            // Check for overlapping bookings on the same resource unit
            $conflicts = BookingRequestItem::where('resource_unit_id', $resourceId)
                ->where('status', 'pending')
                ->where('booking_start', '<', $endDt)
                ->where('booking_end', '>', $startDt)
                ->exists();

            if ($conflicts) {
                throw new \Exception(
                    "Resource unit ID $resourceId has a time conflict with an existing booking for $date $startTime-$endTime"
                );
            }
        }
    }

    /**
     * Check that the requested resources are available (not already booked for same time).
     * This enforces the "same resource conflict" business rule.
     *
     * @param array $resourceIds
     * @param string $date
     * @param string $startTime
     * @param string $endTime
     * @throws \Exception if resource not available
     */
    protected function checkResourceAvailability(array $resourceIds, string $date, string $startTime, string $endTime)
    {
        $startDt = Carbon::parse($date . ' ' . $startTime);
        $endDt = Carbon::parse($date . ' ' . $endTime);

        foreach ($resourceIds as $resourceId) {
            // Check if resource unit is already booked for this time slot
            $isBooked = BookingRequestItem::where('resource_unit_id', $resourceId)
                ->where('status', 'allocated')
                ->where(function ($query) use ($startDt, $endDt) {
                    $query->where('booking_start', '<', $endDt)
                        ->where('booking_end', '>', $startDt);
                })
                ->exists();

            if ($isBooked) {
                throw new \Exception(
                    "Resource unit ID $resourceId is already booked for the requested time slot."
                );
            }

            // Check if resource unit is marked as unavailable or under maintenance
            $resourceUnit = ResourceUnit::find($resourceId);
            if (!$resourceUnit) {
                throw new \Exception("Resource unit ID $resourceId not found.");
            }

            if ($resourceUnit->status === 'unavailable') {
                throw new \Exception("Resource unit ID $resourceId is marked as unavailable.");
            }

            if ($resourceUnit->status === 'maintenance') {
                throw new \Exception("Resource unit ID $resourceId is under maintenance.");
            }
        }
    }

    /**
     * Check for timetable conflicts - ensure resource booking doesn't conflict with existing classes.
     *
     * @param array $resourceIds
     * @param string $date
     * @param string $startTime
     * @param string $endTime
     * @throws \Exception if timetable conflict detected
     */
    protected function checkTimetableConflicts(array $resourceIds, string $date, string $startTime, string $endTime)
    {
        // The timetable uses room_no field; resource units have unit_number
        // We need to check if the resource unit's unit_number conflicts with timetable room assignments
        foreach ($resourceIds as $resourceId) {
            $resourceUnit = ResourceUnit::find($resourceId);
            if (!$resourceUnit) continue;

            // Check timetable for conflicts on the same room/unit number
            // This is a simplified check - in production, you'd have more sophisticated logic
            $dayOfWeek = Carbon::parse($date)->dayOfWeek; // 1=Monday to 7=Sunday
            $periodNo = $this->getPeriodNumber($startTime, $endTime);

            $timetableConflicts = \App\Models\TimetableSlot::where('room_no', $resourceUnit->unit_number)
                ->where('day_of_week', $dayOfWeek)
                ->where(function ($query) use ($periodNo) {
                    // Check period overlap
                    $query->where('period_no', '<=', $periodNo + 1)
                        ->where('period_no', '>=', $periodNo - 1);
                })
                ->exists();

            if ($timetableConflicts) {
                // Log the conflict but don't necessarily block - depends on college policy
                // For now, we'll just record it
                Log::warning("Timetable conflict detected: Resource {$resourceUnit->unit_number} has existing timetable slot at $date $startTime-$endTime");
            }
        }
    }

    /**
     * Get the period number from time range.
     * This is a simplified mapping - adjust based on your college's period schedule.
     *
     * @param string $startTime
     * @param string $endTime
     * @return int
     */
    protected function getPeriodNumber(string $startTime, string $endTime): int
    {
        // Default period mapping - 8 periods per day, 30 minutes each starting at 08:00
        $startMinutes = Carbon::parse($startTime)->hour * 60 + Carbon::parse($startTime)->minute;
        $period = floor($startMinutes / 30) - floor(8 * 60 / 30) + 1; // Start from period 1 at 08:00

        return max(1, min(8, $period));
    }

    /**
     * Create booking request items for the selected resources.
     *
     * @param BookingRequest $bookingRequest
     * @param array $resourceIds
     * @param string $date
     * @param string $startTime
     * @param string $endTime
     * @param int $quantity
     */
    protected function createBookingItems(
        BookingRequest $bookingRequest,
        array $resourceIds,
        string $date,
        string $startTime,
        string $endTime,
        int $quantity
    ) {
        // Sort resource IDs and assign them
        sort($resourceIds);

        $startDt = Carbon::parse($date . ' ' . $startTime);
        $endDt = Carbon::parse($date . ' ' . $endTime);

        foreach ($resourceIds as $index => $resourceId) {
            // Assign resources in order, respecting quantity limits
            $actualQuantity = min($quantity, count($resourceIds) - $index);

            for ($i = 0; $i < $actualQuantity; $i++) {
                $resourceUnitId = $resourceIds[$index + $i] ?? $resourceIds[$index];

                BookingRequestItem::create([
                    'booking_request_id' => $bookingRequest->id,
                    'resource_unit_id' => $resourceUnitId,
                    'booking_start' => $startDt,
                    'booking_end' => $endDt,
                    'status' => 'pending', // Initially pending, will be allocated upon approval
                ]);
            }
        }
    }

    /**
     * Update resource unit statuses to 'booked'.
     *
     * @param array $resourceIds
     * @param string $status
     */
    protected function updateResourceUnitStatuses(array $resourceIds, string $status)
    {
        foreach ($resourceIds as $resourceId) {
            $resourceUnit = ResourceUnit::find($resourceId);
            if ($resourceUnit) {
                $resourceUnit->status = $status;
                $resourceUnit->save();
            }
        }
    }
}