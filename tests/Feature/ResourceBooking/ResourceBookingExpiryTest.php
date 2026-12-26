<?php

namespace Tests\Feature\ResourceBooking;

use App\Models\BookingRequest;
use App\Models\BookingRequestItem;
use App\Models\Department;
use App\Models\Employee;
use App\Models\Resource;
use App\Models\ResourceUnit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ResourceBookingExpiryTest extends TestCase
{
    use RefreshDatabase;

    public function test_overdue_pending_and_approved_bookings_expire_and_release_units_on_page_load(): void
    {
        $dept = Department::create(['code' => 'CS', 'name' => 'Computer Science', 'staff_count' => 5]);
        $staff = Employee::create([
            'emp_id' => 'STF_RB1', 'department_id' => $dept->id, 'name' => 'Staff User',
            'designation' => 'Assistant Professor', 'mode' => 'permanent',
            'email' => 'stf@rb.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $admin = Employee::create([
            'emp_id' => 'ADM_RB1', 'department_id' => $dept->id, 'name' => 'Admin User',
            'designation' => 'Admin', 'mode' => 'permanent',
            'email' => 'adm@rb.test', 'role' => 'admin',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);

        $res = Resource::create([
            'name' => 'Seminar Hall', 'resource_type' => 'auditorium',
            'is_active' => true, 'quantity' => 2,
        ]);
        $unitPending = ResourceUnit::create(['resource_id' => $res->id, 'unit_number' => 'SEMI-1', 'status' => 'booked']);
        $unitApproved = ResourceUnit::create(['resource_id' => $res->id, 'unit_number' => 'SEMI-2', 'status' => 'booked']);

        $tz = (string) setting('timezone', config('app.timezone', 'Asia/Kolkata'));
        $pastStart = now($tz)->subDays(2)->setTime(9, 0)->format('Y-m-d H:i:s');
        $pastEnd = now($tz)->subDays(2)->setTime(10, 0)->format('Y-m-d H:i:s');

        $pending = BookingRequest::create([
            'request_number' => 'BR-TEST-001',
            'employee_id' => $staff->id,
            'department_id' => $dept->id,
            'purpose' => 'Overdue Pending Seminar',
            'status' => 'pending_approval',
            'requested_at' => now($tz)->subDays(3),
        ]);
        $pendingItem = BookingRequestItem::create([
            'booking_request_id' => $pending->id,
            'resource_unit_id' => $unitPending->id,
            'booking_start' => $pastStart,
            'booking_end' => $pastEnd,
            'status' => 'pending',
        ]);

        $approved = BookingRequest::create([
            'request_number' => 'BR-TEST-002',
            'employee_id' => $staff->id,
            'department_id' => $dept->id,
            'purpose' => 'Overdue Approved Seminar',
            'status' => 'approved',
            'requested_at' => now($tz)->subDays(3),
            'approved_at' => now($tz)->subDays(3),
            'admin_id' => $admin->id,
        ]);
        $approvedItem = BookingRequestItem::create([
            'booking_request_id' => $approved->id,
            'resource_unit_id' => $unitApproved->id,
            'booking_start' => $pastStart,
            'booking_end' => $pastEnd,
            'status' => 'allocated',
        ]);

        // Visiting /resource-booking immediately expires overdue pending, completes overdue approved, and frees units
        $this->actingAs($staff)->get('/resource-booking')->assertOk();

        $this->assertSame('expired', $pending->fresh()->status);
        $this->assertSame('released', $pendingItem->fresh()->status);
        $this->assertSame('available', $unitPending->fresh()->status);

        $this->assertSame('completed', $approved->fresh()->status);
        $this->assertNotNull($approved->fresh()->completed_at);
        $this->assertSame('released', $approvedItem->fresh()->status);
        $this->assertSame('available', $unitApproved->fresh()->status);

        // Admin can delete expired requests cleanly
        $this->actingAs($admin)->delete("/resource-booking/{$pending->uuid}")
            ->assertRedirect();
        $this->assertDatabaseMissing('booking_requests', ['id' => $pending->id]);
    }
}
