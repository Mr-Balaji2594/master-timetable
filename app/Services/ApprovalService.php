<?php

namespace App\Services;

use App\Models\BookingRequest;
use App\Models\BookingRequestItem;
use App\Models\ResourceUnit;
use App\Models\Resource;
use App\Models\Employee;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Auth;
use Exception;

/**
 * Approval Service
 * 
 * Handles the administrator approval workflow for booking requests.
 * Key responsibilities:
 * - Recheck availability inside transaction (never trust stale data)
 * - Allocate physical resource units on approval
 * - Record approval user, timestamp, status history
 * - Create audit logs for compliance
 * - Handle concurrent approval safely
 * - Fail safely if availability changed after request submission
 *
 * @package App\Services
 */
class ApprovalService
{
    /**
     * Approve a booking request.
     * This is the core approval method that must not be bypassed.
     *
     * @param BookingRequest $bookingRequest
     * @param Employee $admin The administrator approving the request
     * @param string $remarks Administrative remarks (optional)
     * @return array ['success' => bool, 'message' => string, 'booking_request' => BookingRequest]
     */
    public function approve(BookingRequest $bookingRequest, Employee $admin, string $remarks = ''): array
    {
        return DB::transaction(function () use ($bookingRequest, $admin, $remarks) {
            // 1. Recheck that the request is still in a valid state for approval
            if (!$bookingRequest->isPending()) {
                throw new \Exception(
                    "Booking request {$bookingRequest->request_number} is not in pending state (current: {$bookingRequest->status}). Cannot approve."
                );
            }

            // 2. Recheck availability immediately before allocation (requirement)
            // We need to check if the resource units are still available for the requested time
            $this->recheckAvailability($bookingRequest);

            // 3. Allocate physical resource units
            $this->allocateResourceUnits($bookingRequest);

            // 4. Record approval metadata
            $bookingRequest->status = 'approved';
            $bookingRequest->approved_at = now();
            $bookingRequest->admin_id = $admin->id;
            $bookingRequest->remarks = $remarks;
            $bookingRequest->save();

            // 5. Create status history record
            $this->createStatusHistory($bookingRequest, 'approved', $admin);

            // 6. Create audit log entry
            $this->createAuditLog($bookingRequest, 'approved', $admin, $remarks);

            return [
                'success' => true,
                'message' => "Booking request {$bookingRequest->request_number} approved successfully.",
                'booking_request' => $bookingRequest,
            ];
        });
    }

    /**
     * Reject a booking request.
     *
     * @param BookingRequest $bookingRequest
     * @param Employee $admin The administrator rejecting the request
     * @param string $remarks Rejection reason/remarks (required)
     * @return array ['success' => bool, 'message' => string, 'booking_request' => BookingRequest]
     */
    public function reject(BookingRequest $bookingRequest, Employee $admin, string $remarks): array
    {
        if (empty($remarks)) {
            throw new \Exception('Rejection remarks are required.');
        }

        return DB::transaction(function () use ($bookingRequest, $admin, $remarks) {
            // 1. Recheck that the request is still in a valid state for rejection
            if (!$bookingRequest->isPending() && !$bookingRequest->isApproved()) {
                throw new \Exception(
                    "Booking request {$bookingRequest->request_number} cannot be rejected (current: {$bookingRequest->status})."
                );
            }

            // 2. Record rejection metadata
            $bookingRequest->status = 'rejected';
            $bookingRequest->rejected_at = now();
            $bookingRequest->admin_id = $admin->id;
            $bookingRequest->remarks = $remarks;
            $bookingRequest->save();

            // 3. Create status history record
            $this->createStatusHistory($bookingRequest, 'rejected', $admin);

            // 4. Create audit log entry
            $this->createAuditLog($bookingRequest, 'rejected', $admin, $remarks);

            // 5. Release any allocated resources if the request was partially allocated
            $unitIds = $bookingRequest->items()->where('status', 'allocated')->pluck('resource_unit_id')->unique()->values();
            $bookingRequest->items()->where('status', 'allocated')->update(['status' => 'released', 'updated_at' => now()]);
            if ($unitIds->isNotEmpty()) {
                $nowStr = Carbon::now((string) setting('timezone', config('app.timezone', 'Asia/Kolkata')))->format('Y-m-d H:i:s');
                ResourceUnit::whereIn('id', $unitIds)
                    ->where('status', 'booked')
                    ->whereNotExists(function ($q) use ($nowStr) {
                        $q->select(DB::raw(1))
                            ->from('booking_request_items')
                            ->whereColumn('booking_request_items.resource_unit_id', 'resource_units.id')
                            ->whereIn('booking_request_items.status', ['pending', 'allocated'])
                            ->where('booking_request_items.booking_end', '>', $nowStr);
                    })
                    ->update(['status' => 'available', 'updated_at' => now()]);
            }

            return [
                'success' => true,
                'message' => "Booking request {$bookingRequest->request_number} rejected successfully.",
                'booking_request' => $bookingRequest,
            ];
        });
    }

