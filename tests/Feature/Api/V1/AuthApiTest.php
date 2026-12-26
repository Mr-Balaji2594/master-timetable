<?php

namespace Tests\Feature\Api\V1;

use App\Models\Department;
use App\Models\Employee;
use App\Models\LoginAttempt;
use App\Models\Setting;
use App\Services\SettingsService;
use App\Services\TotpService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthApiTest extends TestCase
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

    private function setSetting(string $key, string $value): void
    {
        Setting::updateOrCreate(['key' => $key], ['value' => $value]);
        \Illuminate\Support\Facades\Cache::forget('app.settings.values');
        $this->app->forgetInstance(SettingsService::class);
    }

    public function test_departments_endpoint_returns_list(): void
    {
        $dept = $this->makeDept('IT', 'Information Technology');

        $this->getJson('/api/v1/departments')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonFragment(['id' => $dept->id, 'name' => 'Information Technology']);
    }

    public function test_login_issues_sanctum_token_and_me_works(): void
    {
        $dept = $this->makeDept();
        $employee = $this->makeEmployee($dept, 'admin');

        $res = $this->postJson('/api/v1/auth/login', [
            'emp_id' => $employee->emp_id,
            'department_id' => $dept->id,
            'password' => 'StrongPass@123',
            'device_name' => 'iPhone Test',
        ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('requires_totp', false)
            ->assertJsonPath('data.user.emp_id', $employee->emp_id)
            ->assertJsonPath('data.user.is_admin', true);

        $token = $res->json('token');
        $this->assertNotEmpty($token);

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.emp_id', $employee->emp_id);
    }

    public function test_invalid_credentials_return_401_with_hint(): void
    {
        $dept = $this->makeDept();
        $employee = $this->makeEmployee($dept);

        $this->postJson('/api/v1/auth/login', [
            'emp_id' => $employee->emp_id,
            'department_id' => $dept->id,
            'password' => 'WrongPassword1!',
        ])
            ->assertStatus(401)
            ->assertJsonPath('code', 'invalid_credentials');

        $this->assertSame(
            1,
            LoginAttempt::where('emp_id', $employee->emp_id)->where('success', false)->count()
        );
    }

    public function test_deactivated_account_is_blocked_without_recording_attempt(): void
    {
        $dept = $this->makeDept();
        $employee = $this->makeEmployee($dept, 'staff', ['is_active' => false]);

        $this->postJson('/api/v1/auth/login', [
            'emp_id' => $employee->emp_id,
            'department_id' => $dept->id,
            'password' => 'StrongPass@123',
        ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'account_deactivated');

        $this->assertSame(0, LoginAttempt::where('emp_id', $employee->emp_id)->count());
    }

    public function test_maintenance_mode_blocks_staff_but_allows_admin(): void
    {
        $dept = $this->makeDept();
        $staff = $this->makeEmployee($dept, 'staff');
        $admin = $this->makeEmployee($dept, 'admin');

        $this->setSetting('maintenance_mode_enabled', '1');

        $this->postJson('/api/v1/auth/login', [
            'emp_id' => $staff->emp_id,
            'department_id' => $dept->id,
            'password' => 'StrongPass@123',
        ])
            ->assertStatus(503)
            ->assertJsonPath('code', 'maintenance_mode');

        $this->postJson('/api/v1/auth/login', [
            'emp_id' => $admin->emp_id,
            'department_id' => $dept->id,
            'password' => 'StrongPass@123',
        ])
            ->assertOk()
            ->assertJsonPath('success', true);
    }

    public function test_totp_challenge_and_verification_flow(): void
    {
        $dept = $this->makeDept();
        $totp = app(TotpService::class);
        $secret = $totp->generateSecret();

        $employee = $this->makeEmployee($dept, 'hod');
        $employee->forceFill([
            'totp_secret' => $secret,
            'totp_confirmed_at' => now(),
        ])->save();

        $this->setSetting('totp_enabled', '1');

        $loginRes = $this->postJson('/api/v1/auth/login', [
            'emp_id' => $employee->emp_id,
            'department_id' => $dept->id,
            'password' => 'StrongPass@123',
        ])
            ->assertOk()
            ->assertJsonPath('requires_totp', true);

        $challenge = $loginRes->json('challenge_token');
        $this->assertNotEmpty($challenge);

        $this->postJson('/api/v1/auth/totp/verify', [
            'challenge_token' => $challenge,
            'code' => '000000',
        ])->assertStatus(422);

        $validCode = $this->currentTotpCode($secret);
        $this->postJson('/api/v1/auth/totp/verify', [
            'challenge_token' => $challenge,
            'code' => $validCode,
        ])
            ->assertOk()
            ->assertJsonPath('requires_totp', false)
            ->assertJsonPath('data.user.emp_id', $employee->emp_id);
    }

    private function currentTotpCode(string $base32Secret): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $binary = '';
        foreach (str_split(strtoupper($base32Secret)) as $char) {
            $pos = strpos($alphabet, $char);
            if ($pos !== false) {
                $binary .= str_pad(decbin($pos), 5, '0', STR_PAD_LEFT);
            }
        }
        $key = '';
        foreach (str_split($binary, 8) as $byte) {
            if (strlen($byte) === 8) {
                $key .= chr(bindec($byte));
            }
        }
        $counter = (int) floor(time() / 30);
        $hash = hash_hmac('sha1', pack('N*', 0) . pack('N*', $counter), $key, true);
        $offset = ord($hash[strlen($hash) - 1]) & 0x0F;
        $truncated = (
            ((ord($hash[$offset]) & 0x7F) << 24) |
            ((ord($hash[$offset + 1]) & 0xFF) << 16) |
            ((ord($hash[$offset + 2]) & 0xFF) << 8) |
            (ord($hash[$offset + 3]) & 0xFF)
        );

        return str_pad((string) ($truncated % 1000000), 6, '0', STR_PAD_LEFT);
    }

    public function test_change_password_and_logout_revoke_tokens(): void
    {
        $dept = $this->makeDept();
        $employee = $this->makeEmployee($dept, 'staff', ['must_change_password' => true]);

        $token = $employee->createToken('Device A')->plainTextToken;
        $employee->createToken('Device B');

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/v1/auth/change-password', [
                'current_password' => 'StrongPass@123',
                'new_password' => 'NewStrong@456',
                'new_password_confirmation' => 'NewStrong@456',
            ])
            ->assertOk()
            ->assertJsonPath('data.user.must_change_password', false);

        $this->assertSame(1, $employee->tokens()->count());

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->assertSame(0, $employee->tokens()->count());
    }
}
