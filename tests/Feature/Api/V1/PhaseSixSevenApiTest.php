<?php

namespace Tests\Feature\Api\V1;

use App\Models\Department;
use App\Models\DeviceToken;
use App\Models\Employee;
use App\Models\Notice;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PhaseSixSevenApiTest extends TestCase
{
    use RefreshDatabase;

    private function makeDept(string $code = 'CS', string $name = 'Computer Science'): Department
    {
        return Department::create([
            'code' => $code,
            'name' => $name,
            'staff_count' => 10,
        ]);
    }

    private function makeEmployee(Department $dept, string $role = 'staff', array $overrides = []): Employee
    {
        return Employee::create(array_merge([
            'emp_id' => 'EMP_' . strtoupper(substr(uniqid(), -6)),
            'department_id' => $dept->id,
            'name' => 'Test ' . ucfirst($role),
            'designation' => 'Assistant Professor',
            'mode' => 'permanent',
            'email' => uniqid('u_') . '@example.com',
            'role' => $role,
            'password' => Hash::make('StrongPass@123'),
            'is_active' => true,
            'must_change_password' => false,
        ], $overrides));
    }

    private function authHeader(Employee $emp): array
    {
        return ['Authorization' => 'Bearer ' . $emp->createToken('Test')->plainTextToken];
    }

    public function test_notice_crud_and_urgent_push_trigger(): void
    {
        Http::fake(['exp.host/*' => Http::response(['data' => [['status' => 'ok']]], 200)]);

        $dept = $this->makeDept();
        $admin = $this->makeEmployee($dept, 'admin');
        $staff = $this->makeEmployee($dept, 'staff');

        DeviceToken::create([
            'employee_id' => $staff->id,
            'token' => 'ExponentPushToken[staff1]',
            'platform' => 'android',
        ]);

        // Staff cannot post notices.
        $this->withHeaders($this->authHeader($staff))
            ->postJson('/api/v1/notices', ['title' => 'Blocked', 'body' => 'Not allowed'])
            ->assertStatus(403);

        $createRes = $this->withHeaders($this->authHeader($admin))
            ->postJson('/api/v1/notices', [
                'title' => 'Urgent Circular',
                'body' => 'College closes early today.',
                'priority' => 'urgent',
            ])
            ->assertStatus(201);

        $noticeId = $createRes->json('data.id');
        Http::assertSent(fn ($req) => str_contains($req->url(), 'exp.host/--/api/v2/push/send'));

        $this->withHeaders($this->authHeader($admin))
            ->putJson("/api/v1/notices/{$noticeId}", [
                'title' => 'Updated Circular',
                'body' => 'Updated body text.',
                'priority' => 'normal',
            ])
            ->assertOk();

        $this->assertSame('Updated Circular', Notice::find($noticeId)->title);

        $this->withHeaders($this->authHeader($admin))
            ->deleteJson("/api/v1/notices/{$noticeId}")
            ->assertOk();

        $this->assertNull(Notice::find($noticeId));
    }

    public function test_booking_and_helpdesk_crud_with_rbac(): void
    {
        $dept = $this->makeDept();
        $admin = $this->makeEmployee($dept, 'admin');
        $staff = $this->makeEmployee($dept, 'staff');

        $bookingRes = $this->withHeaders($this->authHeader($staff))
            ->postJson('/api/v1/admin/bookings', ['purpose' => 'Workshop Hall'])
            ->assertStatus(201);
        $bookingId = $bookingRes->json('data.id');

        $this->withHeaders($this->authHeader($staff))
            ->postJson("/api/v1/admin/bookings/{$bookingId}/status", ['status' => 'approved'])
            ->assertStatus(403);

        $this->withHeaders($this->authHeader($admin))
            ->postJson("/api/v1/admin/bookings/{$bookingId}/status", ['status' => 'approved'])
            ->assertOk()
            ->assertJsonPath('data.status', 'approved');

        $ticketRes = $this->withHeaders($this->authHeader($staff))
            ->postJson('/api/v1/admin/helpdesk', [
                'subject' => 'Projector broken',
                'description' => 'No HDMI signal in Room 204',
            ])
            ->assertStatus(201);
        $ticketId = $ticketRes->json('data.id');

        $this->withHeaders($this->authHeader($staff))
            ->postJson("/api/v1/admin/helpdesk/{$ticketId}/status", ['status' => 'resolved'])
            ->assertStatus(403);

        $this->withHeaders($this->authHeader($admin))
            ->postJson("/api/v1/admin/helpdesk/{$ticketId}/status", ['status' => 'resolved'])
            ->assertOk()
            ->assertJsonPath('data.status', 'resolved');
    }

    public function test_phase_seven_insights_endpoints_respond_ok(): void
    {
        $dept = $this->makeDept();
        $staff = $this->makeEmployee($dept, 'staff');
        $headers = $this->authHeader($staff);

        $this->withHeaders($headers)->getJson('/api/v1/insights/research-fdp')->assertOk();
        $this->withHeaders($headers)->getJson('/api/v1/insights/feedback')->assertOk();
        $this->withHeaders($headers)->getJson('/api/v1/insights/obe')->assertOk();
        $this->withHeaders($headers)->getJson('/api/v1/insights/syllabus-progress')->assertOk();
        $this->withHeaders($headers)
            ->getJson('/api/v1/insights/appraisal')
            ->assertOk()
            ->assertJsonPath('data.emp_id', $staff->emp_id);
    }
}
