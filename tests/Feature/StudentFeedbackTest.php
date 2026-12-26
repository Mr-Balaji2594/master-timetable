<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Employee;
use App\Models\FeedbackCampaign;
use App\Models\FeedbackResponse;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class StudentFeedbackTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(): array
    {
        $dept = Department::create(['code' => 'CS', 'name' => 'Computer Science', 'staff_count' => 5]);
        $hod = Employee::create([
            'emp_id' => 'HOD1', 'department_id' => $dept->id, 'name' => 'HOD CS', 'designation' => 'HOD',
            'mode' => 'permanent', 'email' => 'hod@fb.test', 'role' => 'hod',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $staff = Employee::create([
            'emp_id' => 'STF1', 'department_id' => $dept->id, 'name' => 'Faculty CS', 'designation' => 'Assistant Professor',
            'mode' => 'permanent', 'email' => 'stf@fb.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $cls = SchoolClass::create([
            'name' => 'I B.Sc CS', 'department_id' => $dept->id, 'program_type' => 'UG',
            'batch_year' => '2026-2029', 'year' => 'I',
        ]);
        $subject = Subject::create([
            'name' => 'Operating Systems', 'code' => 'CS301', 'department_id' => $dept->id,
            'credits' => 4, 'lecture_hours_per_week' => 5, 'year' => 'I', 'sem' => 'I', 'sem_mode' => 'Odd',
        ]);

        return compact('dept', 'hod', 'staff', 'cls', 'subject');
    }

    public function test_full_anonymous_feedback_and_atr_lifecycle(): void
    {
        $f = $this->fixture();

        // HOD creates feedback link
        $this->actingAs($f['hod'])->post('/student-feedback', [
            'title' => 'Mid-Sem Feedback',
            'semester' => 'Odd',
            'class_id' => $f['cls']->id,
            'subject_id' => $f['subject']->id,
            'employee_id' => $f['staff']->id,
            'max_responses' => 50,
        ])->assertRedirect()->assertSessionHas('success');

        $campaign = FeedbackCampaign::firstOrFail();

        // Public guest submits anonymous feedback (no auth needed)
        $this->get("/feedback/{$campaign->token}")->assertOk();
        $this->post("/feedback/{$campaign->token}", [
            'q_knowledge' => 5,
            'q_punctuality' => 4,
            'q_communication' => 5,
            'q_syllabus' => 4,
            'q_mentoring' => 5,
            'comment' => 'Great lectures and examples!',
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertSame(1, FeedbackResponse::where('campaign_id', $campaign->id)->count());

        // Duplicate from same device/IP rejected
        $this->post("/feedback/{$campaign->token}", [
            'q_knowledge' => 1,
            'q_punctuality' => 1,
            'q_communication' => 1,
            'q_syllabus' => 1,
            'q_mentoring' => 1,
        ])->assertRedirect()->assertSessionHas('error');

        $this->assertSame(1, FeedbackResponse::where('campaign_id', $campaign->id)->count());

        // Staff sees own aggregate score & comments
        $this->actingAs($f['staff'])->get('/student-feedback')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('StudentFeedback/Index')
                ->where('campaigns.0.avg_overall', 4.6)
                ->where('campaigns.0.responses_count', 1)
            );

        $this->actingAs($f['staff'])->getJson("/student-feedback/{$campaign->id}/comments")
            ->assertOk()
            ->assertJsonCount(1, 'comments');

        // Staff cannot record ATR
        $this->actingAs($f['staff'])->post("/student-feedback/{$campaign->id}/atr", [
            'atr_status' => 'closed',
            'atr_notes' => 'Unauthorized',
        ])->assertForbidden();

        // HOD records ATR
        $this->actingAs($f['hod'])->post("/student-feedback/{$campaign->id}/atr", [
            'atr_status' => 'closed',
            'atr_notes' => 'Appreciated faculty; continue practical demos.',
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertSame('closed', $campaign->fresh()->atr_status);

        // Export CSV works
        $this->actingAs($f['hod'])->get('/student-feedback/export')
            ->assertOk()
            ->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
    }

    public function test_master_toggle_disables_feedback_routes(): void
    {
        $f = $this->fixture();

        app(SettingsService::class)->set(['module_feedback_enabled' => false]);
        $this->actingAs($f['hod'])->get('/student-feedback')->assertForbidden();

        app(SettingsService::class)->set(['module_feedback_enabled' => true]);
        $this->actingAs($f['hod'])->get('/student-feedback')->assertOk();
    }
}
