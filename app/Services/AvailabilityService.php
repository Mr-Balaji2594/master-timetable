<?php

namespace App\Services;

use App\Models\BookingRequest;
use App\Models\BookingRequestItem;
use App\Models\Resource;
use App\Models\ResourceUnit;
use App\Models\TimetableSlot;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Exception;

/**
 * Availability Service
 * 
 * Calculates which resource units are available for given time slots.
 * Integrates with the existing Academic Master Timetable as the source of truth
 * for room/resource occupancy. The timetable takes precedence over resource bookings.
 *
 * @package App\Services
 */
class AvailabilityService
{
    /**
     * Check if resource units are available for the given time slot.
     * Integrates with timetable to check room occupancy.
     *
     * @param array $resourceUnitIds IDs of resource units to check
     * @param string $date Date in Y-m-d format (e.g., '2024-01-15')
     * @param string $startTime Start time in H:i format (e.g., '09:00')
     * @param string $endTime End time in H:i format (e.g., '10:00')
     * @return array Associative array with 'available' and 'unavailable' unit IDs
     */
    public function checkAvailability(array $resourceUnitIds, string $date, string $startTime, string $endTime): array
    {
        if (empty($resourceUnitIds)) {
            return [
                'available' => [],
                'unavailable' => [],
                'total_requested' => 0,
                'available_count' => 0,
            ];
        }

        $startDt = Carbon::parse($date . ' ' . $startTime);
        $endDt = Carbon::parse($date . ' ' . $endTime);

        $units = ResourceUnit::whereIn('id', $resourceUnitIds)
            ->get(['id', 'unit_number', 'status'])
            ->keyBy('id');

        $dayOfWeek = $this->dateTimeToTimetableDay($startDt);
        $periodNo = $this->dateTimeToPeriodNo($startDt, $endDt);

        $timetableOccupied = [];
        if ($dayOfWeek !== null && $periodNo !== null) {
            $unitNumbers = $units->pluck('unit_number')->filter()->unique()->values()->all();
            if (!empty($unitNumbers)) {
                $timetableOccupied = TimetableSlot::whereIn('room_no', $unitNumbers)
                    ->where('day_of_week', $dayOfWeek)
                    ->where('period_no', $periodNo)
                    ->where('status', 'approved')
                    ->pluck('room_no')
                    ->flip()
                    ->all();
            }
        }

        $bookedUnitIds = BookingRequestItem::whereIn('resource_unit_id', $resourceUnitIds)
            ->where('status', 'allocated')
            ->where('booking_start', '<', $endDt)
            ->where('booking_end', '>', $startDt)
            ->pluck('resource_unit_id')
            ->flip()
            ->all();

        $available = [];
        $unavailable = [];

        foreach ($resourceUnitIds as $unitId) {
            $unit = $units->get($unitId);
            $isAvailable = $unit
                && $unit->status === 'available'
                && !isset($timetableOccupied[$unit->unit_number])
                && !isset($bookedUnitIds[$unitId]);

            if ($isAvailable) {
                $available[] = $unitId;
            } else {
                $unavailable[] = $unitId;
            }
        }

        return [
            'available' => $available,
            'unavailable' => $unavailable,
            'total_requested' => count($resourceUnitIds),
            'available_count' => count($available),
        ];
    }

