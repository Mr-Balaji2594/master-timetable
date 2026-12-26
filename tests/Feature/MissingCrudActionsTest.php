<?php

namespace Tests\Feature;

use App\Models\ApprovalDelegation;
use App\Models\Department;
use App\Models\Employee;
use App\Models\ExamSchedule;
use App\Models\FeedbackCampaign;
use App\Models\IssuedDocument;
use App\Models\SchoolClass;
use App\Models\Subject;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class MissingCrudActionsTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(): array
    {
        $dept = Department::create(['code' => 'CS', 'name' => 'Computer Science', 'staff_count' => 6]);
        $admin = Employee::create([
            'emp_id' => 'ADM_CR', 'department_id' => $dept->id, 'name' => 'Admin', 'designation' => 'Admin',
            'mode' => 'permanent', 'email' => 'adm@crud.test', 'role' => 'admin',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $hod = Employee::create([
            'emp_id' => 'HOD_CR', 'department_id' => $dept->id, 'name' => 'HOD User', 'designation' => 'HOD',
            'mode' => 'permanent', 'email' => 'hod@crud.test', 'role' => 'hod',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $staff = Employee::create([
            'emp_id' => 'STF_CR', 'department_id' => $dept->id, 'name' => 'Staff User', 'designation' => 'Assistant Professor',
            'mode' => 'permanent', 'email' => 'stf@crud.test', 'role' => 'staff',
            'password' => Hash::make('StrongPass@123'), 'is_active' => true, 'must_change_password' => false,
        ]);
        $cls = SchoolClass::create([
            'name' => 'I B.Sc CS', 'department_id' => $dept->id, 'program_type' => 'UG',
            'batch_year' => '2026-2029', 'year' => 'I',
        ]);
        $subject = Subject::create([
            'name' => 'OS', 'code' => 'CS301', 'department_id' => $dept->id,
            'credits' => 4, 'lecture_hours_per_week' => 4, 'year' => 'I', 'sem' => 'I', 'sem_mode' => 'Odd',
        ]);

        return compact('dept', 'admin', 'hod', 'staff', 'cls', 'subject');
    }

    public function test_exam_schedule_can_be_updated(): void
    {
        $f = $this->fixture();
        $exam = ExamSchedule::create([
            'exam_name' => 'Internal I', 'exam_date' => '2026-12-22', 'session' => 'FN',
            'semester' => 'Odd', 'class_id' => $f['cls']->id, 'subject_id' => $f['subject']->id,
            'room_no' => 'A-101', 'created_by' => $f['admin']->id,
        ]);

        $this->actingAs($f['staff'])->put("/exams/{$exam->id}", [
            'exam_name' => 'Hack', 'exam_date' => '2026-12-23', 'session' => 'AN',
        ])->assertForbidden();

        $this->actingAs($f['admin'])->put("/exams/{$exam->id}", [
            'exam_name' => 'Internal Test I (Revised)', 'exam_date' => '2026-12-23', 'session' => 'AN',
            'semester' => 'Odd', 'class_id' => $f['cls']->id, 'subject_id' => $f['subject']->id,
            'room_no' => 'B-202', 'notes' => 'Moved to afternoon',
        ])->assertRedirect();

        $exam->refresh();
        $this->assertSame('Internal Test I (Revised)', $exam->exam_name);
        $this->assertSame('AN', $exam->session);
        $this->assertSame('B-202', $exam->room_no);
    }

    public function test_feedback_campaign_can_be_updated(): void
    {
        $f = $this->fixture();
        $campaign = FeedbackCampaign::create([
            'token' => str_repeat('a', 32), 'title' => 'Old Title', 'semester' => 'Odd',
            'academic_year' => '2026-27', 'class_id' => $f['cls']->id, 'subject_id' => $f['subject']->id,
            'employee_id' => $f['staff']->id, 'is_active' => true, 'max_responses' => 60,
            'atr_status' => 'open', 'created_by' => $f['admin']->id,
        ]);

        $this->actingAs($f['staff'])->put("/student-feedback/{$campaign->id}", [
            'title' => 'Nope', 'semester' => 'Even', 'class_id' => $f['cls']->id,
            'subject_id' => $f['subject']->id, 'employee_id' => $f['staff']->id,
        ])->assertForbidden();

        $this->actingAs($f['admin'])->put("/student-feedback/{$campaign->id}", [
            'title' => 'Updated Feedback Title', 'semester' => 'Even', 'class_id' => $f['cls']->id,
            'subject_id' => $f['subject']->id, 'employee_id' => $f['staff']->id,
            'expires_at' => '2027-01-15', 'max_responses' => 150,
        ])->assertRedirect();

        $campaign->refresh();
        $this->assertSame('Updated Feedback Title', $campaign->title);
        $this->assertSame('Even', $campaign->semester);
        $this->assertSame(150, $campaign->max_responses);
    }

    public function test_delegation_can_be_updated(): void
    {
        $f = $this->fixture();
        $delegation = ApprovalDelegation::create([
            'from_employee_id' => $f['hod']->id, 'to_employee_id' => $f['staff']->id,
            'department_id' => $f['dept']->id, 'starts_on' => '2026-12-20', 'ends_on' => '2026-12-22',
            'reason' => 'Short leave', 'is_active' => true, 'created_by' => $f['admin']->id,
        ]);

        $this->actingAs($f['staff'])->put("/delegations/{$delegation->id}", [
            'from_employee_id' => $f['hod']->id, 'to_employee_id' => $f['staff']->id,
            'starts_on' => '2026-12-20', 'ends_on' => '2026-12-28',
        ])->assertForbidden();

        $this->actingAs($f['admin'])->put("/delegations/{$delegation->id}", [
            'from_employee_id' => $f['hod']->id, 'to_employee_id' => $f['staff']->id,
            'department_id' => $f['dept']->id, 'starts_on' => '2026-12-21', 'ends_on' => '2026-12-28',
            'reason' => 'Extended conference',
        ])->assertRedirect();

        $delegation->refresh();
        $this->assertSame('2026-12-28', $delegation->ends_on->toDateString());
        $this->assertSame('Extended conference', $delegation->reason);
    }

    public function test_issued_document_can_be_deleted_by_admin_only(): void
    {
        $f = $this->fixture();
        $payload = json_encode(['reference_no' => 'SVC-TEST-01']);
        $doc = IssuedDocument::create([
            'doc_type' => 'service_certificate', 'employee_id' => $f['staff']->id,
            'reference_no' => 'SVC-TEST-01', 'title' => 'Service Cert',
            'checksum' => hash('sha256', $payload), 'payload_json' => $payload,
            'issued_by' => $f['admin']->id, 'issued_at' => now(),
        ]);

        $this->actingAs($f['staff'])->delete("/documents/{$doc->id}")->assertForbidden();
        $this->assertDatabaseHas('issued_documents', ['id' => $doc->id]);

        $this->actingAs($f['admin'])->delete("/documents/{$doc->id}")->assertRedirect();
        $this->assertDatabaseMissing('issued_documents', ['id' => $doc->id]);
    }
}
