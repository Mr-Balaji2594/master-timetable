<?php

namespace Tests\Feature;

use App\Models\AcademicCalendar;
use App\Models\Department;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\SubstitutionDuty;
use App\Models\TimetableDraft;
use App\Models\TimetableSlot;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class NextGenFeaturesTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(): array
    {
        // Pin to a Monday in the app timezone so Sunday closures don't affect test determinism.
        $tz = (string) setting('timezone', config('app.timezone', 'Asia/Kolkata'));
        $monday = now($tz)->startOfWeek()->addWeeks(2)->setTime(10, 0);
        $this->travelTo($monday);

        $dept = Department::create(['code' => 'CS', 'name' => 'Computer Science', 'staff_count' => 10]);
        $admin = Employee::create([
            'emp_id' => 'ADM1', 'department_id' => $dept->id, 'name' => 'Admin', 'designation' => 'Admin',
            'mode' => 'permanent', 'email' => 'adm@ng.test', 'role' => 'admin',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $absent = Employee::create([
            'emp_id' => 'STF1', 'department_id' => $dept->id, 'name' => 'Dr. Absent', 'designation' => 'Assistant Professor',
            'mode' => 'permanent', 'email' => 'abs@ng.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $free = Employee::create([
            'emp_id' => 'STF2', 'department_id' => $dept->id, 'name' => 'Prof. Free', 'designation' => 'Assistant Professor',
            'mode' => 'permanent', 'email' => 'free@ng.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $cls = SchoolClass::create([
            'name' => 'I B.Sc CS', 'department_id' => $dept->id, 'program_type' => 'UG',
            'batch_year' => '2026-2029', 'year' => 'I',
        ]);
        $subject = Subject::create([
            'name' => 'Algorithms', 'code' => 'CS401', 'department_id' => $dept->id,
            'credits' => 4, 'lecture_hours_per_week' => 4, 'year' => 'I', 'sem' => 'I', 'sem_mode' => 'Odd',
        ]);
        $tz = (string) setting('timezone', config('app.timezone', 'Asia/Kolkata'));
        $nowTz = now($tz);
        $today = $nowTz->toDateString();
        $dayOrder = AcademicCalendar::workingDayMap()[$today] ?? ($nowTz->dayOfWeekIso <= 6 ? $nowTz->dayOfWeekIso : 1);
        TimetableSlot::create([
            'class_id' => $cls->id, 'subject_id' => $subject->id, 'employee_id' => $absent->id,
            'day_of_week' => $dayOrder, 'period_no' => 1, 'semester' => 'Odd', 'room_no' => 'B-101', 'status' => 'approved',
        ]);
        LeaveRequest::create([
            'employee_id' => $absent->id, 'leave_date' => $today, 'due_date' => $today,
            'nature' => 'casual', 'days' => 1, 'reason' => 'Medical', 'status' => 'approved',
        ]);
        LessonPlan::create([
            'employee_id' => $absent->id, 'class_id' => $cls->id, 'subject_id' => $subject->id,
            'day' => $dayOrder, 'period' => 1, 'semester' => 'Odd', 'topic' => 'Dynamic Programming Basics',
            'unit' => 'II', 'co_code' => 'CO2', 'bloom_level' => 'L4', 'plan_date' => $today, 'status' => 'approved',
        ]);

        return compact('dept', 'admin', 'absent', 'free', 'cls', 'subject', 'today');
    }

    public function test_command_center_autocover_and_proxy_handover_pack(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['admin'])->get("/command-center?date={$f['today']}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('CommandCenter/Index')
                ->where('board.stats.uncovered', 1)
            );

        $this->actingAs($f['admin'])->post('/command-center/auto-cover', ['date' => $f['today']])
            ->assertRedirect()
            ->assertSessionHas('success');

        $duty = SubstitutionDuty::firstOrFail();
        $this->assertSame($f['free']->id, $duty->substitute_employee_id);

        // Proxy Handover Pack loads the absent faculty's approved lesson plan
        $this->actingAs($f['free'])->get("/substitution/{$duty->id}/handover")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Substitution/Handover')
                ->where('recentPlans.0.topic', 'Dynamic Programming Basics')
            );
    }

    public function test_readiness_syllabus_drift_and_fairness_radar_render(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['admin'])->get('/iqac-readiness')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('Intelligence/Readiness')->has('checks', 8));

        $this->actingAs($f['admin'])->get('/syllabus-drift')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('Intelligence/SyllabusDrift')->has('rows', 1));

        $this->actingAs($f['admin'])->get('/fairness-radar')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('Intelligence/FairnessRadar'));
    }

    public function test_timetable_simulator_clones_detects_clash_and_publishes(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['admin'])->post('/timetable-simulator/drafts', [
            'name' => 'Test Draft',
            'semester' => 'Odd',
            'department_id' => $f['dept']->id,
        ])->assertRedirect();

        $draft = TimetableDraft::firstOrFail();
        $this->assertSame(1, $draft->slots()->count());

        $this->actingAs($f['admin'])->get("/timetable-simulator?draft_id={$draft->id}&what_if_employee_id={$f['absent']->id}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('TimetableSimulator/Index')
                ->where('whatIfResult.impacted_count', 1)
                ->has('clashes', 0)
            );

        $this->actingAs($f['admin'])->post("/timetable-simulator/drafts/{$draft->id}/publish")
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertSame('published', $draft->fresh()->status);
    }

    public function test_live_pulse_hall_display_renders(): void
    {
        $f = $this->fixture();

        // Public Live Pulse Hall Display works without login
        $this->get('/public/live-pulse?period=1')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Public/LivePulse')
                ->has('liveClasses', 1)
            );
    }
}