    /**
     * Check if a single resource unit is available for the time slot.
     * Checks both resource unit status AND timetable occupancy.
     *
     * @param int $resourceUnitId
     * @param Carbon $startDt
     * @param Carbon $endDt
     * @return bool True if available, False if unavailable (including timetable conflicts)
     */
    private function isUnitAvailableForSlot(int $resourceUnitId, Carbon $startDt, Carbon $endDt): bool
    {
        // 1. First check the resource unit status in DB (never trust frontend)
        $resourceUnit = ResourceUnit::where('id', $resourceUnitId)
            ->lockForUpdate()
            ->first();

        if (!$resourceUnit) {
            return false;
        }

        // Check resource unit status
        if ($resourceUnit->status !== 'available') {
            return false;
        }

        // 2. Check timetable occupancy (the "source of truth" for room/resource usage)
        // Map the datetime to timetable's day_of_week and period_no
        $dayOfWeek = $this->dateTimeToTimetableDay($startDt);
        $periodNo = $this->dateTimeToPeriodNo($startDt, $endDt);

        if ($dayOfWeek !== null && $periodNo !== null) {
            $hasTimetableConflict = TimetableSlot::where('room_no', $resourceUnit->unit_number)
                ->where('day_of_week', $dayOfWeek)
                ->where('period_no', $periodNo)
                ->where('status', 'approved') // Only consider approved slots as occupying the room
                ->exists();

            if ($hasTimetableConflict) {
                // Resource unit has a timetable slot - it's occupied
                // We still return false, but log the conflict type
                Log::warning(
                    "Resource unit {$resourceUnit->unit_number} has timetable conflict for $date $startTime-$endTime. ".
                    "Timetable slot occupies this room during this period."
                );
                return false;
            }
        }

        // 3. Check for overlapping bookings in booking_request_items
        // Using the overlap formula: new_start < existing_end AND new_end > existing_start
        $hasConflict = BookingRequestItem::where('resource_unit_id', $resourceUnitId)
            ->where('status', 'allocated')
            ->where(function ($query) use ($startDt, $endDt) {
                $query->where('booking_start', '<', $endDt)
                    ->where('booking_end', '>', $startDt);
            })
            ->exists();

        if ($hasConflict) {
            return false;
        }

        // 4. Check if unit is marked as unavailable or under maintenance
        if ($resourceUnit->status === 'unavailable' || $resourceUnit->status === 'maintenance') {
            return false;
        }

        return true;
    }

    /**
     * Convert a Carbon date to timetable day_of_week (1=Monday to 6=Saturday).
     * PHP: Monday=1, Tuesday=2, ..., Sunday=0
     * Timetable: 1=Monday to 6=Saturday, Sunday=0 (or 7)
     *
     * @param Carbon $dt
     * @return int|null
     */
    private function dateTimeToTimetableDay(Carbon $dt): ?int
    {
        // PHP's format('N') returns 1=Monday to 7=Sunday
        // We need 1=Monday to 6=Saturday, and Sunday = 0 (or treat as closed day)
        $phpDay = (int) $dt->format('N'); // 1=Mon to 7=Sun

        if ($phpDay >= 1 && $phpDay <= 6) {
            return $phpDay; // Mon-Sat
        }

        // Sunday - treat as day 0 (no timetable sessions)
        return 0;
    }

    /**
     * Convert datetime to timetable period_no using the configured schedule
     * (periods per day, first period start time and period length).
     */
    private function dateTimeToPeriodNo(Carbon $startDt, Carbon $endDt): ?int
    {
        return app(TimetableScheduleService::class)->periodFor($startDt);
    }

    /**
     * Recheck availability immediately before allocation.
     *
     * @param BookingRequest $bookingRequest
     * @throws \Exception if availability has changed
     */
    protected function recheckAvailability(BookingRequest $bookingRequest)
    {
        // Get all allocated items for this booking
        $allocatedItems = $bookingRequest->items()
            ->where('status', 'allocated')
            ->get();

        foreach ($allocatedItems as $item) {
            $resourceUnit = ResourceUnit::find($item->resource_unit_id);

            if (!$resourceUnit) {
                throw new \Exception(
                    "Resource unit ID {$item->resource_unit_id} not found. Allocation invalid."
                );
            }

            // CRITICAL: Recheck availability from database (including timetable)
            if (!$this->isUnitAvailableForSlot(
                $resourceUnit->id,
                Carbon::parse($item->booking_start),
                Carbon::parse($item->booking_end)
            )) {
                throw new \Exception(
                    "Resource unit {$resourceUnit->unit_number} is no longer available. ".
                    "Timetable or another booking may have claimed it. ".
                    "Approval failed due to availability change."
                );
            }
        }
    }

