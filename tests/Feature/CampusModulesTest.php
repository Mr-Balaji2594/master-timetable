<?php

namespace Tests\Feature;

use App\Models\ApprovalDelegation;
use App\Models\Department;
use App\Models\Employee;
use App\Models\SchoolClass;
use App\Services\AttachmentService;
use App\Services\PayrollService;
use App\Services\SettingsService;
use App\Models\SalaryStructure;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Tests\TestCase;

class CampusModulesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_module_master_toggle_blocks_disabled_module(): void
    {
        $admin = Employee::factory()->admin()->create();
        app(SettingsService::class)->set(['module_helpdesk_enabled' => false]);

        $this->actingAs($admin)->get('/helpdesk')->assertForbidden();
    }

    public function test_payroll_master_toggle_blocks_payroll_and_payslips(): void
    {
        $admin = Employee::factory()->admin()->create();
        $staff = Employee::factory()->create();

        app(SettingsService::class)->set([
            'payroll_enabled' => false,
            'my_payslips_enabled' => false,
        ]);

        $this->actingAs($admin)->get('/payroll')->assertForbidden();
        $this->actingAs($admin)->get('/payroll/structures')->assertForbidden();
        $this->actingAs($staff)->get('/my-payslips')->assertForbidden();
    }

    public function test_acting_hod_delegation_grants_department_scope(): void
    {
        $dept = Department::create(['name' => 'Computer Science', 'code' => 'CS']);
        $hod = Employee::factory()->create(['role' => 'hod', 'department_id' => $dept->id]);
        $otherDept = Department::create(['name' => 'Mathematics', 'code' => 'MATH']);
        $delegate = Employee::factory()->create(['role' => 'staff', 'department_id' => $otherDept->id]);

        $this->assertFalse($delegate->actsAsHOD());

        ApprovalDelegation::create([
            'from_employee_id' => $hod->id,
            'to_employee_id' => $delegate->id,
            'department_id' => $dept->id,
            'starts_on' => now()->subDay()->toDateString(),
            'ends_on' => now()->addDay()->toDateString(),
            'is_active' => true,
        ]);

        $fresh = $delegate->fresh();
        $this->assertTrue($fresh->hasActiveDelegation());
        $this->assertTrue($fresh->actsAsHOD());
        $this->assertTrue($fresh->managesDepartment($dept->id));
    }

    public function test_payroll_generation_respects_defaults_and_computes_net_pay(): void
    {
        $admin = Employee::factory()->admin()->create();
        $staff = Employee::factory()->create(['role' => 'staff', 'is_active' => true]);

        SalaryStructure::create([
            'employee_id' => $staff->id,
            'basic_pay' => 30000,
            'hra' => 10000,
            'da' => 5000,
            'ta' => 2000,
            'special_allowance' => 3000,
            'pf_percent' => 12,
            'esi_percent' => 0,
            'professional_tax' => 200,
            'tds_amount' => 1000,
            'other_deductions' => 0,
        ]);

        $run = PayrollService::generateForMonth('2026-12', $admin->id, 26, 0, 'Test run');
        $item = $run->items()->where('employee_id', $staff->id)->first();

        $this->assertNotNull($item);
        $this->assertEquals(50000.0, (float) $item->gross_earnings);
        $this->assertEquals(3600.0, (float) $item->pf_deduction);
        $this->assertEquals(4800.0, (float) $item->total_deductions);
        $this->assertEquals(45200.0, (float) $item->net_pay);
    }

    public function test_attachment_service_rejects_path_traversal(): void
    {
        $this->expectException(NotFoundHttpException::class);
        AttachmentService::serve('../.env', 'secret.txt');
    }

    public function test_public_timetable_accessible_without_login_and_toggleable(): void
    {
        $dept = Department::create(['name' => 'Commerce', 'code' => 'COM']);
        $cls = SchoolClass::create([
            'name' => 'B.Com',
            'year' => 'I',
            'batch_year' => '2026-2029',
            'department_id' => $dept->id,
            'program_type' => 'UG',
        ]);

        $this->get('/public/timetables')->assertOk();
        $this->get("/public/timetable/{$cls->id}")->assertOk();

        app(SettingsService::class)->set(['module_public_timetable_enabled' => false]);
        $this->get('/public/timetables')->assertForbidden();
        $this->get("/public/timetable/{$cls->id}")->assertForbidden();
    }

    public function test_delegations_restricted_to_management_roles(): void
    {
        $principal = Employee::factory()->create(['role' => 'principal']);
        $staff = Employee::factory()->create(['role' => 'staff']);

        $this->actingAs($principal)->get('/delegations')->assertOk();
        $this->actingAs($staff)->get('/delegations')->assertForbidden();
    }

    public function test_notice_readers_endpoint_returns_read_and_unread_target_staff(): void
    {
        $deptCs = Department::factory()->create(['code' => 'CS', 'name' => 'Computer Science']);
        $deptMath = Department::factory()->create(['code' => 'MATH', 'name' => 'Mathematics']);

        $admin = Employee::factory()->create(['role' => 'admin', 'department_id' => $deptCs->id]);
        $csRead = Employee::factory()->create(['role' => 'staff', 'department_id' => $deptCs->id, 'name' => 'Read Staff']);
        $csUnread = Employee::factory()->create(['role' => 'staff', 'department_id' => $deptCs->id, 'name' => 'Unread Staff']);
        Employee::factory()->create(['role' => 'staff', 'department_id' => $deptCs->id, 'is_active' => false, 'name' => 'Inactive Staff']);
        Employee::factory()->create(['role' => 'staff', 'department_id' => $deptMath->id, 'name' => 'Other Dept Staff']);

        $notice = \App\Models\Notice::create([
            'title' => 'CS Department Meeting',
            'body' => 'Meeting at 10 AM.',
            'category' => 'academic',
            'priority' => 'normal',
            'target_role' => 'staff',
            'target_department_id' => $deptCs->id,
            'created_by' => $admin->id,
        ]);

        \App\Models\NoticeRead::create([
            'notice_id' => $notice->id,
            'employee_id' => $csRead->id,
            'read_at' => now(),
        ]);

        $res = $this->actingAs($admin)->getJson("/notices/{$notice->id}/readers")->assertOk();
        $res->assertJsonPath('summary.total', 2)
            ->assertJsonPath('summary.read', 1)
            ->assertJsonPath('summary.unread', 1)
            ->assertJsonPath('readers.0.name', 'Read Staff')
            ->assertJsonPath('unread.0.name', 'Unread Staff');
    }
}
