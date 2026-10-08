<?php

namespace Tests\Feature\ResourceBooking;

use App\Models\Employee;
use App\Models\Resource;
use App\Models\ResourceUnit;
use App\Models\BookingRequest;
use App\Models\BookingRequestItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Feature tests for the Resource Booking Availability, Conflict Detection, and Allocation Engine.
 *
 * @see \App\Services\AvailabilityService
 * @see \App\Services\ConflictDetectionService
 * @see \App\Services\AllocationService
 */
class AvailabilityConflictAllocationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Create users
        $this->admin = Employee::factory()->create([
            'name' => 'Admin User',
            'emp_id' => 'ADM001',
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->hod = Employee::factory()->create([
            'name' => 'HOD User',
            'emp_id' => 'HOD001',
            'role' => 'hod',
            'is_active' => true,
        ]);

        $this->staff = Employee::factory()->create([
            'name' => 'Staff User',
            'emp_id' => 'STAFF001',
            'role' => 'staff',
            'is_active' => true,
        ]);

        // Create resources
        $this->auditorium = Resource::factory()->create([
            'name' => 'Auditorium',
            'resource_type' => 'auditorium',
            'quantity' => 1,
            'is_active' => true,
        ]);

        $this->smartRoom = Resource::factory()->create([
            'name' => 'Smart Room',
            'resource_type' => 'smart_room',
            'quantity' => 1,
            'is_active' => true,
        ]);

        $this->projectors = Resource::factory()->create([
            'name' => 'Handheld Projectors',
            'resource_type' => 'handheld_projector',
            'quantity' => 3,
            'is_active' => true,
        ]);

        // Create resource units
        $this->auditoriumUnit = ResourceUnit::factory()->create([
            'resource_id' => $this->auditorium->id,
            'unit_number' => 'AUD-01',
            'status' => 'available',
        ]);

        $this->smartRoomUnit = ResourceUnit::factory()->create([
            'resource_id' => $this->smartRoom->id,
            'unit_number' => 'SR-01',
            'status' => 'available',
        ]);

        $this->proj01 = ResourceUnit::factory()->create([
            'resource_id' => $this->projectors->id,
            'unit_number' => 'PROJ-01',
            'status' => 'available',
        ]);

        $this->proj02 = ResourceUnit::factory()->create([
            'resource_id' => $this->projectors->id,
            'unit_number' => 'PROJ-02',
            'status' => 'available',
        ]);

        $this->proj03 = ResourceUnit::factory()->create([
            'resource_id' => $this->projectors->id,
            'unit_number' => 'PROJ-03',
            'status' => 'available',
        ]);
    }

    /** TEST: Availability service correctly identifies available/unavailable units */
    public function test_availability_service_identifies_available_units()
    {
        $service = new \App\Services\AvailabilityService();

        $result = $service->checkAvailability(
            [$this->auditoriumUnit->id, $this->proj01->id],
            '2024-01-15',
            '10:00',
            '12:00'
        );

        $this->assertTrue(in_array($this->auditoriumUnit->id, $result['available']));
        $this->assertTrue(in_array($this->proj01->id, $result['available']));
        $this->assertCount(2, $result['available']);
        $this->assertCount(0, $result['unavailable']);
    }

    /** TEST: Availability service detects unavailable units */
    public function test_availability_service_detects_unavailable_units()
    {
        $service = new \App\Services\AvailabilityService();

        // Mark unit as unavailable
        $this->auditoriumUnit->status = 'unavailable';
        $this->auditoriumUnit->save();

        $result = $service->checkAvailability(
            [$this->auditoriumUnit->id],
            '2024-01-15',
            '10:00',
            '12:00'
        );

        $this->assertCount(0, $result['available']);
        $this->assertContains($this->auditoriumUnit->id, $result['unavailable']);
    }

    /** TEST: Boundary condition - 10:00-12:00 and 12:00-14:00 should NOT be overlap */
    public function test_boundary_condition_no_overlap_at_boundary()
    {
        $service = new \App\Services\AvailabilityService();

        // 10:00-12:00 and 12:00-14:00 on same day should NOT be overlap
        $isOverlap = $service->isOverlap('10:00', '12:00', '12:00', '14:00');

        // This should be false - boundary case, not overlap
        $this->assertFalse($isOverlap, '10:00-12:00 and 12:00-14:00 should NOT be treated as overlap');
    }

    /** TEST: Overlap detection - 10:00-12:00 and 10:30-11:30 DO overlap */
    public function test_overlap_detection_partial_overlap()
    {
        $service = new \App\Services\AvailabilityService();

        // 10:00-12:00 and 10:30-11:30 should overlap
        $isOverlap = $service->isOverlap('10:00', '12:00', '10:30', '11:30');

        $this->assertTrue($isOverlap, '10:00-12:00 and 10:30-11:30 should be treated as overlap');
    }

    /** TEST: Conflict detection service detects time conflicts */
    public function test_conflict_detection_service_time_conflicts()
    {
        // Book the projector for 10:00-12:00 first
        $booking = BookingRequest::factory()->create();
        BookingRequestItem::create([
            'booking_request_id' => $booking->id,
            'resource_unit_id' => $this->proj01->id,
            'booking_start' => '2024-01-15 10:00:00',
            'booking_end' => '2024-01-15 12:00:00',
            'status' => 'allocated',
        ]);

        $conflictService = new \App\Services\ConflictDetectionService();

        $result = $conflictService->detectTimeConflicts(
            [$this->proj01->id, $this->proj02->id, $this->proj03->id],
            '2024-01-15',
            '10:30',
            '11:30'
        );

        // proj01 should have a conflict (already booked)
        $this->assertContains($this->proj01->id, $result['conflicting_units']);
        // proj02 and proj03 should NOT have conflicts
        $this->assertNotContains($this->proj02->id, $result['conflicting_units']);
        $this->assertNotContains($this->proj03->id, $result['conflicting_units']);
    }

    /** TEST: Allocation service allocates units correctly */
    public function test_allocation_service_allocates_units()
    {
        $allocationService = new \App\Services\AllocationService();

        $bookingRequest = BookingRequest::factory()->create([
            'employee_id' => $this->staff->id,
            'purpose' => 'Test booking',
            'status' => 'pending_approval',
        ]);

        $result = $allocationService->allocateUnits(
            $bookingRequest,
            [$this->proj01->id, $this->proj02->id],
            2
        );

        // Should allocate both projectors
        $this->assertContains('PROJ-01', $result['allocated']);
        $this->assertContains('PROJ-02', $result['allocated']);
        $this->assertCount(2, $result['allocated']);
        $this->assertCount(0, $result['unavailable']);
        $this->assertTrue($result['success']);
    }

    /** TEST: Allocation service prevents over-allocation (only 3 projectors exist) */
    public function test_allocation_service_prevents_over_allocation()
    {
        $allocationService = new \App\Services\AllocationService();

        $bookingRequest = BookingRequest::factory()->create([
            'employee_id' => $this->staff->id,
            'purpose' => 'Test over-allocation',
            'status' => 'pending_approval',
        ]);

        // Request 4 projectors but only 3 exist
        $result = $allocationService->allocateUnits(
            $bookingRequest,
            [$this->proj01->id, $this->proj02->id, $this->proj03->id, 99], // 99 is non-existent
            4
        );

        // Should only allocate what's available (3 projectors max)
        $this->assertTrue($result['success']);
        $this->assertLessThanOrEqual(3, count($result['allocated']));

        // Should have some unavailable/already allocated units
        $this->assertGreaterThan(0, count($result['unavailable']));
    }

    /** TEST: Allocation service rechecks availability immediately before allocation */
    public function test_allocation_service_rechecks_availability()
    {
        $allocationService = new \App\Services\AllocationService();

        $bookingRequest = BookingRequest::factory()->create([
            'employee_id' => $this->staff->id,
            'purpose' => 'Test recheck',
            'status' => 'pending_approval',
        ]);

        // Pre-book proj01
        BookingRequestItem::create([
            'booking_request_id' => BookingRequest::factory()->create()->id,
            'resource_unit_id' => $this->proj01->id,
            'booking_start' => '2024-01-15 10:00:00',
            'booking_end' => '2024-01-15 12:00:00',
            'status' => 'allocated',
        ]);

        // Try to allocate proj01 again - should fail since it's now booked
        $result = $allocationService->allocateUnits(
            $bookingRequest,
            [$this->proj01->id], // This unit is now allocated
            1
        );

        // Should not allocate proj01 since it's already booked
        $this->assertEmpty($result['allocated']);
        $this->assertContains('PROJ-01', $result['unavailable']);
        $this->assertFalse($result['success']);
    }

    /** TEST: Quantity-based allocation for projectors */
    public function test_quantity_based_allocation()
    {
        $allocationService = new \App\Services\AllocationService();

        $bookingRequest = BookingRequest::factory()->create([
            'employee_id' => $this->staff->id,
            'purpose' => 'Test quantity allocation',
            'status' => 'pending_approval',
        ]);

        // Request 2 projectors - should allocate PROJ-01 and PROJ-02
        $result = $allocationService->allocateUnits(
            $bookingRequest,
            [$this->proj01->id, $this->proj02->id, $this->proj03->id],
            2
        );

        $this->assertCount(2, $result['allocated']);
        $this->assertContains('PROJ-01', $result['allocated']);
        $this->assertContains('PROJ-02', $result['allocated']);
        $this->assertNotContains('PROJ-03', $result['allocated']);
    }

    /** TEST: Release units on cancellation */
    public function test_release_units_on_cancellation()
    {
        $allocationService = new \App\Services\AllocationService();

        // Create a booking request
        $bookingRequest = BookingRequest::factory()->create([
            'employee_id' => $this->staff->id,
            'purpose' => 'Test cancellation',
            'status' => 'approved',
        ]);

        // Manually create allocated item
        $item = BookingRequestItem::create([
            'booking_request_id' => $bookingRequest->id,
            'resource_unit_id' => $this->proj01->id,
            'booking_start' => '2024-01-15 10:00:00',
            'booking_end' => '2024-01-15 12:00:00',
            'status' => 'allocated',
        ]);

        // Release the units
        $releasedCount = $allocationService->releaseUnits($bookingRequest);

        // Check that the unit is now available again
        $resourceUnit = ResourceUnit::find($this->proj01->id);
        $this->assertEquals('available', $resourceUnit->status);

        // Check that the booking request is cancelled
        $this->assertEquals('cancelled', $bookingRequest->status);
        $this->assertNotNull($bookingRequest->cancelled_at);

        // Check that the item status is released
        $this->assertEquals('released', $item->status);

        // Check released count
        $this->assertEquals(1, $releasedCount);
    }
}