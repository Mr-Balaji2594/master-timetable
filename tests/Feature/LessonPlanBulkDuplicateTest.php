<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Employee;
use App\Models\LessonPlan;
use App\Models\SchoolClass;
use App\Models\Subject;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LessonPlanBulkDuplicateTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_bulk_saves_twenty_lesson_plans_including_duplicates_then_deletes_them(): void
    {
        $dept = Department::create(['name' => 'Computer Science', 'code' => 'CS']);
        $staff = Employee::factory()->create(['department_id' => $dept->id]);
        $class = SchoolClass::create([
            'name' => 'I BSc CS',
            'department_id' => $dept->id,
            'year' => 'I',
            'batch_year' => 2026,
        ]);
        $subject = Subject::create([
            'name' => 'Algorithms',
            'code' => 'CS101',
            'department_id' => $dept->id,
            'sem_mode' => 'Odd',
        ]);

        $planDate = now()->toDateString();
        $entries = [];

        for ($i = 0; $i < 20; $i++) {
            $entries[] = [
                'plan_date' => $planDate,
                'day' => 1,
                'period' => ($i % 6) + 1,
                'class_id' => $class->id,
                'subject_id' => $subject->id,
                'semester' => 'Odd',
                'topic' => 'Bulk Topic '.($i + 1),
                'unit' => 'Unit '.(($i % 3) + 1),
                'description' => 'Bulk description '.($i + 1),
            ];
        }

        // Make two extra rows exact duplicates of the first one so duplicate
        // handling is covered as well. The 20 submitted rows must not collapse.
        $entries[2] = $entries[0];
        $entries[3] = $entries[0];

        $response = $this->actingAs($staff)->post('/lesson-plans', [
            'entries' => $entries,
        ]);

        $response->assertRedirect()->assertSessionHasNoErrors();

        $this->assertSame(
            20,
            LessonPlan::where('employee_id', $staff->id)->count(),
        );

        // The three identical rows (row 1 plus the two duplicated rows) are
        // stored as-is (current bulk-create behaviour).
        $this->assertSame(
            3,
            LessonPlan::where('employee_id', $staff->id)
                ->where('class_id', $class->id)
                ->where('subject_id', $subject->id)
                ->whereDate('plan_date', $planDate)
                ->where('topic', 'Bulk Topic 1')
                ->count(),
        );

        // Cleanup: remove the test data created above.
        LessonPlan::where('employee_id', $staff->id)->delete();

        $this->assertSame(
            0,
            LessonPlan::where('employee_id', $staff->id)->count(),
        );
    }
}
