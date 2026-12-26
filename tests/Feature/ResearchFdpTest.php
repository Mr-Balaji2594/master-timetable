<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Employee;
use App\Models\FacultyFdp;
use App\Models\ResearchRecord;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ResearchFdpTest extends TestCase
{
    use RefreshDatabase;

    private function makeDept(string $code, string $name): Department
    {
        return Department::create([
            'code' => $code,
            'name' => $name,
            'staff_count' => 10,
        ]);
    }

    private function makeEmployee(Department $dept, string $role = 'staff'): Employee
    {
        return Employee::create([
            'emp_id' => 'EMP_' . strtoupper(substr(uniqid(), -6)),
            'department_id' => $dept->id,
            'name' => 'Faculty ' . ucfirst($role),
            'designation' => 'Assistant Professor',
            'mode' => 'permanent',
            'email' => uniqid('rf_') . '@example.com',
            'role' => $role,
            'password' => Hash::make('StrongPass@123'),
            'is_active' => true,
            'must_change_password' => false,
        ]);
    }

    public function test_staff_can_submit_fdp_with_certificate_and_hod_verifies_it(): void
    {
        Storage::fake('local');
        $dept = $this->makeDept('CS', 'Computer Science');
        $staff = $this->makeEmployee($dept, 'staff');
        $hod = $this->makeEmployee($dept, 'hod');

        $this->actingAs($staff)->post('/research-fdp/fdps', [
            'event_type' => 'fdp',
            'role_type' => 'participant',
            'title' => 'National FDP on Machine Learning',
            'organizer' => 'IIT Madras',
            'mode' => 'online',
            'start_date' => '2026-06-01',
            'end_date' => '2026-06-05',
            'financial_support_amount' => 2500,
            'funding_source' => 'College Management',
            'certificate' => UploadedFile::fake()->create('cert.pdf', 120, 'application/pdf'),
        ])->assertRedirect()->assertSessionHas('success');

        $fdp = FacultyFdp::firstOrFail();
        $this->assertSame('pending', $fdp->status);
        $this->assertSame(5, $fdp->duration_days);
        $this->assertNotNull($fdp->certificate_path);
        Storage::disk('local')->assertExists($fdp->certificate_path);

        // Staff cannot self-verify
        $this->actingAs($staff)->post("/research-fdp/fdps/{$fdp->id}/review", [
            'status' => 'verified',
        ])->assertForbidden();

        // HOD verifies department staff FDP
        $this->actingAs($hod)->post("/research-fdp/fdps/{$fdp->id}/review", [
            'status' => 'verified',
            'review_remarks' => 'Verified certificate.',
        ])->assertRedirect()->assertSessionHas('success');

        $this->assertSame('verified', $fdp->fresh()->status);

        // Staff cannot edit/delete a verified record
        $this->actingAs($staff)->delete("/research-fdp/fdps/{$fdp->id}")->assertForbidden();

        // Authorized certificate download works with sandbox CSP
        $this->actingAs($staff)->get("/research-fdp/fdps/{$fdp->id}/certificate")
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Content-Security-Policy', 'sandbox');

        // Export CSV works
        $this->actingAs($hod)->get('/research-fdp/export?tab=fdp&year=2026')
            ->assertOk()
            ->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
    }

    public function test_research_record_scoping_and_appraisal_integration(): void
    {
        $deptA = $this->makeDept('CO', 'Commerce');
        $deptB = $this->makeDept('PH', 'Physics');
        $staffA = $this->makeEmployee($deptA, 'staff');
        $staffB = $this->makeEmployee($deptB, 'staff');
        $hodA = $this->makeEmployee($deptA, 'hod');
        $admin = $this->makeEmployee($deptA, 'admin');

        $this->actingAs($staffA)->post('/research-fdp/research', [
            'record_type' => 'journal',
            'title' => 'AI Auditing in Colleges',
            'publication_name' => 'Indian Journal of Commerce',
            'indexing' => 'ugc_care',
            'issn_isbn_doi' => '10.1000/xyz123',
            'publication_date' => '2026-03-15',
            'author_position' => 'first_author',
            'grant_amount' => 15000,
            'url' => 'https://example.org/paper',
        ])->assertRedirect()->assertSessionHas('success');

        $record = ResearchRecord::firstOrFail();

        // Other department staff cannot access
        $this->actingAs($staffB)->get('/research-fdp?tab=research')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->has('research', 0));

        // HOD A can verify Staff A's record
        $this->actingAs($hodA)->post("/research-fdp/research/{$record->id}/review", [
            'status' => 'verified',
        ])->assertRedirect();

        // Appraisal includes verified research count
        $this->actingAs($admin)->get('/appraisal?year=2026')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Appraisal/Index')
                ->where('rows', fn ($rows) => collect($rows)->firstWhere('employee_id', $staffA->id)['verified_research'] === 1)
            );
    }

    public function test_module_master_toggle_disables_research_fdp_routes(): void
    {
        $dept = $this->makeDept('EN', 'English');
        $staff = $this->makeEmployee($dept, 'staff');

        app(SettingsService::class)->set(['module_research_fdp_enabled' => false]);
        $this->actingAs($staff)->get('/research-fdp')->assertForbidden();

        app(SettingsService::class)->set(['module_research_fdp_enabled' => true]);
        $this->actingAs($staff)->get('/research-fdp')->assertOk();
    }
}
