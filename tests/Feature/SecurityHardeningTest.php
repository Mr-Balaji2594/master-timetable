<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Employee;
use App\Models\Notice;
use App\Models\SchoolClass;
use App\Services\ReportCache;
use App\Services\TelegramNotifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class SecurityHardeningTest extends TestCase
{
    use RefreshDatabase;

    private function makeDept(string $code, string $name): Department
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
            'designation' => 'Faculty',
            'mode' => 'permanent',
            'email' => uniqid('u_') . '@example.com',
            'role' => $role,
            'password' => Hash::make('StrongPass@123'),
            'is_active' => true,
            'must_change_password' => false,
        ], $overrides));
    }

    public function test_forgot_password_prevents_enumeration(): void
    {
        Mail::fake();
        $dept = $this->makeDept('CS', 'Computer Science');
        $active = $this->makeEmployee($dept, 'staff', ['email' => 'active@example.com']);
        $inactive = $this->makeEmployee($dept, 'staff', ['email' => 'inactive@example.com', 'is_active' => false]);

        $rUnknown = $this->post('/forgot-password', ['email' => 'nobody@example.com']);
        $rInactive = $this->post('/forgot-password', ['email' => $inactive->email]);
        $rActive = $this->post('/forgot-password', ['email' => $active->email]);

        $rUnknown->assertSessionHas('success');
        $rInactive->assertSessionHas('success');
        $rActive->assertSessionHas('success');

        $this->assertSame(
            $rUnknown->getSession()->get('success'),
            $rInactive->getSession()->get('success')
        );
        $this->assertSame(
            $rUnknown->getSession()->get('success'),
            $rActive->getSession()->get('success')
        );
    }

    public function test_reset_password_enforces_shared_five_attempt_lockout(): void
    {
        Mail::fake();
        $dept = $this->makeDept('CS2', 'Computer Science 2');
        $active = $this->makeEmployee($dept, 'staff', ['email' => 'otpuser@example.com']);

        DB::table('password_reset_tokens')->insert([
            'email' => $active->email,
            'token' => Hash::make('654321'),
            'created_at' => now(),
        ]);

        for ($i = 0; $i < 5; $i++) {
            $resp = $this->post('/reset-password', [
                'email' => $active->email,
                'token' => '000000',
                'password' => 'NewStrong@12345',
                'password_confirmation' => 'NewStrong@12345',
            ]);
            $resp->assertRedirect()->assertSessionHasErrors('email');
        }

        $this->assertNull(DB::table('password_reset_tokens')->where('email', $active->email)->first());
    }

    public function test_disable_totp_requires_current_password(): void
    {
        $dept = $this->makeDept('MA', 'Mathematics');
        $user = $this->makeEmployee($dept, 'staff');
        $user->totp_secret = 'JBSWY3DPEHPK3PXP';
        $user->totp_confirmed_at = now();
        $user->save();

        // Missing password rejected
        $this->actingAs($user)->post('/profile/totp/disable', [])
            ->assertSessionHasErrors('current_password');
        $this->assertTrue($user->fresh()->hasTotpConfigured());

        // Wrong password rejected
        $this->actingAs($user)->post('/profile/totp/disable', ['current_password' => 'WrongPass@123'])
            ->assertSessionHasErrors('totp_password');
        $this->assertTrue($user->fresh()->hasTotpConfigured());

        // Correct password disables TOTP
        $this->actingAs($user)->post('/profile/totp/disable', ['current_password' => 'StrongPass@123'])
            ->assertSessionHas('success');
        $this->assertFalse($user->fresh()->hasTotpConfigured());
    }

    public function test_quick_search_hides_restricted_notices_from_staff(): void
    {
        $deptA = $this->makeDept('DA', 'Dept A');
        $deptB = $this->makeDept('DB', 'Dept B');
        $admin = $this->makeEmployee($deptA, 'admin');
        $staffA = $this->makeEmployee($deptA, 'staff');

        Notice::create([
            'title' => 'Secret Admin Circular XYZ',
            'body' => 'Admin eyes only',
            'category' => 'hr',
            'priority' => 'urgent',
            'target_role' => 'admin',
            'created_by' => $admin->id,
        ]);
        Notice::create([
            'title' => 'Dept B Confidential Notice XYZ',
            'body' => 'Only dept B',
            'category' => 'general',
            'priority' => 'normal',
            'target_department_id' => $deptB->id,
            'created_by' => $admin->id,
        ]);
        Notice::create([
            'title' => 'All Staff Welcome Notice XYZ',
            'body' => 'Everyone can read',
            'category' => 'general',
            'priority' => 'normal',
            'created_by' => $admin->id,
        ]);
        ReportCache::bump();

        $staffRes = $this->actingAs($staffA)->getJson('/quick-search?q=xyz')->assertOk();
        $labels = collect($staffRes->json('results'))->pluck('label')->all();

        $this->assertContains('All Staff Welcome Notice XYZ', $labels);
        $this->assertNotContains('Secret Admin Circular XYZ', $labels);
        $this->assertNotContains('Dept B Confidential Notice XYZ', $labels);

        $adminRes = $this->actingAs($admin)->getJson('/quick-search?q=xyz')->assertOk();
        $adminLabels = collect($adminRes->json('results'))->pluck('label')->all();
        $this->assertContains('Secret Admin Circular XYZ', $adminLabels);
    }

    public function test_hod_cannot_view_other_department_or_admin_profile(): void
    {
        $deptA = $this->makeDept('CA', 'Commerce A');
        $deptB = $this->makeDept('CB', 'Physics B');
        $hod = $this->makeEmployee($deptA, 'hod');
        $sameDeptStaff = $this->makeEmployee($deptA, 'staff');
        $otherDeptStaff = $this->makeEmployee($deptB, 'staff');
        $admin = $this->makeEmployee($deptA, 'admin');

        $this->actingAs($hod)->get("/profile/{$sameDeptStaff->emp_id}")->assertOk();
        $this->actingAs($hod)->get("/profile/{$otherDeptStaff->emp_id}")->assertForbidden();
        $this->actingAs($hod)->get("/profile/{$admin->emp_id}")->assertForbidden();
    }

    public function test_office_admin_cannot_set_admin_salary_structure(): void
    {
        $dept = $this->makeDept('OA', 'Office');
        $officeAdmin = $this->makeEmployee($dept, 'office_admin');
        $admin = $this->makeEmployee($dept, 'admin');

        $this->actingAs($officeAdmin)
            ->put("/payroll/structures/{$admin->id}", ['basic_pay' => 99999])
            ->assertForbidden();
    }

    public function test_public_timetable_hides_passed_out_classes(): void
    {
        $dept = $this->makeDept('EN', 'English');
        $passedOut = SchoolClass::create([
            'name' => 'BA English 2020',
            'department_id' => $dept->id,
            'program_type' => 'UG',
            'batch_year' => '2020-2023',
            'year' => 'Passed Out',
        ]);

        $this->get("/public/timetable/{$passedOut->id}")->assertNotFound();
    }

    public function test_password_change_and_deactivation_clear_remember_token(): void
    {
        $dept = $this->makeDept('HR', 'HR');
        $admin = $this->makeEmployee($dept, 'admin');
        $staff = $this->makeEmployee($dept, 'staff');
        $staff->forceFill(['remember_token' => 'old_token_123'])->save();

        $this->actingAs($staff)->post('/change-password', [
            'current_password' => 'StrongPass@123',
            'new_password' => 'NewStrong@456',
            'new_password_confirmation' => 'NewStrong@456',
        ])->assertRedirect();
        $this->assertNull($staff->fresh()->remember_token);

        $staff->forceFill(['remember_token' => 'another_token_456'])->save();
        $this->actingAs($admin)->post("/employees/{$staff->id}/toggle-status")->assertRedirect();
        $this->assertFalse($staff->fresh()->is_active);
        $this->assertNull($staff->fresh()->remember_token);
    }

    public function test_telegram_notifier_redacts_bot_token_in_error_messages(): void
    {
        config([
            'services.telegram.enabled' => true,
            'services.telegram.bot_token' => '123456:SECRET_BOT_TOKEN',
            'services.telegram.chat_id' => '999999',
        ]);

        Http::fake(function () {
            throw new \RuntimeException('cURL error 28: failed https://api.telegram.org/bot123456:SECRET_BOT_TOKEN/sendMessage');
        });

        $notifier = new TelegramNotifier();
        $sent = $notifier->sendMessage('test');

        $this->assertFalse($sent);
        $this->assertStringNotContainsString('SECRET_BOT_TOKEN', (string) $notifier->lastError());
        $this->assertStringContainsString('bot[REDACTED]', (string) $notifier->lastError());
    }
}
