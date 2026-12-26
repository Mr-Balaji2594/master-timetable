<?php

namespace Tests\Feature\Api\V1;

use App\Models\Department;
use App\Models\DeviceToken;
use App\Models\Employee;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class NativeFeaturesApiTest extends TestCase
{
    use RefreshDatabase;

    private function makeEmployee(): Employee
    {
        $dept = Department::create([
            'code' => 'CS',
            'name' => 'Computer Science',
            'staff_count' => 10,
        ]);

        return Employee::create([
            'emp_id' => 'EMP900',
            'department_id' => $dept->id,
            'name' => 'Dr Priya Nair',
            'designation' => 'Professor',
            'mode' => 'permanent',
            'email' => 'priya@example.com',
            'role' => 'hod',
            'password' => Hash::make('StrongPass@123'),
            'is_active' => true,
            'must_change_password' => false,
        ]);
    }

    public function test_device_token_register_and_unregister(): void
    {
        $emp = $this->makeEmployee();
        $headers = ['Authorization' => 'Bearer ' . $emp->createToken('Phone')->plainTextToken];

        $this->withHeaders($headers)
            ->postJson('/api/v1/devices', [
                'token' => 'ExponentPushToken[test123]',
                'platform' => 'android',
                'device_name' => 'Pixel 9',
            ])
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertSame(1, DeviceToken::where('employee_id', $emp->id)->count());

        $this->withHeaders($headers)
            ->deleteJson('/api/v1/devices', ['token' => 'ExponentPushToken[test123]'])
            ->assertOk();

        $this->assertSame(0, DeviceToken::where('employee_id', $emp->id)->count());
    }

    public function test_qr_verify_finds_employee_and_rejects_unknown(): void
    {
        $emp = $this->makeEmployee();
        $headers = ['Authorization' => 'Bearer ' . $emp->createToken('Phone')->plainTextToken];

        $this->withHeaders($headers)
            ->postJson('/api/v1/qr/verify', ['payload' => 'EMP:EMP900'])
            ->assertOk()
            ->assertJsonPath('data.type', 'employee')
            ->assertJsonPath('data.valid', true)
            ->assertJsonPath('data.details.emp_id', 'EMP900');

        $this->withHeaders($headers)
            ->postJson('/api/v1/qr/verify', ['payload' => 'UNKNOWN-CODE'])
            ->assertStatus(404)
            ->assertJsonPath('data.type', 'unknown');
    }
}
