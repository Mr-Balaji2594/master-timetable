<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Employee;
use App\Services\RbacService;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ModuleToggleAndRbacTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $role, string $empId): Employee
    {
        $dept = Department::firstOrCreate(
            ['code' => 'CS'],
            ['name' => 'Computer Science', 'staff_count' => 5]
        );

        return Employee::create([
            'emp_id' => $empId,
            'department_id' => $dept->id,
            'name' => ucfirst($role) . ' User',
            'designation' => 'Assistant Professor',
            'mode' => 'permanent',
            'email' => strtolower($empId) . '@rbac.test',
            'role' => $role,
            'password' => Hash::make('StrongPass@123'),
            'is_active' => true,
            'must_change_password' => false,
        ]);
    }

    public function test_all_module_toggles_are_exposed_in_frontend_settings(): void
    {
        $settings = app(SettingsService::class);
        $frontend = $settings->frontend();
        $fields = config('settings.groups.modules.fields', []);

        $moduleKeys = array_filter(
            array_keys($fields),
            fn (string $key) => str_starts_with($key, 'module_') && str_ends_with($key, '_enabled')
        );

        $this->assertGreaterThanOrEqual(40, count($moduleKeys));
        foreach ($moduleKeys as $key) {
            $this->assertArrayHasKey($key, $frontend, "Missing {$key} in SettingsService::frontend()");
            $this->assertIsBool($frontend[$key]);
        }
    }

    public function test_module_toggles_block_routes_when_disabled(): void
    {
        $admin = $this->makeUser('admin', 'ADM_MOD');

        $this->actingAs($admin)->get('/departments')->assertOk();
        $this->actingAs($admin)->get('/ai-copilot')->assertOk();
        $this->actingAs($admin)->get('/room-heatmap')->assertOk();
        $this->actingAs($admin)->get('/semester-rollover')->assertOk();
        $this->actingAs($admin)->get('/system-health')->assertOk();
        $this->get('/public/live-pulse')->assertOk();

        app(SettingsService::class)->set([
            'module_departments_enabled' => false,
            'module_ai_copilot_enabled' => false,
            'module_room_heatmap_enabled' => false,
            'module_semester_rollover_enabled' => false,
            'module_system_health_enabled' => false,
            'module_live_pulse_enabled' => false,
        ]);

        $this->actingAs($admin)->get('/departments')->assertForbidden();
        $this->actingAs($admin)->get('/ai-copilot')->assertForbidden();
        $this->actingAs($admin)->get('/room-heatmap')->assertForbidden();
        $this->actingAs($admin)->get('/semester-rollover')->assertForbidden();
        $this->actingAs($admin)->get('/system-health')->assertForbidden();
        $this->get('/public/live-pulse')->assertForbidden();
    }

    public function test_role_and_custom_rbac_control_pages_and_shared_permissions(): void
    {
        $staff = $this->makeUser('staff', 'STF_RBAC');

        // Default restrictions enforced by RBAC
        $this->actingAs($staff)->get('/departments')->assertForbidden();
        $this->actingAs($staff)->get('/command-center')->assertForbidden();
        $this->actingAs($staff)->get('/timetable-simulator')->assertForbidden();
        $this->actingAs($staff)->get('/iqac-reports')->assertForbidden();
        $this->actingAs($staff)->get('/semester-rollover')->assertForbidden();
        $this->actingAs($staff)->get('/system-health')->assertForbidden();

        // Default allowed for staff
        $this->actingAs($staff)->get('/syllabus-drift')->assertOk();
        $this->actingAs($staff)->get('/monthly-report')->assertOk();
        $this->actingAs($staff)->get('/ai-copilot')->assertOk();
        $this->actingAs($staff)->get('/ask-campus')->assertOk();

        // Customize RBAC: revoke monthly_report & ai_copilot from staff, grant iqac_reports to staff
        $matrix = RbacService::defaults();
        $matrix['monthly_report'] = ['admin', 'principal'];
        $matrix['ai_copilot'] = ['admin', 'hod'];
        $matrix['iqac_reports'][] = 'staff';

        app(SettingsService::class)->set([
            'rbac_permissions' => json_encode($matrix),
        ]);

        $this->actingAs($staff)->get('/monthly-report')->assertForbidden();
        $this->actingAs($staff)->get('/ai-copilot')->assertForbidden();
        $this->actingAs($staff)->get('/iqac-reports')->assertOk();

        // Confirm shared Inertia permissions match the route enforcement for the sidenav
        $this->actingAs($staff)->get('/ask-campus')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('auth.permissions.monthly_report', false)
                ->where('auth.permissions.ai_copilot', false)
                ->where('auth.permissions.iqac_reports', true)
                ->where('auth.permissions.ask_campus', true)
            );
    }

    public function test_form_field_toggles_are_exposed_and_enforced_on_lesson_plans(): void
    {
        $frontend = app(SettingsService::class)->frontend();
        $fields = config('settings.groups.form_fields.fields', []);
        $fieldKeys = array_filter(
            array_keys($fields),
            fn (string $key) => str_starts_with($key, 'field_') && str_ends_with($key, '_enabled')
        );

        $this->assertGreaterThanOrEqual(15, count($fieldKeys));
        foreach ($fieldKeys as $key) {
            $this->assertArrayHasKey($key, $frontend, "Missing {$key} in SettingsService::frontend()");
            $this->assertIsBool($frontend[$key]);
        }

        $admin = $this->makeUser('admin', 'ADM_FF');
        $dept = Department::firstOrFail();
        $cls = \App\Models\SchoolClass::create([
            'name' => 'I B.Sc CS', 'department_id' => $dept->id,
            'program_type' => 'UG', 'batch_year' => '2026-2029', 'year' => 'I',
        ]);
        $subject = \App\Models\Subject::create([
            'name' => 'Data Structures', 'code' => 'CS201', 'department_id' => $dept->id,
            'credits' => 4, 'lecture_hours_per_week' => 4, 'year' => 'I', 'sem' => 'I', 'sem_mode' => 'Odd',
        ]);

        // Create plan while fields are enabled
        $this->actingAs($admin)->post('/lesson-plans', [
            'class_id' => $cls->id,
            'subject_id' => $subject->id,
            'day' => 1,
            'period' => 1,
            'plan_date' => now()->toDateString(),
            'topic' => 'Trees',
            'co_code' => 'CO2',
            'bloom_level' => 'L4',
            'resource_url' => 'https://example.com/slides',
        ])->assertRedirect();

        $plan = \App\Models\LessonPlan::firstOrFail();
        $this->assertSame('CO2', $plan->co_code);
        $this->assertSame('L4', $plan->bloom_level);
        $this->assertSame('https://example.com/slides', $plan->resource_url);

        // Disable optional fields in Settings
        app(SettingsService::class)->set([
            'field_lp_co_code_enabled' => false,
            'field_lp_bloom_level_enabled' => false,
            'field_lp_resource_url_enabled' => false,
        ]);

        // Update existing plan: disabled fields are ignored and previous values stay intact
        $this->actingAs($admin)->put("/lesson-plans/{$plan->id}", [
            'class_id' => $cls->id,
            'subject_id' => $subject->id,
            'day' => 1,
            'period' => 1,
            'plan_date' => now()->toDateString(),
            'topic' => 'Binary Trees',
            'co_code' => 'CO5',
            'bloom_level' => 'L6',
            'resource_url' => 'https://evil.example/new',
        ])->assertRedirect();

        $plan->refresh();
        $this->assertSame('Binary Trees', $plan->topic);
        $this->assertSame('CO2', $plan->co_code);
        $this->assertSame('L4', $plan->bloom_level);
        $this->assertSame('https://example.com/slides', $plan->resource_url);

        // New plan while fields are disabled ignores those fields
        $this->actingAs($admin)->post('/lesson-plans', [
            'class_id' => $cls->id,
            'subject_id' => $subject->id,
            'day' => 1,
            'period' => 2,
            'plan_date' => now()->toDateString(),
            'topic' => 'Graphs',
            'co_code' => 'CO3',
            'bloom_level' => 'L5',
            'resource_url' => 'https://example.com/graphs',
        ])->assertRedirect();

        $second = \App\Models\LessonPlan::where('topic', 'Graphs')->firstOrFail();
        $this->assertNull($second->co_code);
        $this->assertNull($second->bloom_level);
        $this->assertNull($second->resource_url);
    }

    public function test_live_pulse_and_split_rbac_modules_are_registered_and_enforced(): void
    {
        $defs = RbacService::moduleDefinitions();
        foreach (['live_pulse', 'public_timetables', 'iqac_readiness', 'fairness_radar', 'compensations'] as $key) {
            $this->assertArrayHasKey($key, $defs, "Missing {$key} in RbacService::moduleDefinitions()");
        }

        // Unauthenticated kiosk access remains allowed when enabled
        $this->get('/public/live-pulse')->assertOk();
        $this->get('/public/timetables')->assertOk();

        $staff = $this->makeUser('staff', 'STF_LP');
        $this->actingAs($staff)->get('/public/live-pulse')->assertOk();
        $this->actingAs($staff)->get('/public/timetables')->assertOk();
        $this->actingAs($staff)->get('/iqac-readiness')->assertForbidden();
        $this->actingAs($staff)->get('/fairness-radar')->assertForbidden();

        // Revoke live_pulse, public_timetables, compensations from staff; test legacy intelligence_hub fallback
        $legacyMatrix = RbacService::defaults();
        $legacyMatrix['live_pulse'] = ['admin', 'principal'];
        $legacyMatrix['public_timetables'] = ['admin'];
        $legacyMatrix['compensations'] = ['admin'];
        unset($legacyMatrix['iqac_readiness'], $legacyMatrix['fairness_radar']);
        $legacyMatrix['intelligence_hub'] = ['admin', 'staff'];

        app(SettingsService::class)->set(['rbac_permissions' => json_encode($legacyMatrix)]);

        $this->actingAs($staff)->get('/public/live-pulse')->assertForbidden();
        $this->actingAs($staff)->get('/public/timetables')->assertForbidden();
        $this->actingAs($staff)->get('/compensations')->assertForbidden();
        $this->actingAs($staff)->get('/iqac-readiness')->assertOk();
        $this->actingAs($staff)->get('/fairness-radar')->assertOk();

        // Unauthenticated display board still works for corridor TV kiosks
        auth()->logout();
        $this->get('/public/live-pulse')->assertOk();
    }
}
