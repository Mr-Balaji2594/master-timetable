<?php

namespace Tests\Feature;

use App\Models\BookingRequest;
use App\Models\Department;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\Resource;
use App\Models\ResourceUnit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class LeaveAndBookingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_booking_request_uses_uuid_in_detail_route(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $admin = Employee::factory()->admin()->create(['department_id' => $dept->id]);
        $staff = Employee::factory()->create(['department_id' => $dept->id]);

        $booking = BookingRequest::create([
            'request_number' => 'ATASC/SHB/2026/12/CS/01',
            'employee_id' => $staff->id,
            'department_id' => $dept->id,
            'purpose' => 'Seminar',
            'status' => 'pending_approval',
            'requested_at' => now(),
        ]);

        $this->assertNotEmpty($booking->uuid);

        $this->actingAs($admin)
            ->get("/resource-booking/{$booking->uuid}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('ResourceBooking/Admin/RequestDetail')
                ->where('bookingRequest.uuid', $booking->uuid)
                ->where('bookingRequest.request_number', 'ATASC/SHB/2026/12/CS/01')
            );
    }

    public function test_bulk_approve_principal_preserves_half_day_leave_days(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $principal = Employee::factory()->principal()->create(['department_id' => $dept->id]);
        $staff = Employee::factory()->create([
            'department_id' => $dept->id,
            'casual_leave_limit' => 12,
            'casual_leave_availed' => 0,
        ]);

        $leave = LeaveRequest::create([
            'employee_id' => $staff->id,
            'leave_date' => now()->toDateString(),
            'due_date' => now()->toDateString(),
            'nature' => 'casual',
            'days' => 0.5,
            'reason' => 'Half day personal',
            'status' => 'pending_principal',
        ]);

        $this->actingAs($principal)
            ->post('/leave/bulk-approve-principal', ['ids' => [$leave->id]])
            ->assertRedirect();

        $this->assertEquals(0.5, (float) $staff->fresh()->casual_leave_availed);
    }

    public function test_leave_prevents_overlapping_pending_requests(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $staff = Employee::factory()->create([
            'department_id' => $dept->id,
            'casual_leave_limit' => 12,
            'casual_leave_availed' => 0,
        ]);

        $date = now()->addDays(2)->toDateString();
        $payload = [
            'leave_date' => $date,
            'due_date' => $date,
            'nature' => 'casual',
            'days' => 1,
            'reason' => 'Family event',
        ];

        $this->actingAs($staff)->post('/leave', $payload)->assertSessionHasNoErrors();
        $this->actingAs($staff)->post('/leave', $payload)->assertSessionHasErrors('leave_date');
    }

    public function test_unhandled_backend_error_never_leaks_exception_or_sql_details(): void
    {
        \Illuminate\Support\Facades\Route::get('/_test-boom', function () {
            throw new \RuntimeException('SECRET_SQL_OR_DB_CREDENTIAL_LEAK');
        });

        $response = $this->get('/_test-boom');
        $response->assertStatus(500);
        $response->assertDontSee('SECRET_SQL_OR_DB_CREDENTIAL_LEAK');
        $response->assertSee('Something went wrong');

        $jsonResponse = $this->getJson('/api/_test-boom-missing');
        $jsonResponse->assertStatus(404);
    }

    public function test_booking_request_edit_and_delete_permissions_by_status(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $staff = Employee::factory()->create(['department_id' => $dept->id]);
        $resource = Resource::factory()->create(['resource_type' => 'auditorium', 'is_active' => true]);
        $unit = ResourceUnit::factory()->create(['resource_id' => $resource->id, 'status' => 'available']);

        $validPayload = [
            'resource_type' => 'auditorium',
            'resource_unit_ids' => [$unit->id],
            'day' => '1',
            'period' => '1',
            'date' => now()->addDays(2)->toDateString(),
            'start_time' => '09:00',
            'end_time' => '09:50',
            'purpose' => 'Updated Seminar',
            'description' => 'Updated desc',
        ];

        // 1. Pending: can edit and delete
        $pending = BookingRequest::create([
            'request_number' => 'ATASC/SHB/2026/12/CS/01',
            'employee_id' => $staff->id,
            'department_id' => $dept->id,
            'purpose' => 'Initial',
            'status' => 'pending_approval',
            'requested_at' => now(),
        ]);
        $this->actingAs($staff)->put("/resource-booking/{$pending->uuid}", $validPayload)->assertRedirect();
        $this->assertDatabaseHas('booking_requests', ['id' => $pending->id, 'purpose' => 'Updated Seminar']);
        $this->actingAs($staff)->delete("/resource-booking/{$pending->uuid}")->assertRedirect();
        $this->assertDatabaseMissing('booking_requests', ['id' => $pending->id]);

        // 2. Approved: cannot edit, cancel, or delete
        $approved = BookingRequest::create([
            'request_number' => 'ATASC/SHB/2026/12/CS/02',
            'employee_id' => $staff->id,
            'department_id' => $dept->id,
            'purpose' => 'Approved Event',
            'status' => 'approved',
            'requested_at' => now(),
        ]);
        $this->actingAs($staff)->put("/resource-booking/{$approved->uuid}", $validPayload)->assertSessionHas('error');
        $this->actingAs($staff)->post("/resource-booking/{$approved->uuid}/cancel")->assertSessionHas('error');
        $this->actingAs($staff)->delete("/resource-booking/{$approved->uuid}")->assertSessionHas('error');
        $this->assertDatabaseHas('booking_requests', ['id' => $approved->id, 'purpose' => 'Approved Event', 'status' => 'approved']);

        // 3. Cancelled: cannot edit, can delete
        $cancelled = BookingRequest::create([
            'request_number' => 'ATASC/SHB/2026/12/CS/03',
            'employee_id' => $staff->id,
            'department_id' => $dept->id,
            'purpose' => 'Cancelled Event',
            'status' => 'cancelled',
            'requested_at' => now(),
        ]);
        $this->actingAs($staff)->put("/resource-booking/{$cancelled->uuid}", $validPayload)->assertSessionHas('error');
        $this->actingAs($staff)->delete("/resource-booking/{$cancelled->uuid}")->assertRedirect();
        $this->assertDatabaseMissing('booking_requests', ['id' => $cancelled->id]);
    }

    public function test_staff_b_gets_conflict_alert_when_unit_is_already_requested_by_staff_a(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $staffA = Employee::factory()->create(['name' => 'Staff A', 'department_id' => $dept->id]);
        $staffB = Employee::factory()->create(['name' => 'Staff B', 'department_id' => $dept->id]);
        $resource = Resource::factory()->create(['resource_type' => 'smart_room', 'is_active' => true]);
        $unit = ResourceUnit::factory()->create(['resource_id' => $resource->id, 'unit_number' => 'SR-101', 'status' => 'available']);

        $date = now()->addDays(2)->toDateString();

        // Staff A books Period I - II (09:00 - 11:00)
        $this->actingAs($staffA)->post('/resource-booking', [
            'resource_type' => 'smart_room',
            'resource_unit_ids' => [$unit->id],
            'day' => '1',
            'period' => '1',
            'period_to' => '2',
            'date' => $date,
            'start_time' => '09:00',
            'end_time' => '11:00',
            'purpose' => 'Workshop',
        ])->assertRedirect();

        // Staff B tries to book overlapping Period II (10:00 - 11:00) on the same unit -> blocked
        $this->actingAs($staffB)->post('/resource-booking', [
            'resource_type' => 'smart_room',
            'resource_unit_ids' => [$unit->id],
            'day' => '1',
            'period' => '2',
            'date' => $date,
            'start_time' => '10:00',
            'end_time' => '11:00',
            'purpose' => 'Guest Lecture',
        ])->assertSessionHasErrors('resource_unit_ids');

        // Staff B books the SAME unit at a DIFFERENT non-overlapping time (11:00 - 12:00) -> allowed
        $this->actingAs($staffB)->post('/resource-booking', [
            'resource_type' => 'smart_room',
            'resource_unit_ids' => [$unit->id],
            'day' => '1',
            'period' => '3',
            'date' => $date,
            'start_time' => '11:00',
            'end_time' => '12:00',
            'purpose' => 'Lab Session',
        ])->assertSessionHasNoErrors()->assertRedirect();

        // Staff B books a DIFFERENT unit at the SAME time (09:00 - 11:00) -> allowed
        $unit2 = ResourceUnit::factory()->create(['resource_id' => $resource->id, 'unit_number' => 'SR-102', 'status' => 'available']);
        $this->actingAs($staffB)->post('/resource-booking', [
            'resource_type' => 'smart_room',
            'resource_unit_ids' => [$unit2->id],
            'day' => '1',
            'period' => '1',
            'period_to' => '2',
            'date' => $date,
            'start_time' => '09:00',
            'end_time' => '11:00',
            'purpose' => 'Seminar',
        ])->assertSessionHasNoErrors()->assertRedirect();
    }

    public function test_resource_booking_allows_period_six_and_period_to_six(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $staff = Employee::factory()->create(['name' => 'Staff VI', 'department_id' => $dept->id]);
        $resource = Resource::factory()->create(['resource_type' => 'smart_room', 'is_active' => true]);
        $unit = ResourceUnit::factory()->create(['resource_id' => $resource->id, 'unit_number' => 'SR-106', 'status' => 'available']);

        $date = now()->addDays(2)->toDateString();

        // Book single Period VI
        $this->actingAs($staff)->post('/resource-booking', [
            'resource_type' => 'smart_room',
            'resource_unit_ids' => [$unit->id],
            'day' => '1',
            'period' => '6',
            'date' => $date,
            'start_time' => '14:00',
            'end_time' => '15:00',
            'purpose' => 'Last Hour Seminar',
        ])->assertSessionHasNoErrors()->assertRedirect();

        // Book combined Period V - VI on a different day
        $date2 = now()->addDays(3)->toDateString();
        $this->actingAs($staff)->post('/resource-booking', [
            'resource_type' => 'smart_room',
            'resource_unit_ids' => [$unit->id],
            'day' => '2',
            'period' => '5',
            'period_to' => '6',
            'date' => $date2,
            'start_time' => '13:00',
            'end_time' => '15:00',
            'purpose' => 'Combined Lab',
        ])->assertSessionHasNoErrors()->assertRedirect();
    }

    public function test_third_permission_in_same_month_auto_converts_to_half_day_leave(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $staff = Employee::factory()->create([
            'department_id' => $dept->id,
            'casual_leave_limit' => 12,
            'casual_leave_availed' => 0,
            'early_permission_limit' => 5,
            'late_permission_limit' => 5,
        ]);

        app(\App\Services\SettingsService::class)->set([
            'leave_entry_window_enabled' => false,
            'monthly_permission_limit' => 2,
            'permission_auto_half_day_enabled' => true,
        ]);

        // Two existing permissions in the same month (one approved, one pending; plus a rejected one that shouldn't count)
        $monthStart = now()->startOfMonth();
        LeaveRequest::create([
            'employee_id' => $staff->id,
            'leave_date' => $monthStart->copy()->addDays(1)->toDateString(),
            'due_date' => $monthStart->copy()->addDays(1)->toDateString(),
            'start_time' => '09:00',
            'due_time' => '10:00',
            'nature' => 'late_permission',
            'days' => 1.0,
            'reason' => 'Late 1',
            'status' => 'approved',
        ]);
        LeaveRequest::create([
            'employee_id' => $staff->id,
            'leave_date' => $monthStart->copy()->addDays(3)->toDateString(),
            'due_date' => $monthStart->copy()->addDays(3)->toDateString(),
            'start_time' => '14:00',
            'due_time' => '15:00',
            'nature' => 'early_permission',
            'days' => 1.0,
            'reason' => 'Early 2',
            'status' => 'pending_hod',
        ]);
        LeaveRequest::create([
            'employee_id' => $staff->id,
            'leave_date' => $monthStart->copy()->addDays(4)->toDateString(),
            'due_date' => $monthStart->copy()->addDays(4)->toDateString(),
            'start_time' => '14:00',
            'due_time' => '15:00',
            'nature' => 'early_permission',
            'days' => 1.0,
            'reason' => 'Rejected should not count',
            'status' => 'rejected',
        ]);

        // 3rd permission in same month -> auto-converted to 0.5 day casual leave
        $thirdDate = $monthStart->copy()->addDays(6)->toDateString();
        $this->actingAs($staff)->post('/leave', [
            'leave_date' => $thirdDate,
            'due_date' => $thirdDate,
            'start_time' => '09:00',
            'due_time' => '10:00',
            'nature' => 'late_permission',
            'days' => 1,
            'reason' => 'Third permission',
        ])->assertSessionHasNoErrors()->assertRedirect();

        $third = LeaveRequest::where('employee_id', $staff->id)
            ->whereDate('leave_date', $thirdDate)
            ->first();
        $this->assertNotNull($third);
        $this->assertSame('casual', $third->nature);
        $this->assertEquals(0.5, (float) $third->days);
        $this->assertNull($third->start_time);
        $this->assertNull($third->due_time);

        // Permission in next month -> remains a permission
        $nextMonthDate = $monthStart->copy()->addMonth()->addDays(2)->toDateString();
        $this->actingAs($staff)->post('/leave', [
            'leave_date' => $nextMonthDate,
            'due_date' => $nextMonthDate,
            'start_time' => '09:00',
            'due_time' => '10:00',
            'nature' => 'late_permission',
            'days' => 1,
            'reason' => 'Next month permission',
        ])->assertSessionHasNoErrors()->assertRedirect();

        $nextMonthLeave = LeaveRequest::where('employee_id', $staff->id)
            ->whereDate('leave_date', $nextMonthDate)
            ->first();
        $this->assertNotNull($nextMonthLeave);
        $this->assertSame('late_permission', $nextMonthLeave->nature);
    }

    public function test_third_permission_is_blocked_when_auto_half_day_is_disabled(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $staff = Employee::factory()->create([
            'department_id' => $dept->id,
            'early_permission_limit' => 5,
            'late_permission_limit' => 5,
        ]);

        app(\App\Services\SettingsService::class)->set([
            'leave_entry_window_enabled' => false,
            'monthly_permission_limit' => 2,
            'permission_auto_half_day_enabled' => false,
        ]);

        $monthStart = now()->startOfMonth();
        LeaveRequest::create([
            'employee_id' => $staff->id,
            'leave_date' => $monthStart->copy()->addDays(1)->toDateString(),
            'due_date' => $monthStart->copy()->addDays(1)->toDateString(),
            'start_time' => '09:00',
            'due_time' => '10:00',
            'nature' => 'late_permission',
            'days' => 1.0,
            'reason' => 'P1',
            'status' => 'approved',
        ]);
        LeaveRequest::create([
            'employee_id' => $staff->id,
            'leave_date' => $monthStart->copy()->addDays(2)->toDateString(),
            'due_date' => $monthStart->copy()->addDays(2)->toDateString(),
            'start_time' => '14:00',
            'due_time' => '15:00',
            'nature' => 'early_permission',
            'days' => 1.0,
            'reason' => 'P2',
            'status' => 'approved',
        ]);

        $thirdDate = $monthStart->copy()->addDays(5)->toDateString();
        $this->actingAs($staff)->post('/leave', [
            'leave_date' => $thirdDate,
            'due_date' => $thirdDate,
            'start_time' => '09:00',
            'due_time' => '10:00',
            'nature' => 'late_permission',
            'days' => 1,
            'reason' => 'P3',
        ])->assertSessionHasErrors('nature');
    }
}
