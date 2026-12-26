<?php

namespace Tests\Feature;

use App\Models\CommonPaperAllocation;
use App\Models\Department;
use App\Models\Employee;
use App\Models\SchoolClass;
use App\Models\Subject;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CommonPaperAllocationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_allocating_a_common_paper_does_not_touch_a_missing_updated_at_column(): void
    {
        $dept = Department::create(['name' => 'Computer Science', 'code' => 'CS']);
        $admin = Employee::factory()->admin()->create(['department_id' => $dept->id]);

        $classA = SchoolClass::create([
            'name' => 'I BSc CS',
            'department_id' => $dept->id,
            'year' => 'I',
            'batch_year' => 2026,
        ]);
        $classB = SchoolClass::create([
            'name' => 'II BSc CS',
            'department_id' => $dept->id,
            'year' => 'II',
            'batch_year' => 2026,
        ]);

        $subject = Subject::create([
            'name' => 'Statistics',
            'code' => 'ST101',
            'department_id' => $dept->id,
            'is_common' => true,
            'sem_mode' => 'Odd',
        ]);

        $payload = [
            'subject_id' => $subject->id,
            'class_ids' => [$classA->id, $classB->id],
        ];

        $this->actingAs($admin)
            ->post('/common-papers/allocate', $payload)
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $this->assertSame(2, CommonPaperAllocation::where('subject_id', $subject->id)->count());

        // Re-posting the same allocation must not duplicate rows or fail.
        $this->actingAs($admin)
            ->post('/common-papers/allocate', $payload)
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $this->assertSame(2, CommonPaperAllocation::where('subject_id', $subject->id)->count());

        // Updating down to a single class removes the other row.
        $slot = CommonPaperAllocation::where('subject_id', $subject->id)->firstOrFail();

        $this->actingAs($admin)
            ->put("/common-papers/allocate/{$slot->id}", [
                'subject_id' => $subject->id,
                'class_ids' => [$classA->id],
            ])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $this->assertSame(1, CommonPaperAllocation::where('subject_id', $subject->id)->count());

        // Cleanup.
        CommonPaperAllocation::where('subject_id', $subject->id)->delete();
        $this->assertSame(0, CommonPaperAllocation::where('subject_id', $subject->id)->count());
    }
}
