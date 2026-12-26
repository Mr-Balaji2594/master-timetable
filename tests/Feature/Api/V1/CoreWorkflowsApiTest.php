<?php

namespace Tests\Feature\Api\V1;

use App\Models\Department;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\Notice;
use App\Models\SchoolClass;
use App\Models\Setting;
use App\Models\Subject;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CoreWorkflowsApiTest extends TestCase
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
            'casual_leave_limit' => 12,
        ], $overrides));
    }

    private function authHeader(Employee $emp): array
    {
        $token = $emp->createToken('TestDevice')->plainTextToken;

        return ['Authorization' => 'Bearer ' . $token];
    }

    private function setSetting(string $key, string $value): void
    {
        Setting::updateOrCreate(['key' => $key], ['value' => $value]);
        Cache::forget('app.settings.values');
        $this->app->forgetInstance(SettingsService::class);
    }

    public function test_dashboard_and_timetable_with_etag_304(): void
    {
        $dept = $this->makeDept();
        $staff = $this->makeEmployee($dept, 'staff');
        $class = SchoolClass::create([
            'department_id' => $dept->id,
            'name' => 'I BSc CS',
            'year' => 1,
            'semester' => 1,
            'section' => 'A',
        ]);
        $subject = Subject::create([
            'department_id' => $dept->id,
            'name' => 'Programming in C',
            'code' => 'CS101',
            'credits' => 4,
            'semester' => 1,
        ]);

        TimetableSlot::create([
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'employee_id' => $staff->id,
            'day_of_week' => now()->dayOfWeekIso,
            'period_no' => 1,
            'semester' => 1,
            'status' => 'approved',
        ]);

        $headers = $this->authHeader($staff);

        $this->withHeaders($headers)
            ->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.stats.today_classes_count', 1);

        $ttRes = $this->withHeaders($headers)
            ->getJson('/api/v1/timetable/my')
            ->assertOk()
            ->assertJsonPath('data.count', 1);

        $etag = $ttRes->headers->get('ETag');
        $this->assertNotEmpty($etag);

        $this->withHeaders(array_merge($headers, ['If-None-Match' => $etag]))
            ->getJson('/api/v1/timetable/my')
            ->assertStatus(304);
    }

    public function test_leave_apply_and_hod_principal_approval_flow(): void
    {
        $dept = $this->makeDept();
        $staff = $this->makeEmployee($dept, 'staff');
        $hod = $this->makeEmployee($dept, 'hod');
        $principal = $this->makeEmployee($dept, 'principal');

        $applyRes = $this->withHeaders($this->authHeader($staff))
            ->postJson('/api/v1/leaves', [
                'leave_date' => now()->toDateString(),
                'nature' => 'casual',
                'days' => 1,
                'reason' => 'Personal work',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.status', 'pending_hod');

        $leaveId = $applyRes->json('data.id');

        // Staff cannot approve own leave.
        $this->withHeaders($this->authHeader($staff))
            ->postJson("/api/v1/leaves/{$leaveId}/approve-hod")
            ->assertStatus(403);

        // HOD approves.
        $this->withHeaders($this->authHeader($hod))
            ->postJson("/api/v1/leaves/{$leaveId}/approve-hod")
            ->assertOk()
            ->assertJsonPath('data.status', 'pending_principal');

        // Principal finalizes.
        $this->withHeaders($this->authHeader($principal))
            ->postJson("/api/v1/leaves/{$leaveId}/approve-principal")
            ->assertOk()
            ->assertJsonPath('data.status', 'approved');

        $this->assertSame('approved', LeaveRequest::find($leaveId)->status);
    }

    public function test_substitution_update_and_notice_read_tracking(): void
    {
        $dept = $this->makeDept();
        $orig = $this->makeEmployee($dept, 'staff');
        $sub = $this->makeEmployee($dept, 'staff');
        $class = SchoolClass::create([
            'department_id' => $dept->id,
            'name' => 'II BSc CS',
            'year' => 2,
            'semester' => 3,
            'section' => 'A',
        ]);
        $subject = Subject::create([
            'department_id' => $dept->id,
            'name' => 'Data Structures',
            'code' => 'CS201',
            'credits' => 4,
            'semester' => 3,
        ]);

        $duty = SubstitutionDuty::create([
            'original_employee_id' => $orig->id,
            'substitute_employee_id' => $sub->id,
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'day_of_week' => 1,
            'period_no' => 2,
            'leave_date' => now()->toDateString(),
            'status' => 'pending',
        ]);

        $this->withHeaders($this->authHeader($sub))
            ->postJson("/api/v1/substitutions/{$duty->id}/status", ['status' => 'accepted'])
            ->assertOk()
            ->assertJsonPath('data.status', 'accepted');

        $notice = Notice::create([
            'title' => 'Staff Meeting',
            'body' => 'Tomorrow at 10 AM.',
            'category' => 'general',
            'priority' => 'normal',
            'target_role' => 'all',
            'is_pinned' => true,
            'created_by' => $orig->id,
        ]);

        $this->withHeaders($this->authHeader($sub))
            ->getJson('/api/v1/notices')
            ->assertOk()
            ->assertJsonPath('data.0.is_read', false);

        $this->withHeaders($this->authHeader($sub))
            ->postJson("/api/v1/notices/{$notice->id}/read")
            ->assertOk();

        $this->withHeaders($this->authHeader($sub))
            ->getJson('/api/v1/notices')
            ->assertOk()
            ->assertJsonPath('data.0.is_read', true);
    }

    public function test_directory_and_disabled_module_protection(): void
    {
        $dept = $this->makeDept();
        $alice = $this->makeEmployee($dept, 'staff', ['name' => 'Dr Alice Kumar']);

        $this->withHeaders($this->authHeader($alice))
            ->getJson('/api/v1/directory?search=Alice')
            ->assertOk()
            ->assertJsonFragment(['name' => 'Dr Alice Kumar']);

        $this->setSetting('module_directory_enabled', '0');

        $this->withHeaders($this->authHeader($alice))
            ->getJson('/api/v1/directory')
            ->assertStatus(403);
    }
}
