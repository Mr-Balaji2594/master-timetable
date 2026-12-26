<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Employee;
use App\Models\Meeting;
use App\Models\MeetingActionItem;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class MeetingsTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(): array
    {
        $dept = Department::create(['code' => 'CS', 'name' => 'Computer Science', 'staff_count' => 6]);
        $admin = Employee::create([
            'emp_id' => 'ADM_MT', 'department_id' => $dept->id, 'name' => 'Admin', 'designation' => 'Admin',
            'mode' => 'permanent', 'email' => 'adm@mtg.test', 'role' => 'admin',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $staff = Employee::create([
            'emp_id' => 'STF_MT', 'department_id' => $dept->id, 'name' => 'Faculty CS', 'designation' => 'Assistant Professor',
            'mode' => 'permanent', 'email' => 'stf@mtg.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);

        return compact('dept', 'admin', 'staff');
    }

    public function test_meetings_crud_action_items_and_export(): void
    {
        $f = $this->fixture();

        // Staff cannot create meetings
        $this->actingAs($f['staff'])->post('/meetings', [
            'title' => 'Unauthorized', 'meeting_type' => 'department', 'meeting_date' => '2026-12-21',
        ])->assertForbidden();

        // Admin creates a meeting
        $this->actingAs($f['admin'])->post('/meetings', [
            'title' => 'IQAC Odd Sem Review',
            'meeting_type' => 'iqac',
            'department_id' => $f['dept']->id,
            'meeting_date' => '2026-12-21',
            'venue' => 'Seminar Hall',
            'chairperson_id' => $f['admin']->id,
            'attendee_ids' => [$f['staff']->id],
            'agenda' => 'Review AQAR progress',
            'minutes' => 'Submit Criteria 3 proofs by Friday.',
            'status' => 'completed',
        ])->assertRedirect();

        $meeting = Meeting::firstOrFail();

        // Admin updates meeting
        $this->actingAs($f['admin'])->put("/meetings/{$meeting->id}", [
            'title' => 'IQAC Odd Sem Review (Final)',
            'meeting_type' => 'iqac',
            'department_id' => $f['dept']->id,
            'meeting_date' => '2026-12-21',
            'status' => 'completed',
        ])->assertRedirect();
        $this->assertSame('IQAC Odd Sem Review (Final)', $meeting->fresh()->title);

        // Add action item and allow owner (staff) to update its status
        $this->actingAs($f['admin'])->post("/meetings/{$meeting->id}/actions", [
            'task' => 'Upload FDP certificates',
            'owner_id' => $f['staff']->id,
            'due_date' => '2026-12-28',
        ])->assertRedirect();

        $ai = MeetingActionItem::firstOrFail();
        $this->actingAs($f['staff'])->put("/meetings/actions/{$ai->id}", ['status' => 'done'])->assertRedirect();
        $this->assertSame('done', $ai->fresh()->status);

        // Page renders & CSV exports
        $this->actingAs($f['staff'])->get('/meetings')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('Meetings/Index')->has('meetings', 1));

        $this->actingAs($f['admin'])->get('/meetings/export')
            ->assertOk()
            ->assertHeader('content-type', 'text/csv; charset=UTF-8');

        // Delete meeting cascades action items
        $this->actingAs($f['admin'])->delete("/meetings/{$meeting->id}")->assertRedirect();
        $this->assertDatabaseMissing('meetings', ['id' => $meeting->id]);
        $this->assertDatabaseMissing('meeting_action_items', ['id' => $ai->id]);
    }

    public function test_meetings_module_toggle_disables_access(): void
    {
        $f = $this->fixture();
        $this->actingAs($f['admin'])->get('/meetings')->assertOk();

        app(SettingsService::class)->set(['module_meetings_enabled' => false]);
        $this->actingAs($f['admin'])->get('/meetings')->assertForbidden();
    }
}
