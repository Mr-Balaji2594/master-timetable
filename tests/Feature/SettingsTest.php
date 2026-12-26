<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SettingsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_admin_can_open_settings_page(): void
    {
        $admin = Employee::factory()->admin()->create();

        $response = $this->actingAs($admin)->get('/settings');

        $response->assertOk();
    }

    public function test_staff_cannot_open_settings_page(): void
    {
        $staff = Employee::factory()->create();

        $response = $this->actingAs($staff)->get('/settings');

        $response->assertForbidden();
    }

    public function test_settings_update_persists_and_is_audited(): void
    {
        $admin = Employee::factory()->admin()->create();

        $values = app(\App\Services\SettingsService::class)->publicValues();
        $values['institution_name'] = 'ATASC College';
        $values['academic_semester'] = 'Even';
        $values['idle_timeout_minutes'] = 20;
        $values['monthly_permission_limit'] = 3;
        $values['permission_auto_half_day_enabled'] = false;

        $response = $this->actingAs($admin)->put('/settings', $values);

        $response->assertRedirect();
        $this->assertSame('ATASC College', Setting::where('key', 'institution_name')->value('value'));
        $this->assertSame('Even', Setting::where('key', 'academic_semester')->value('value'));
        $this->assertSame('20', Setting::where('key', 'idle_timeout_minutes')->value('value'));
        $this->assertSame('3', Setting::where('key', 'monthly_permission_limit')->value('value'));
        $this->assertSame('0', Setting::where('key', 'permission_auto_half_day_enabled')->value('value'));

        audit_log_flush();
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'settings_update',
            'emp_id' => $admin->emp_id,
        ]);
    }

    public function test_secret_values_are_not_exposed(): void
    {
        $admin = Employee::factory()->admin()->create();

        $service = app(\App\Services\SettingsService::class);
        $service->set(['telegram_bot_token' => 'super-secret-token']);

        $response = $this->actingAs($admin)->get('/settings');

        $response->assertOk();
        $response->assertDontSee('super-secret-token');
        $this->assertFalse($response->viewData('page')['props']['secretSet']['telegram_bot_token'] === false);
    }
}
