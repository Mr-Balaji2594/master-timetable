<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Employee;
use App\Models\IssuedDocument;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\TimetableSlot;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class EmergingFeaturesTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(): array
    {
        $dept = Department::create(['code' => 'CS', 'name' => 'Computer Science', 'staff_count' => 8]);
        $admin = Employee::create([
            'emp_id' => 'ADM1', 'department_id' => $dept->id, 'name' => 'Admin', 'designation' => 'Admin',
            'mode' => 'permanent', 'email' => 'adm@em.test', 'role' => 'admin',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $staff = Employee::create([
            'emp_id' => 'STF1', 'department_id' => $dept->id, 'name' => 'Faculty CS', 'designation' => 'Assistant Professor',
            'mode' => 'permanent', 'email' => 'stf@em.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $cls = SchoolClass::create([
            'name' => 'I B.Sc CS', 'department_id' => $dept->id, 'program_type' => 'UG',
            'batch_year' => '2026-2029', 'year' => 'I',
        ]);
        $subject = Subject::create([
            'name' => 'Database Systems', 'code' => 'CS501', 'department_id' => $dept->id,
            'credits' => 4, 'lecture_hours_per_week' => 4, 'year' => 'I', 'sem' => 'I', 'sem_mode' => 'Odd',
        ]);
        TimetableSlot::create([
            'class_id' => $cls->id, 'subject_id' => $subject->id, 'employee_id' => $staff->id,
            'day_of_week' => 1, 'period_no' => 1, 'semester' => 'Odd', 'room_no' => 'C-102', 'status' => 'approved',
        ]);

        return compact('dept', 'admin', 'staff', 'cls', 'subject');
    }

    public function test_ask_campus_and_room_heatmap(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['admin'])->get('/ask-campus')->assertOk();
        $this->actingAs($f['admin'])->getJson('/ask-campus/query?q=Who is free on Day 2 Period 3')
            ->assertOk()
            ->assertJsonPath('intent', 'free_faculty');

        $this->actingAs($f['admin'])->getJson('/ask-campus/query?q=Which rooms are free on Day 1 Period 2')
            ->assertOk()
            ->assertJsonPath('intent', 'free_rooms');

        $this->actingAs($f['admin'])->get('/room-heatmap?day=1')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('RoomHeatmap/Index')->has('rooms', 1));
    }

    public function test_document_studio_issues_and_verifies_qr_hash(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['admin'])->post('/documents', [
            'doc_type' => 'service_certificate',
            'employee_id' => $f['staff']->id,
            'purpose' => 'Bank Loan Application',
        ])->assertRedirect();

        $doc = IssuedDocument::firstOrFail();

        $this->get("/verify-document/{$doc->checksum}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Public/VerifyDocument')
                ->where('found', true)
                ->where('valid', true)
            );
    }

    public function test_ai_copilot_template_mode(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['staff'])->get('/ai-copilot')->assertOk();
        $this->actingAs($f['staff'])->postJson('/ai-copilot/generate', [
            'task' => 'course_outcomes',
            'subject_name' => 'Database Systems',
        ])->assertOk()->assertJsonPath('mode', 'template');
    }
}
