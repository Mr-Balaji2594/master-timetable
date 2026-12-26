<?php

namespace Tests\Feature;

use App\Models\CourseOutcome;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeSubject;
use App\Models\LessonPlan;
use App\Models\ProgramOutcome;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ObeMappingTest extends TestCase
{
    use RefreshDatabase;

    private function setupFixture(): array
    {
        $dept = Department::create(['code' => 'CS', 'name' => 'Computer Science', 'staff_count' => 10]);
        $otherDept = Department::create(['code' => 'PH', 'name' => 'Physics', 'staff_count' => 5]);
        $admin = Employee::create([
            'emp_id' => 'ADM01', 'department_id' => $dept->id, 'name' => 'Admin', 'designation' => 'Admin',
            'mode' => 'permanent', 'email' => 'adm@obe.test', 'role' => 'admin',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $staff = Employee::create([
            'emp_id' => 'STF01', 'department_id' => $dept->id, 'name' => 'Faculty One', 'designation' => 'Assistant Professor',
            'mode' => 'permanent', 'email' => 'stf@obe.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $otherStaff = Employee::create([
            'emp_id' => 'STF02', 'department_id' => $otherDept->id, 'name' => 'Faculty Two', 'designation' => 'Assistant Professor',
            'mode' => 'permanent', 'email' => 'stf2@obe.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $cls = SchoolClass::create([
            'name' => 'I B.Sc CS', 'department_id' => $dept->id, 'program_type' => 'UG',
            'batch_year' => '2026-2029', 'year' => 'I',
        ]);
        $subject = Subject::create([
            'name' => 'Data Structures', 'code' => 'CS201', 'department_id' => $dept->id,
            'credits' => 4, 'lecture_hours_per_week' => 5, 'year' => 'I', 'sem' => 'I', 'sem_mode' => 'Odd',
        ]);
        EmployeeSubject::create([
            'employee_id' => $staff->id, 'subject_id' => $subject->id, 'class_id' => $cls->id, 'semester' => 'Odd',
        ]);

        return compact('dept', 'otherDept', 'admin', 'staff', 'otherStaff', 'cls', 'subject');
    }

    public function test_seed_pos_create_cos_save_matrix_and_export_csv(): void
    {
        $f = $this->setupFixture();

        // Admin seeds default PO1..PO5
        $this->actingAs($f['admin'])->post('/obe-mapping/pos/seed-defaults')->assertRedirect();
        $this->assertSame(5, ProgramOutcome::whereNull('department_id')->count());
        $po1 = ProgramOutcome::where('code', 'PO1')->firstOrFail();

        // Staff cannot create institution-wide POs
        $this->actingAs($f['staff'])->post('/obe-mapping/pos', [
            'outcome_type' => 'PO', 'code' => 'PO9', 'statement' => 'Unauthorized',
        ])->assertForbidden();

        // Assigned staff creates CO1 for their subject
        $this->actingAs($f['staff'])->post('/obe-mapping/cos', [
            'subject_id' => $f['subject']->id,
            'code' => 'CO1',
            'statement' => 'Implement linked lists, stacks, and queues.',
            'bloom_level' => 'L3',
        ])->assertRedirect()->assertSessionHas('success');

        $co1 = CourseOutcome::where('subject_id', $f['subject']->id)->where('code', 'CO1')->firstOrFail();

        // Unassigned staff cannot modify another subject's COs or matrix
        $this->actingAs($f['otherStaff'])->post('/obe-mapping/cos', [
            'subject_id' => $f['subject']->id,
            'code' => 'CO2',
            'statement' => 'Forbidden',
            'bloom_level' => 'L2',
        ])->assertForbidden();

        // Assigned staff maps CO1 -> PO1 = 3 (High)
        $this->actingAs($f['staff'])->post('/obe-mapping/matrix', [
            'subject_id' => $f['subject']->id,
            'cells' => [
                ['course_outcome_id' => $co1->id, 'program_outcome_id' => $po1->id, 'level' => 3],
            ],
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertDatabaseHas('co_po_mappings', [
            'course_outcome_id' => $co1->id,
            'program_outcome_id' => $po1->id,
            'level' => 3,
        ]);

        // Tag a lesson plan to CO1 and verify Coverage tab picks it up
        LessonPlan::create([
            'employee_id' => $f['staff']->id,
            'class_id' => $f['cls']->id,
            'subject_id' => $f['subject']->id,
            'semester' => 'Odd',
            'topic' => 'Singly Linked List',
            'unit' => 'I',
            'co_code' => 'CO1',
            'bloom_level' => 'L3',
            'plan_date' => now()->toDateString(),
            'day' => 1,
            'period' => 1,
            'period_to' => 2,
            'status' => 'approved',
        ]);

        $this->actingAs($f['staff'])->get("/obe-mapping?tab=coverage&subject_id={$f['subject']->id}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('ObeMapping/Index')
                ->where('coverage.0.approved_hours', 2)
                ->where('coverage.0.covered', true)
            );

        // Export CSV works
        $this->actingAs($f['staff'])->get("/obe-mapping/export?subject_id={$f['subject']->id}")
            ->assertOk()
            ->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
    }

    public function test_module_master_toggle_disables_obe_routes(): void
    {
        $f = $this->setupFixture();

        app(SettingsService::class)->set(['module_obe_enabled' => false]);
        $this->actingAs($f['staff'])->get('/obe-mapping')->assertForbidden();

        app(SettingsService::class)->set(['module_obe_enabled' => true]);
        $this->actingAs($f['staff'])->get('/obe-mapping')->assertOk();
    }
}
