<?php

namespace Tests\Feature\ResourceBooking;

use App\Models\BookingRequest;
use App\Models\BookingRequestItem;
use App\Models\Resource;
use App\Models\ResourceUnit;
use App\Services\AvailabilityService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AvailabilityConflictAllocationTest extends TestCase
{
    use RefreshDatabase;

    private AvailabilityService $service;

    private Resource $projectors;

    private ResourceUnit $proj01;

    private ResourceUnit $proj02;

    protected function setUp(): void
    {
        parent::setUp();

        $this->service = new AvailabilityService();
        $this->projectors = Resource::factory()->create([
            'resource_type' => 'handheld_projector',
            'quantity' => 3,
        ]);

        $this->proj01 = ResourceUnit::factory()->create([
            'resource_id' => $this->projectors->id,
            'unit_number' => 'PROJ-01',
        ]);
        $this->proj02 = ResourceUnit::factory()->create([
            'resource_id' => $this->projectors->id,
            'unit_number' => 'PROJ-02',
        ]);
        ResourceUnit::factory()->create([
            'resource_id' => $this->projectors->id,
            'unit_number' => 'PROJ-03',
        ]);
    }

    public function test_availability_service_identifies_available_units(): void
    {
        $result = $this->service->checkAvailability(
            [$this->proj01->id, $this->proj02->id],
            '2024-01-15',
            '10:00',
            '12:00'
        );

        $this->assertContains($this->proj01->id, $result['available']);
        $this->assertContains($this->proj02->id, $result['available']);
        $this->assertCount(2, $result['available']);
        $this->assertCount(0, $result['unavailable']);
    }

    public function test_availability_service_detects_unavailable_units(): void
    {
        $this->proj01->update(['status' => 'unavailable']);

        $result = $this->service->checkAvailability(
            [$this->proj01->id],
            '2024-01-15',
            '10:00',
            '12:00'
        );

        $this->assertCount(0, $result['available']);
        $this->assertContains($this->proj01->id, $result['unavailable']);
    }

    public function test_missing_units_are_reported_as_unavailable(): void
    {
        $result = $this->service->checkAvailability(
            [999999],
            '2024-01-15',
            '10:00',
            '12:00'
        );

        $this->assertCount(0, $result['available']);
        $this->assertSame([999999], $result['unavailable']);
    }

    public function test_overlapping_booking_makes_unit_unavailable(): void
    {
        $this->allocate($this->proj01, '2024-01-15 10:00:00', '2024-01-15 12:00:00');

        $result = $this->service->checkAvailability(
            [$this->proj01->id],
            '2024-01-15',
            '10:30',
            '11:30'
        );

        $this->assertContains($this->proj01->id, $result['unavailable']);
    }

    public function test_adjacent_booking_does_not_block_the_next_slot(): void
    {
        $this->allocate($this->proj01, '2024-01-15 10:00:00', '2024-01-15 12:00:00');

        $result = $this->service->checkAvailability(
            [$this->proj01->id],
            '2024-01-15',
            '12:00',
            '14:00'
        );

        $this->assertContains($this->proj01->id, $result['available']);
    }

    public function test_get_available_units_respects_quantity_and_status(): void
    {
        $this->proj01->update(['status' => 'booked']);

        $units = $this->service->getAvailableUnits(
            $this->projectors,
            '2024-01-15',
            '10:00',
            '12:00',
            2
        );

        $this->assertCount(2, $units);
        $this->assertNotContains('PROJ-01', $units);
        $this->assertContains('PROJ-02', $units);
    }

    private function allocate(ResourceUnit $unit, string $start, string $end): void
    {
        $booking = BookingRequest::factory()->create();

        BookingRequestItem::create([
            'booking_request_id' => $booking->id,
            'resource_unit_id' => $unit->id,
            'booking_start' => $start,
            'booking_end' => $end,
            'status' => 'allocated',
        ]);
    }
}