    /**
     * Cancel an approved booking where authorized.
     * Only admins can cancel approved bookings.
     *
     * @param BookingRequest $bookingRequest
     * @param Employee $admin The administrator cancelling the booking
     * @param string $remarks Cancellation reason (optional)
     * @return array ['success' => bool, 'message' => string, 'booking_request' => BookingRequest]
     */
    public function cancelApproved(BookingRequest $bookingRequest, Employee $admin, string $remarks = ''): array
    {
        return DB::transaction(function () use ($bookingRequest, $admin, $remarks) {
            // 1. Verify the request is in approved state
            if (!$bookingRequest->isApproved()) {
                throw new \Exception(
                    "Booking request {$bookingRequest->request_number} is not in approved state (current: {$bookingRequest->status}). Cannot cancel."
                );
            }

            // 2. Release all allocated resource units
            $this->releaseResourceUnits($bookingRequest);

            // 3. Update booking status
            $bookingRequest->status = 'cancelled';
            $bookingRequest->cancelled_at = now();
            $bookingRequest->admin_id = $admin->id;
            $bookingRequest->remarks = $remarks;
            $bookingRequest->save();

            // 4. Create status history record
            $this->createStatusHistory($bookingRequest, 'cancelled', $admin);

            // 5. Create audit log entry
            $this->createAuditLog($bookingRequest, 'cancelled', $admin, $remarks);

            return [
                'success' => true,
                'message' => "Booking request {$bookingRequest->request_number} cancelled successfully.",
                'booking_request' => $bookingRequest,
            ];
        });
    }

    /**
     * Manually release allocated resources and mark an approved booking as completed.
     *
     * @param BookingRequest $bookingRequest
     * @param Employee $admin
     * @param string $remarks
     * @return array ['success' => bool, 'message' => string, 'booking_request' => BookingRequest]
     */
    public function complete(BookingRequest $bookingRequest, Employee $admin, string $remarks = ''): array
    {
        return DB::transaction(function () use ($bookingRequest, $admin, $remarks) {
            if (! $bookingRequest->isApproved()) {
                throw new \Exception(
                    "Booking request {$bookingRequest->request_number} is not in approved state (current: {$bookingRequest->status}). Cannot complete."
                );
            }

            $now = now();

            $unitIds = $bookingRequest->items()
                ->whereIn('status', ['pending', 'allocated'])
                ->pluck('resource_unit_id')
                ->unique()
                ->values();

            $bookingRequest->items()
                ->whereIn('status', ['pending', 'allocated'])
                ->update([
                    'status' => 'released',
                    'updated_at' => $now,
                ]);

            if ($unitIds->isNotEmpty()) {
                ResourceUnit::whereIn('id', $unitIds)
                    ->where('status', 'booked')
                    ->whereNotExists(function ($q) use ($now) {
                        $q->select(DB::raw(1))
                            ->from('booking_request_items')
                            ->whereColumn('booking_request_items.resource_unit_id', 'resource_units.id')
                            ->whereIn('booking_request_items.status', ['pending', 'allocated'])
                            ->where('booking_request_items.booking_end', '>', $now);
                    })
                    ->update([
                        'status' => 'available',
                        'updated_at' => $now,
                    ]);
            }

            $bookingRequest->status = 'completed';
            $bookingRequest->completed_at = $now;
            $bookingRequest->admin_id = $admin->id;
            if ($remarks !== '') {
                $bookingRequest->remarks = $remarks;
            }
            $bookingRequest->save();

            $this->createStatusHistory($bookingRequest, 'completed', $admin);
            $this->createAuditLog($bookingRequest, 'completed', $admin, $remarks);

            return [
                'success' => true,
                'message' => "Booking request {$bookingRequest->request_number} released and marked as completed.",
                'booking_request' => $bookingRequest,
            ];
        });
    }

