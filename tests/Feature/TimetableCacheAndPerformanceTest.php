<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Employee;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\TimetableSlot;
use App\Services\DashboardCacheService;
use App\Services\TimetableCacheService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TimetableCacheAndPerformanceTest extends TestCase
{
    use RefreshDatabase;

    private Department $deptA;
    private Department $deptB;
    private Employee $admin;
    private Employee $hodA;
    private Employee $staffA;
    private Employee $staffB;
    private SchoolClass $classA;
    private SchoolClass $classB;
    private Subject $subjectA;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();

        $this->deptA = Department::create(['name' => 'Computer Science', 'code' => 'CS']);
        $this->deptB = Department::create(['name' => 'Mathematics', 'code' => 'MAT']);

        $this->admin = Employee::create([
            'emp_id' => 'ADM001', 'name' => 'Admin', 'email' => 'admin@test.edu',
            'password' => bcrypt('Pass@1234'), 'role' => 'admin', 'department_id' => $this->deptA->id, 'is_active' => true,
        ]);
        $this->hodA = Employee::create([
            'emp_id' => 'HOD001', 'name' => 'HOD CS', 'email' => 'hoda@test.edu',
            'password' => bcrypt('Pass@1234'), 'role' => 'hod', 'department_id' => $this->deptA->id, 'is_active' => true,
        ]);
        $this->staffA = Employee::create([
            'emp_id' => 'STF001', 'name' => 'Staff CS', 'email' => 'staffa@test.edu',
            'password' => bcrypt('Pass@1234'), 'role' => 'staff', 'department_id' => $this->deptA->id, 'is_active' => true,
        ]);
        $this->staffB = Employee::create([
            'emp_id' => 'STF002', 'name' => 'Staff Math', 'email' => 'staffb@test.edu',
            'password' => bcrypt('Pass@1234'), 'role' => 'staff', 'department_id' => $this->deptB->id, 'is_active' => true,
        ]);

        $this->classA = SchoolClass::create(['name' => 'I BSc CS', 'department_id' => $this->deptA->id, 'year' => 'I']);
        $this->classB = SchoolClass::create(['name' => 'I BSc Math', 'department_id' => $this->deptB->id, 'year' => 'I']);
        $this->subjectA = Subject::create(['name' => 'Algorithms', 'code' => 'CS101', 'department_id' => $this->deptA->id]);

        TimetableSlot::create([
            'class_id' => $this->classA->id, 'subject_id' => $this->subjectA->id, 'employee_id' => $this->staffA->id,
            'day_of_week' => 1, 'period_no' => 1, 'semester' => 'Odd', 'status' => 'approved',
        ]);
        TimetableSlot::create([
            'class_id' => $this->classB->id, 'subject_id' => $this->subjectA->id, 'employee_id' => $this->staffB->id,
            'day_of_week' => 1, 'period_no' => 2, 'semester' => 'Odd', 'status' => 'approved',
        ]);
    }

    public function test_initial_and_repeated_cached_timetable_loading(): void
    {
        DB::enableQueryLog();
        $first = TimetableCacheService::getSlotsForUser($this->admin, []);
        $firstQueries = count(DB::getQueryLog());

        DB::flushQueryLog();
        $second = TimetableCacheService::getSlotsForUser($this->admin, []);
        $secondQueries = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertCount(2, $first);
        $this->assertSame($first, $second);
        $this->assertGreaterThan(0, $firstQueries);
        $this->assertSame(0, $secondQueries);
    }

    public function test_cache_isolation_by_role_and_department(): void
    {
        $staffSlots = TimetableCacheService::getSlotsForUser($this->staffA, []);
        $hodSlots = TimetableCacheService::getSlotsForUser($this->hodA, []);
        $adminSlots = TimetableCacheService::getSlotsForUser($this->admin, []);

        $this->assertCount(1, $staffSlots);
        $this->assertSame($this->staffA->id, $staffSlots[0]['employee_id']);

        $this->assertCount(1, $hodSlots);
        $this->assertSame($this->staffA->id, $hodSlots[0]['employee_id']);

        $this->assertCount(2, $adminSlots);
    }

    public function test_cache_invalidation_on_create_update_delete_and_bulk(): void
    {
        $initialVersion = TimetableCacheService::version();
        TimetableCacheService::getSlotsForUser($this->admin, []);

        $slot = TimetableSlot::create([
            'class_id' => $this->classA->id, 'subject_id' => $this->subjectA->id, 'employee_id' => $this->staffA->id,
            'day_of_week' => 2, 'period_no' => 1, 'semester' => 'Odd', 'status' => 'approved',
        ]);
        $this->assertGreaterThan($initialVersion, TimetableCacheService::version());
        $this->assertCount(3, TimetableCacheService::getSlotsForUser($this->admin, []));

        $v2 = TimetableCacheService::version();
        $slot->update(['room_no' => 'Lab 1']);
        $this->assertGreaterThan($v2, TimetableCacheService::version());

        $v3 = TimetableCacheService::version();
        $slot->delete();
        $this->assertGreaterThan($v3, TimetableCacheService::version());
        $this->assertCount(2, TimetableCacheService::getSlotsForUser($this->admin, []));

        $v4 = TimetableCacheService::version();
        $this->actingAs($this->admin)->post('/timetable', [
            'entries' => [
                [
                    'class_id' => $this->classA->id, 'subject_id' => $this->subjectA->id,
                    'employee_id' => $this->staffA->id, 'day_of_week' => 3, 'period_no' => 1, 'semester' => 'Odd',
                ],
            ],
        ])->assertRedirect();
        $this->assertGreaterThan($v4, TimetableCacheService::version());
        $this->assertCount(3, TimetableCacheService::getSlotsForUser($this->admin, []));
    }

    public function test_timetable_conflict_validation_and_dashboard_cache(): void
    {
        $this->actingAs($this->admin)->post('/timetable', [
            'class_id' => $this->classA->id,
            'subject_id' => $this->subjectA->id,
            'employee_id' => $this->staffB->id,
            'day_of_week' => 1,
            'period_no' => 1,
            'semester' => 'Odd',
        ])->assertSessionHasErrors('class_id');

        $dashVersion = DashboardCacheService::version();
        DashboardCacheService::invalidate();
        $this->assertGreaterThan($dashVersion, DashboardCacheService::version());
    }
}
