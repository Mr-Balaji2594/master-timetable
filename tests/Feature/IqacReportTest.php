<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Employee;
use App\Models\FacultyFdp;
use App\Models\ResearchRecord;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class IqacReportTest extends TestCase
{
    use RefreshDatabase;

    public function test_iqac_report_aggregates_metrics_scopes_hod_and_exports_csvs(): void
    {
        $deptA = Department::create(['code' => 'CS', 'name' => 'Computer Science', 'staff_count' => 5]);
        $deptB = Department::create(['code' => 'EN', 'name' => 'English', 'staff_count' => 5]);

        $admin = Employee::create([
            'emp_id' => 'ADM1', 'department_id' => $deptA->id, 'name' => 'Admin', 'designation' => 'Admin',
            'mode' => 'permanent', 'email' => 'adm@iqac.test', 'role' => 'admin',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $hodA = Employee::create([
            'emp_id' => 'HOD1', 'department_id' => $deptA->id, 'name' => 'HOD CS', 'designation' => 'HOD',
            'mode' => 'permanent', 'email' => 'hod@iqac.test', 'role' => 'hod',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $staffA = Employee::create([
            'emp_id' => 'STF1', 'department_id' => $deptA->id, 'name' => 'CS Staff', 'designation' => 'Assistant Professor',
            'mode' => 'permanent', 'email' => 'stfa@iqac.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $staffB = Employee::create([
            'emp_id' => 'STF2', 'department_id' => $deptB->id, 'name' => 'EN Staff', 'designation' => 'Assistant Professor',
            'mode' => 'contract', 'email' => 'stfb@iqac.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);

        FacultyFdp::create([
            'employee_id' => $staffA->id, 'event_type' => 'fdp', 'role_type' => 'participant',
            'title' => 'FDP One', 'organizer' => 'IIT', 'mode' => 'online',
            'start_date' => '2026-05-01', 'end_date' => '2026-05-05', 'duration_days' => 5,
            'financial_support_amount' => 3000, 'status' => 'verified',
        ]);
        ResearchRecord::create([
            'employee_id' => $staffB->id, 'record_type' => 'journal', 'title' => 'Paper One',
            'indexing' => 'scopus', 'publication_date' => '2026-04-10', 'grant_amount' => 10000,
            'status' => 'verified',
        ]);

        // Regular staff blocked by RBAC
        $this->actingAs($staffA)->get('/iqac-reports')->assertForbidden();

        // Admin sees both departments & verified counts
        $this->actingAs($admin)->get('/iqac-reports?year=2026')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('IqacReports/Index')
                ->where('report.summary.verified_fdps', 1)
                ->where('report.summary.verified_research', 1)
                ->where('report.summary.fdp_support', 3000)
                ->where('report.summary.research_grants', 10000)
                ->has('report.departments', Department::count())
            );

        // HOD A only sees their own department
        $this->actingAs($hodA)->get('/iqac-reports?year=2026')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('IqacReports/Index')
                ->where('report.summary.verified_fdps', 1)
                ->where('report.summary.verified_research', 0)
                ->has('report.departments', 1)
            );

        // All 3 CSV exports work
        foreach (['summary', 'departments', 'faculty'] as $type) {
            $this->actingAs($admin)->get("/iqac-reports/export?type={$type}&year=2026")
                ->assertOk()
                ->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
        }

        // Master toggle works
        app(SettingsService::class)->set(['module_iqac_reports_enabled' => false]);
        $this->actingAs($admin)->get('/iqac-reports')->assertForbidden();
        app(SettingsService::class)->set(['module_iqac_reports_enabled' => true]);
    }
}