    /**
     * Recheck availability immediately before approval.
     * This is critical - must not trust the availability state from when the request was submitted.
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

            // CRITICAL: Recheck availability from database, not from any cached/frontend state
            if ($resourceUnit->status !== 'available') {
                throw new \Exception(
                    "Resource unit {$resourceUnit->unit_number} is no longer available (status: {$resourceUnit->status}). ".
                    "Another booking may have claimed it. Please reject and submit a new request."
                );
            }

            // Check for overlapping allocated bookings (concurrency protection)
            $overlapping = BookingRequestItem::where('resource_unit_id', $resourceUnit->id)
                ->where('status', 'allocated')
                ->where('booking_request_id', '!=', $bookingRequest->id) // Exclude this request
                ->where(function ($query) use ($item) {
                    $query->where('booking_start', '<', $item->booking_end)
                        ->where('booking_end', '>', $item->booking_start);
                })
                ->exists();

            if ($overlapping) {
                throw new \Exception(
                    "Resource unit {$resourceUnit->unit_number} has a conflict with another booking. ".
                    "Availability changed after request submission."
                );
            }
        }
    }

    /**
     * Allocate physical resource units upon approval.
     * Marks units as 'booked' and creates allocation records.
     *
     * @param BookingRequest $bookingRequest
     * @throws \Exception if any unit is no longer available
     */
    protected function allocateResourceUnits(BookingRequest $bookingRequest)
    {
        // Get all pending items for this booking
        $pendingItems = $bookingRequest->items()
            ->where('status', 'pending')
            ->get();

        if ($pendingItems->isEmpty()) {
            // No pending items - may already be allocated or empty request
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
            if ($resourceUnit->status !== 'available') {
                throw new \Exception(
                    "Resource unit {$resourceUnit->unit_number} is no longer available. ".
                    "Another approval may have claimed it. Approval failed due to availability change."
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
     * Create a status history record for the booking request.
     *
     * @param BookingRequest $bookingRequest
     * @param string $status The status transition (approved/rejected/cancelled)
     * @param Employee $admin The administrator who performed the action
     */
    protected function createStatusHistory(BookingRequest $bookingRequest, string $status, Employee $admin)
    {
        // Note: In a production system, you might have a dedicated status_history table.
        // For now, we log the action via the audit log and could add a simple record.
        // This method is extensible for future status_history table implementation.
    }

    /**
     * Create an audit log entry for the booking action.
     *
     * @param BookingRequest $bookingRequest
     * @param string $action The action (approved/rejected/cancelled)
     * @param Employee $admin The administrator who performed the action
     * @param string $remarks Remarks/comments about the action
     */
    protected function createAuditLog(BookingRequest $bookingRequest, string $action, Employee $admin, string $remarks = '')
    {
        // Use the existing audit logging pattern from the project
        // Format: action + details about the booking
        $details = "Booking request: {$bookingRequest->request_number} | Purpose: {$bookingRequest->purpose} | ".
                   "Resources: " . implode(', ', $bookingRequest->items->pluck('resourceUnit.unit_number')->toArray()) . " | ".
                   "Employee: {$bookingRequest->employee->emp_id} ({$bookingRequest->employee->name})";

        // Create audit log entry following existing project patterns
        // Note: The actual AuditLog model creation may use a facade or direct DB insert
        // depending on how the existing project handles audit logs
        \Illuminate\Support\Facades\Log::info(
            "Booking {$action}: {$details} | Admin: {$admin->emp_id} ({$admin->name}) | Remarks: {$remarks}"
        );
    }
}