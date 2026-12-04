<?php

namespace Tests\Feature;

use App\Mail\ResetPasswordMail;
use App\Models\Department;
use App\Models\Employee;
use App\Models\LeaveRequest;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class ForgotPasswordAndDashboardTest extends TestCase
{
    use RefreshDatabase;

    private function makeEmployee(string $role = 'staff', ?string $email = null): Employee
    {
        $dept = Department::firstOrCreate(
            ['code' => 'D01'],
            ['name' => 'Computer Science', 'staff_count' => 10]
        );

        return Employee::create([
            'emp_id' => 'EMP_' . uniqid(),
            'department_id' => $dept->id,
            'name' => 'Test ' . ucfirst($role),
            'designation' => 'Faculty',
            'mode' => 'permanent',
            'email' => $email,
            'role' => $role,
            'password' => Hash::make('OldPass@12345'),
            'is_active' => true,
            'must_change_password' => false,
        ]);
    }

    public function test_forgot_password_sends_reset_email_and_resets_password(): void
    {
        Mail::fake();

        $emp = $this->makeEmployee('staff', 'faculty@example.com');

        $this->get('/forgot-password')->assertStatus(200);

        $this->post('/forgot-password', ['email' => 'faculty@example.com'])
            ->assertRedirect();

        Mail::assertSent(ResetPasswordMail::class, function (ResetPasswordMail $mail) {
            return $mail->hasTo('faculty@example.com');
        });

        $record = DB::table('password_reset_tokens')->where('email', 'faculty@example.com')->first();
        $this->assertNotNull($record);

        // Extract raw token from sent mail URL
        $sent = Mail::sent(ResetPasswordMail::class)->first();
        $path = parse_url($sent->resetUrl, PHP_URL_PATH);
        $token = basename($path);

        $this->post('/reset-password', [
            'token' => $token,
            'email' => 'faculty@example.com',
            'password' => 'NewStrong@12345',
            'password_confirmation' => 'NewStrong@12345',
        ])->assertRedirect('/login');

        $emp->refresh();
        $this->assertTrue(Hash::check('NewStrong@12345', $emp->password));
        $this->assertNull(DB::table('password_reset_tokens')->where('email', 'faculty@example.com')->first());
    }

    public function test_dashboard_returns_alerts_and_charts_for_hod_and_staff(): void
    {
        $hod = $this->makeEmployee('hod', 'hod@example.com');
        $staff = $this->makeEmployee('staff', 'staff@example.com');

        LeaveRequest::create([
            'employee_id' => $staff->id,
            'leave_date' => now()->toDateString(),
            'due_date' => now()->toDateString(),
            'nature' => 'casual',
            'days' => 1,
            'reason' => 'Personal',
            'status' => 'pending_hod',
        ]);

        $this->actingAs($hod)
            ->get('/')
            ->assertStatus(200)
            ->assertInertia(fn ($page) => $page
                ->component('Dashboard')
                ->has('alerts', 1)
                ->where('alerts.0.title', 'HOD Leave Approval Required')
                ->has('charts.timetableByDay', 6)
                ->has('charts.lessonPlanByStatus', 4)
                ->has('charts.leaveByStatus', 4)
            );

        $this->actingAs($staff)
            ->get('/')
            ->assertStatus(200)
            ->assertInertia(fn ($page) => $page
                ->component('Dashboard')
                ->has('alerts', 1)
                ->where('alerts.0.title', 'Leave Requests In Progress')
                ->has('charts.leaveBalance', 5)
            );
    }
}
