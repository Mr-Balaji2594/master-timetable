<?php

namespace App\Services;

use App\Models\BookingRequest;
use App\Models\BookingRequestItem;
use App\Models\ResourceUnit;
use App\Models\Employee;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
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
     * Automatically release overdue booking items, expire overdue pending requests,
     * mark overdue approved requests as completed, and free resource units
     * once their booking_end time has passed.
     */
    public static function releaseExpiredBookings(): int
    {
        $tz = (string) setting('timezone', config('app.timezone', 'Asia/Kolkata'));
        $now = Carbon::now($tz);
        $nowStr = $now->format('Y-m-d H:i:s');
        $releasedUnits = 0;

        DB::transaction(function () use ($now, $nowStr, &$releasedUnits) {
            BookingRequestItem::whereIn('status', ['pending', 'allocated'])
                ->where('booking_end', '<=', $nowStr)
                ->update([
                    'status' => 'released',
                    'updated_at' => $now,
                ]);

            // Expire overdue pending_approval requests whose booking window or expires_at has passed.
            BookingRequest::where('status', 'pending_approval')
                ->where(function ($q) use ($nowStr) {
                    $q->where(function ($inner) use ($nowStr) {
                        $inner->has('items')
                            ->whereDoesntHave('items', fn ($w) => $w->where('booking_end', '>', $nowStr));
                    })->orWhere(function ($inner) use ($nowStr) {
                        $inner->whereNotNull('expires_at')
                            ->where('expires_at', '<=', $nowStr);
                    });
                })
                ->update([
                    'status' => 'expired',
                    'remarks' => DB::raw("COALESCE(NULLIF(remarks, ''), 'Automatically expired — booking date/time passed.')"),
                    'updated_at' => $now,
                ]);

            BookingRequest::where('status', 'approved')
                ->whereDoesntHave('items', fn ($q) => $q->where('booking_end', '>', $nowStr))
                ->update([
                    'status' => 'completed',
                    'completed_at' => $now,
                    'updated_at' => $now,
                ]);

            $releasedUnits = ResourceUnit::where('status', 'booked')
                ->whereNotExists(function ($q) use ($nowStr) {
                    $q->select(DB::raw(1))
                        ->from('booking_request_items')
                        ->whereColumn('booking_request_items.resource_unit_id', 'resource_units.id')
                        ->whereIn('booking_request_items.status', ['pending', 'allocated'])
                        ->where('booking_request_items.booking_end', '>', $nowStr);
                })
                ->update([
                    'status' => 'available',
                    'updated_at' => $now,
                ]);
        });

        return $releasedUnits;
    }

    /**
     * On-demand release with a short 5-second throttle so overdue bookings clear immediately
     * when users open or submit bookings.
     */
    public static function releaseExpiredBookingsIfNeeded(): void
    {
        if (! Cache::add('resource_booking.auto_release', true, 5)) {
            return;
        }

        self::releaseExpiredBookings();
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
        $unitIds = array_values(array_unique(array_map('intval', $resourceIds)));
        if ($unitIds === []) {
            return;
        }

        $startDt = Carbon::parse($date . ' ' . $startTime);
        $endDt = Carbon::parse($date . ' ' . $endTime);

        $conflict = BookingRequestItem::whereIn('resource_unit_id', $unitIds)
            ->whereIn('status', ['pending', 'allocated'])
            ->where('booking_start', '<', $endDt)
            ->where('booking_end', '>', $startDt)
            ->first(['resource_unit_id']);

        if ($conflict) {
            throw new \Exception(
                "Resource unit ID {$conflict->resource_unit_id} has a time conflict with an existing booking for {$date} {$startTime}-{$endTime}"
            );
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
     * Get the period number from a clock time using the configured schedule.
     */
    protected function getPeriodNumber(string $startTime, string $endTime): int
    {
        return app(TimetableScheduleService::class)->periodForTime($startTime);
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