    /**
     * Allocate physical resource units upon approval.
     * Includes timetable conflict check during allocation.
     *
     * @param BookingRequest $bookingRequest
     * @return array
     * @throws \Exception if any unit is no longer available
     */
    protected function allocateResourceUnits(BookingRequest $bookingRequest)
    {
        // Get all pending items for this booking
        $pendingItems = $bookingRequest->items()
            ->where('status', 'pending')
            ->get();

        if ($pendingItems->isEmpty()) {
            return;
        }

        foreach ($pendingItems as $item) {
            $resourceUnit = ResourceUnit::find($item->resource_unit_id);

            if (!$resourceUnit) {
                throw new \Exception(
                    "Resource unit ID {$item->resource_unit_id} not found for booking {$bookingRequest->request_number}."
                );
            }

            // Recheck availability one more time before marking as booked
            // This includes timetable check
            if (!$this->isUnitAvailableForSlot(
                $resourceUnit->id,
                Carbon::parse($item->booking_start),
                Carbon::parse($item->booking_end)
            )) {
                throw new \Exception(
                    "Resource unit {$resourceUnit->unit_number} is no longer available. ".
                    "Another booking or timetable session may have claimed it. ".
                    "Approval failed due to availability change."
                );
            }

            // Mark unit as booked
            $resourceUnit->status = 'booked';
            $resourceUnit->save();

            // Update item status from 'pending' to 'allocated'
            $item->status = 'allocated';
            $item->save();
        }
    }

    /**
     * Release resource units when cancellation or rejection occurs.
     *
     * @param BookingRequest $bookingRequest
     */
    protected function releaseResourceUnits(BookingRequest $bookingRequest)
    {
        $allocatedItems = $bookingRequest->items()
            ->where('status', 'allocated')
            ->get();

        foreach ($allocatedItems as $item) {
            $resourceUnit = ResourceUnit::find($item->resource_unit_id);

            if ($resourceUnit && $resourceUnit->status === 'booked') {
                $resourceUnit->status = 'available';
                $resourceUnit->save();
            }

            // Update item status to 'released'
            $item->status = 'released';
            $item->save();
        }
    }

    /**
     * Get available resource units from a larger pool, respecting timetable occupancy.
     *
     * @param Resource $resource
     * @param string $date
     * @param string $startTime
     * @param string $endTime
     * @param int $quantity Number of units requested
     * @return array Available unit numbers
     */
    public function getAvailableUnits(Resource $resource, string $date, string $startTime, string $endTime, int $quantity): array
    {
        $startDt = Carbon::parse($date . ' ' . $startTime);
        $endDt = Carbon::parse($date . ' ' . $endTime);

        // Get all units of this resource that are currently available in DB
        $allUnits = $resource->units()
            ->where('status', 'available')
            ->lockForUpdate()
            ->get();

        $availableUnitNumbers = [];

        foreach ($allUnits as $unit) {
            // Double-check no conflicts exist (recheck immediately, including timetable)
            $hasConflict = BookingRequestItem::where('resource_unit_id', $unit->id)
                ->where('status', 'allocated')
                ->where(function ($query) use ($startDt, $endDt) {
                    $query->where('booking_start', '<', $endDt)
                        ->where('booking_end', '>', $startDt);
                })
                ->exists();

            // Also check timetable
            $dayOfWeek = $this->dateTimeToTimetableDay($startDt);
            $periodNo = $this->dateTimeToPeriodNo($startDt, $endDt);

            $timetableConflict = false;
            if ($dayOfWeek !== null && $dayOfWeek !== 0) {
                $timetableConflict = TimetableSlot::where('room_no', $unit->unit_number)
                    ->where('day_of_week', $dayOfWeek)
                    ->where('period_no', $periodNo)
                    ->where('status', 'approved')
                    ->exists();
            }

            if (!$hasConflict && !$timetableConflict) {
                $availableUnitNumbers[] = $unit->unit_number;

                if (count($availableUnitNumbers) >= $quantity) {
                    break;
                }
            }
        }

        return $availableUnitNumbers;
    }
}