<?php

namespace Tests\Feature\Api\V1;

use App\Models\Department;
use App\Models\Employee;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AdminApiTest extends TestCase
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

    public function test_staff_cannot_access_admin_endpoints(): void
    {
        $dept = $this->makeDept();
        $staff = $this->makeEmployee($dept, 'staff');

        $this->withHeaders($this->authHeader($staff))
            ->getJson('/api/v1/admin/employees')
            ->assertStatus(403);

        $this->withHeaders($this->authHeader($staff))
            ->getJson('/api/v1/admin/system-health')
            ->assertStatus(403);

        $this->withHeaders($this->authHeader($staff))
            ->getJson('/api/v1/admin/audit-logs')
            ->assertStatus(403);
    }

    public function test_admin_can_toggle_employee_status_and_revoke_tokens(): void
    {
        $dept = $this->makeDept();
        $admin = $this->makeEmployee($dept, 'admin');
        $staff = $this->makeEmployee($dept, 'staff');
        $staff->createToken('StaffPhone');

        $this->withHeaders($this->authHeader($admin))
            ->postJson("/api/v1/admin/employees/{$staff->id}/toggle-status")
            ->assertOk()
            ->assertJsonPath('data.is_active', false);

        $this->assertFalse($staff->fresh()->is_active);
        $this->assertSame(0, $staff->tokens()->count());
    }

    public function test_admin_can_view_governance_and_academic_catalog(): void
    {
        $dept = $this->makeDept('IT', 'Information Technology');
        $admin = $this->makeEmployee($dept, 'admin');
        $headers = $this->authHeader($admin);

        $this->withHeaders($headers)
            ->getJson('/api/v1/admin/departments')
            ->assertOk()
            ->assertJsonFragment(['name' => 'Information Technology']);

        $this->withHeaders($headers)
            ->getJson('/api/v1/admin/system-health')
            ->assertOk()
            ->assertJsonPath('data.database_ok', true);

        $this->withHeaders($headers)
            ->getJson('/api/v1/admin/audit-logs')
            ->assertOk();

        $this->withHeaders($headers)
            ->getJson('/api/v1/admin/login-attempts')
            ->assertOk();
    }
}
