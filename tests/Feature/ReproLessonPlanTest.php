<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Employee;
use App\Models\LessonPlan;
use App\Models\SchoolClass;
use App\Models\Subject;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ReproLessonPlanTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_principal_can_open_lesson_plans_page(): void
    {
        $principal = Employee::factory()->principal()->create();

        $response = $this->actingAs($principal)->get('/lesson-plans');

        $response->assertOk();
    }

    public function test_admin_can_open_lesson_plans_page(): void
    {
        $admin = Employee::factory()->admin()->create();

        $response = $this->actingAs($admin)->get('/lesson-plans');

        $response->assertOk();
    }

    public function test_staff_sees_only_own_plans_and_expected_props(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $staff = Employee::factory()->create(['department_id' => $dept->id]);
        $other = Employee::factory()->create(['department_id' => $dept->id]);
        $class = SchoolClass::create(['name' => 'I BSc', 'department_id' => $dept->id, 'year' => 1, 'batch_year' => 2026]);
        $subject = Subject::create(['name' => 'Algorithms', 'code' => 'CS101', 'department_id' => $dept->id]);

        LessonPlan::create([
            'employee_id' => $staff->id,
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'day' => 1,
            'period' => 1,
            'topic' => 'Own Topic',
            'plan_date' => now()->toDateString(),
            'status' => 'pending_hod',
        ]);

        LessonPlan::create([
            'employee_id' => $other->id,
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'day' => 1,
            'period' => 2,
            'topic' => 'Other Topic',
            'plan_date' => now()->toDateString(),
            'status' => 'pending_hod',
        ]);

        $response = $this->actingAs($staff)->get('/lesson-plans');

        $response->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('LessonPlan/Index')
            ->has('plans', 1)
            ->where('plans.0.topic', 'Own Topic')
            ->missing('employees')
            ->has('myClasses', 1)
            ->has('mySubjects', 1)
        );
    }

    public function test_hod_sees_own_and_department_pending_plans(): void
    {
        $deptA = Department::create(['name' => 'CS', 'code' => 'CS']);
        $deptB = Department::create(['name' => 'Math', 'code' => 'MA']);
        $hod = Employee::factory()->hod()->create(['department_id' => $deptA->id]);
        $staffA = Employee::factory()->create(['department_id' => $deptA->id]);
        $staffB = Employee::factory()->create(['department_id' => $deptB->id]);
        $class = SchoolClass::create(['name' => 'I BSc', 'department_id' => $deptA->id, 'year' => 1, 'batch_year' => 2026]);
        $subject = Subject::create(['name' => 'Algorithms', 'code' => 'CS101', 'department_id' => $deptA->id]);

        LessonPlan::create([
            'employee_id' => $staffA->id,
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'day' => 1,
            'period' => 1,
            'topic' => 'Dept A Pending',
            'plan_date' => now()->toDateString(),
            'status' => 'pending_hod',
        ]);

        LessonPlan::create([
            'employee_id' => $staffB->id,
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'day' => 1,
            'period' => 2,
            'topic' => 'Dept B Pending',
            'plan_date' => now()->toDateString(),
            'status' => 'pending_hod',
        ]);

        $response = $this->actingAs($hod)->get('/lesson-plans');

        $response->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('LessonPlan/Index')
            ->has('plans', 1)
            ->where('plans.0.topic', 'Dept A Pending')
        );
    }

    public function test_staff_respects_lesson_plan_entry_window_enabled_setting(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $staff = Employee::factory()->create(['department_id' => $dept->id]);
        $class = SchoolClass::create(['name' => 'I BSc', 'department_id' => $dept->id, 'year' => 1, 'batch_year' => 2026]);
        $subject = Subject::create(['name' => 'Algorithms', 'code' => 'CS101', 'department_id' => $dept->id]);

        $oldDate = now()->subDays(10)->toDateString();
        $payload = [
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'day' => 1,
            'period' => 1,
            'topic' => 'Old Date Topic',
            'plan_date' => $oldDate,
        ];

        $this->actingAs($staff)->post('/lesson-plans', $payload)->assertSessionHasErrors('plan_date');

        app(\App\Services\SettingsService::class)->set(['lesson_plan_entry_window_enabled' => false]);

        $this->actingAs($staff)->post('/lesson-plans', $payload)->assertSessionHasNoErrors();
        $this->assertDatabaseHas('lesson_plans', ['topic' => 'Old Date Topic', 'employee_id' => $staff->id]);
    }

    public function test_admin_can_open_employees_page(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $admin = Employee::factory()->admin()->create(['department_id' => $dept->id]);
        Employee::factory()->create(['department_id' => $dept->id]);

        $response = $this->actingAs($admin)->get('/employees');

        $response->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('Employees/Index')
            ->has('employees', 2)
            ->has('departments', Department::count())
        );
    }

    public function test_changing_academic_semester_hides_other_semester_records(): void
    {
        $dept = Department::create(['name' => 'CS', 'code' => 'CS']);
        $staff = Employee::factory()->create(['department_id' => $dept->id]);
        $class = SchoolClass::create(['name' => 'I BSc', 'department_id' => $dept->id, 'year' => 1, 'batch_year' => 2026]);
        $subject = Subject::create(['name' => 'Algorithms', 'code' => 'CS101', 'department_id' => $dept->id]);

        LessonPlan::create([
            'employee_id' => $staff->id,
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'day' => 1,
            'period' => 1,
            'semester' => 'Odd',
            'topic' => 'Odd Plan',
            'plan_date' => now()->toDateString(),
            'status' => 'approved',
        ]);

        LessonPlan::create([
            'employee_id' => $staff->id,
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'day' => 1,
            'period' => 2,
            'semester' => 'Even',
            'topic' => 'Even Plan',
            'plan_date' => now()->toDateString(),
            'status' => 'approved',
        ]);

        \App\Models\TimetableSlot::create([
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'employee_id' => $staff->id,
            'day_of_week' => 1,
            'period_no' => 1,
            'semester' => 'Odd',
        ]);

        \App\Models\TimetableSlot::create([
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'employee_id' => $staff->id,
            'day_of_week' => 1,
            'period_no' => 2,
            'semester' => 'Even',
        ]);

        // Legacy untagged row (semester = null) should not appear under Even
        \Illuminate\Support\Facades\DB::table('timetable')->insert([
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'employee_id' => $staff->id,
            'day_of_week' => 2,
            'period_no' => 1,
            'semester' => null,
        ]);

        app(\App\Services\SettingsService::class)->set(['academic_semester' => 'Odd']);

        $this->actingAs($staff)->get('/lesson-plans')->assertInertia(fn (Assert $p) => $p
            ->has('plans', 1)
            ->where('plans.0.topic', 'Odd Plan')
            ->has('myTimetable', 2)
        );
        $this->actingAs($staff)->get('/timetable')->assertInertia(fn (Assert $p) => $p
            ->has('slots', 2)
            ->where('slots.0.semester', 'Odd')
        );
        $this->actingAs($staff)->get('/lesson-reports')->assertInertia(fn (Assert $p) => $p
            ->has('reports', 1)
            ->where('reports.0.topic', 'Odd Plan')
            ->has('timetableSlots', 2)
        );

        app(\App\Services\SettingsService::class)->set(['academic_semester' => 'Even']);

        $this->actingAs($staff)->get('/lesson-plans')->assertInertia(fn (Assert $p) => $p
            ->has('plans', 1)
            ->where('plans.0.topic', 'Even Plan')
            ->has('myTimetable', 1)
        );
        $this->actingAs($staff)->get('/timetable')->assertInertia(fn (Assert $p) => $p
            ->has('slots', 1)
            ->where('slots.0.semester', 'Even')
        );
        $this->actingAs($staff)->get('/lesson-reports')->assertInertia(fn (Assert $p) => $p
            ->has('reports', 1)
            ->where('reports.0.topic', 'Even Plan')
            ->has('timetableSlots', 1)
        );
    }
}
