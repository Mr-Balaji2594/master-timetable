<?php

namespace App\Http\Controllers;

use App\Models\FacultyFdp;
use App\Models\ResearchRecord;
use App\Services\AttachmentService;
use App\Services\NotificationService;
use App\Services\ReferenceCache;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class ResearchFdpController extends Controller
{
    private const FDP_EVENT_TYPES = ['fdp', 'workshop', 'seminar', 'conference', 'refresher', 'orientation', 'mooc'];
    private const FDP_ROLE_TYPES = ['participant', 'resource_person', 'organizer', 'chair'];
    private const FDP_MODES = ['offline', 'online', 'hybrid'];

    private const RESEARCH_TYPES = ['journal', 'conference_paper', 'book', 'book_chapter', 'patent', 'funded_project', 'consultancy'];
    private const INDEXING_TYPES = ['ugc_care', 'scopus', 'web_of_science', 'abdc', 'isbn', 'peer_reviewed', 'other'];
    private const AUTHOR_POSITIONS = ['first_author', 'corresponding', 'co_author', 'pi', 'co_pi'];

    private function canViewAll(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin());
    }

    private function canReviewRecord(int $ownerId, ?int $ownerDeptId): bool
    {
        $user = Auth::user();
        if (! $user) {
            return false;
        }
        if ($user->isAdmin()) {
            return true;
        }
        // Segregation of duties: non-admins cannot verify/reject their own submission.
        if ((int) $user->id === $ownerId) {
            return false;
        }
        if ($user->isPrincipal() || $user->isVicePrincipal()) {
            return true;
        }
        if ($user->actsAsHOD()) {
            return $user->managesDepartment($ownerDeptId);
        }

        return false;
    }

    private function canAccessRecord(int $ownerId, ?int $ownerDeptId): bool
    {
        $user = Auth::user();
        if (! $user) {
            return false;
        }
        if ((int) $user->id === $ownerId || $this->canViewAll()) {
            return true;
        }
        if ($user->actsAsHOD()) {
            return $user->managesDepartment($ownerDeptId);
        }

        return false;
    }

    private function applyScope($query, ?string $deptFilter): void
    {
        $user = Auth::user();
        if ($this->canViewAll()) {
            if ($deptFilter !== null && $deptFilter !== '' && ctype_digit($deptFilter)) {
                $deptId = (int) $deptFilter;
                $query->whereHas('employee', fn ($q) => $q->where('department_id', $deptId));
            }

            return;
        }

        if ($user->actsAsHOD()) {
            $deptIds = $user->managedDepartmentIds();
            $query->where(function ($q) use ($deptIds, $user) {
                $q->where('employee_id', $user->id);
                if ($deptIds !== []) {
                    $q->orWhereHas('employee', fn ($e) => $e->whereIn('department_id', $deptIds));
                }
            });

            return;
        }

        $query->where('employee_id', $user->id);
    }

    public function index()
    {
        $user = Auth::user();
        $tab = in_array(request('tab'), ['fdp', 'research'], true) ? request('tab') : 'fdp';
        $year = (string) request('year', 'all');
        if ($year !== 'all' && ! preg_match('/^\d{4}$/', $year)) {
            $year = 'all';
        }
        $deptFilter = (string) request('department_id', '');
        $statusFilter = in_array(request('status'), ['pending', 'verified', 'rejected'], true) ? request('status') : '';

        $fdpQuery = FacultyFdp::query()
            ->with(['employee:id,emp_id,name,designation,department_id', 'employee.department:id,name', 'verifier:id,name'])
            ->orderByDesc('start_date')
            ->orderByDesc('id');
        $this->applyScope($fdpQuery, $deptFilter);
        if ($year !== 'all') {
            $fdpQuery->where('start_date', '>=', "{$year}-01-01")->where('start_date', '<=', "{$year}-12-31");
        }
        if ($statusFilter !== '') {
            $fdpQuery->where('status', $statusFilter);
        }

        $researchQuery = ResearchRecord::query()
            ->with(['employee:id,emp_id,name,designation,department_id', 'employee.department:id,name', 'verifier:id,name'])
            ->orderByDesc('publication_date')
            ->orderByDesc('id');
        $this->applyScope($researchQuery, $deptFilter);
        if ($year !== 'all') {
            $researchQuery->where('publication_date', '>=', "{$year}-01-01")->where('publication_date', '<=', "{$year}-12-31");
        }
        if ($statusFilter !== '') {
            $researchQuery->where('status', $statusFilter);
        }

        $fdps = $fdpQuery->limit(400)->get()->map(function ($f) use ($user) {
            $ownerDeptId = $f->employee?->department_id !== null ? (int) $f->employee->department_id : null;
            $isOwner = (int) $f->employee_id === (int) $user->id;

            return [
                'id' => (int) $f->id,
                'employee_id' => (int) $f->employee_id,
                'emp_id' => $f->employee?->emp_id ?? '',
                'employee_name' => $f->employee?->name ?? '—',
                'department_name' => $f->employee?->department?->name ?? '—',
                'event_type' => $f->event_type,
                'role_type' => $f->role_type,
                'title' => $f->title,
                'organizer' => $f->organizer,
                'mode' => $f->mode,
                'start_date' => $f->start_date?->toDateString(),
                'end_date' => $f->end_date?->toDateString(),
                'duration_days' => (int) $f->duration_days,
                'financial_support_amount' => (float) $f->financial_support_amount,
                'funding_source' => $f->funding_source ?? '',
                'has_certificate' => ! empty($f->certificate_path),
                'certificate_name' => $f->certificate_name,
                'status' => $f->status,
                'verifier_name' => $f->verifier?->name,
                'verified_at' => $f->verified_at?->format('d/m/Y h:i A'),
                'review_remarks' => $f->review_remarks,
                'can_edit' => $user->isAdmin() || ($isOwner && $f->status !== 'verified'),
                'can_delete' => $user->isAdmin() || ($isOwner && $f->status !== 'verified'),
                'can_review' => $this->canReviewRecord((int) $f->employee_id, $ownerDeptId),
            ];
        })->values();

        $research = $researchQuery->limit(400)->get()->map(function ($r) use ($user) {
            $ownerDeptId = $r->employee?->department_id !== null ? (int) $r->employee->department_id : null;
            $isOwner = (int) $r->employee_id === (int) $user->id;

            return [
                'id' => (int) $r->id,
                'employee_id' => (int) $r->employee_id,
                'emp_id' => $r->employee?->emp_id ?? '',
                'employee_name' => $r->employee?->name ?? '—',
                'department_name' => $r->employee?->department?->name ?? '—',
                'record_type' => $r->record_type,
                'title' => $r->title,
                'publication_name' => $r->publication_name ?? '',
                'indexing' => $r->indexing ?? '',
                'issn_isbn_doi' => $r->issn_isbn_doi ?? '',
                'publication_date' => $r->publication_date?->toDateString(),
                'volume_issue_pages' => $r->volume_issue_pages ?? '',
                'author_position' => $r->author_position ?? '',
                'grant_amount' => (float) $r->grant_amount,
                'url' => $r->url ?? '',
                'has_document' => ! empty($r->document_path),
                'document_name' => $r->document_name,
                'status' => $r->status,
                'verifier_name' => $r->verifier?->name,
                'verified_at' => $r->verified_at?->format('d/m/Y h:i A'),
                'review_remarks' => $r->review_remarks,
                'can_edit' => $user->isAdmin() || ($isOwner && $r->status !== 'verified'),
                'can_delete' => $user->isAdmin() || ($isOwner && $r->status !== 'verified'),
                'can_review' => $this->canReviewRecord((int) $r->employee_id, $ownerDeptId),
            ];
        })->values();

        $canFilterDept = $this->canViewAll();
        $departments = $canFilterDept
            ? collect(ReferenceCache::departments())->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])->values()
            : [];

        $stats = [
            'fdp_total' => $fdps->count(),
            'fdp_verified' => $fdps->where('status', 'verified')->count(),
            'fdp_support' => round((float) $fdps->where('status', 'verified')->sum('financial_support_amount'), 2),
            'research_total' => $research->count(),
            'research_verified' => $research->where('status', 'verified')->count(),
            'research_grants' => round((float) $research->where('status', 'verified')->sum('grant_amount'), 2),
            'pending_review' => $fdps->where('status', 'pending')->count() + $research->where('status', 'pending')->count(),
        ];

        return Inertia::render('ResearchFdp/Index', [
            'tab' => $tab,
            'year' => $year,
            'departmentId' => $deptFilter,
            'statusFilter' => $statusFilter,
            'fdps' => $fdps,
            'research' => $research,
            'stats' => $stats,
            'departments' => $departments,
            'canFilterDept' => $canFilterDept,
            'canReviewAny' => $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->actsAsHOD(),
        ]);
    }

    public function storeFdp()
    {
        $user = Auth::user();
        $data = $this->validateFdp();

        $start = Carbon::parse($data['start_date']);
        $end = Carbon::parse($data['end_date']);
        $durationDays = max(1, (int) $start->diffInDays($end) + 1);

        $attachment = ['path' => null, 'name' => null];
        if (setting('field_fdp_certificate_enabled', true) && request()->hasFile('certificate')) {
            $attachment = AttachmentService::store(request()->file('certificate'), 'fdp-certificates');
        }

        $fdp = FacultyFdp::create([
            'employee_id' => (int) $user->id,
            'event_type' => $data['event_type'],
            'role_type' => $data['role_type'],
            'title' => trim($data['title']),
            'organizer' => trim($data['organizer']),
            'mode' => $data['mode'],
            'start_date' => $start->toDateString(),
            'end_date' => $end->toDateString(),
            'duration_days' => $durationDays,
            'financial_support_amount' => (float) ($data['financial_support_amount'] ?? 0),
            'funding_source' => ! empty($data['funding_source']) ? trim($data['funding_source']) : null,
            'certificate_path' => $attachment['path'],
            'certificate_name' => $attachment['name'],
            'status' => 'pending',
        ]);

        audit_log('fdp_create', "Submitted FDP/event #{$fdp->id}: {$fdp->title}");

        return redirect()->back()->with('success', 'FDP / Workshop entry submitted for verification.');
    }

    public function updateFdp(FacultyFdp $fdp)
    {
        $user = Auth::user();
        $isOwner = (int) $fdp->employee_id === (int) $user->id;
        if (! $user->isAdmin() && ! ($isOwner && $fdp->status !== 'verified')) {
            abort(403, 'You cannot edit this FDP entry.');
        }

        $data = $this->validateFdp();
        $start = Carbon::parse($data['start_date']);
        $end = Carbon::parse($data['end_date']);

        $update = [
            'event_type' => $data['event_type'],
            'role_type' => $data['role_type'],
            'title' => trim($data['title']),
            'organizer' => trim($data['organizer']),
            'mode' => $data['mode'],
            'start_date' => $start->toDateString(),
            'end_date' => $end->toDateString(),
            'duration_days' => max(1, (int) $start->diffInDays($end) + 1),
            'financial_support_amount' => (float) ($data['financial_support_amount'] ?? 0),
            'funding_source' => ! empty($data['funding_source']) ? trim($data['funding_source']) : null,
        ];

        if (! $user->isAdmin() && $fdp->status === 'rejected') {
            $update['status'] = 'pending';
            $update['review_remarks'] = null;
        }

        if (setting('field_fdp_certificate_enabled', true) && request()->hasFile('certificate')) {
            $stored = AttachmentService::store(request()->file('certificate'), 'fdp-certificates');
            if ($fdp->certificate_path) {
                AttachmentService::delete($fdp->certificate_path);
            }
            $update['certificate_path'] = $stored['path'];
            $update['certificate_name'] = $stored['name'];
        }

        $fdp->update($update);
        audit_log('fdp_update', "Updated FDP/event #{$fdp->id}: {$fdp->title}");

        return redirect()->back()->with('success', 'FDP / Workshop entry updated.');
    }

    public function destroyFdp(FacultyFdp $fdp)
    {
        $user = Auth::user();
        $isOwner = (int) $fdp->employee_id === (int) $user->id;
        if (! $user->isAdmin() && ! ($isOwner && $fdp->status !== 'verified')) {
            abort(403, 'You cannot delete this FDP entry.');
        }

        $title = $fdp->title;
        if ($fdp->certificate_path) {
            AttachmentService::delete($fdp->certificate_path);
        }
        $fdp->delete();
        audit_log('fdp_delete', "Deleted FDP/event #{$fdp->id}: {$title}");

        return redirect()->back()->with('success', 'FDP / Workshop entry deleted.');
    }

    public function reviewFdp(FacultyFdp $fdp)
    {
        $fdp->loadMissing('employee:id,department_id');
        $ownerDeptId = $fdp->employee?->department_id !== null ? (int) $fdp->employee->department_id : null;
        if (! $this->canReviewRecord((int) $fdp->employee_id, $ownerDeptId)) {
            abort(403, 'You are not authorized to review this FDP entry.');
        }

        $data = request()->validate([
            'status' => ['required', 'in:verified,rejected'],
            'review_remarks' => ['nullable', 'string', 'max:300'],
        ]);

        $fdp->update([
            'status' => $data['status'],
            'verified_by' => (int) Auth::id(),
            'verified_at' => now(),
            'review_remarks' => ! empty($data['review_remarks']) ? trim($data['review_remarks']) : null,
        ]);

        NotificationService::notify(
            (int) $fdp->employee_id,
            $data['status'] === 'verified' ? 'FDP Verified' : 'FDP Needs Revision',
            "\"{$fdp->title}\" was marked as {$data['status']}" . (! empty($data['review_remarks']) ? ": {$data['review_remarks']}" : '.'),
            $data['status'] === 'verified' ? 'success' : 'warning',
            '/research-fdp?tab=fdp'
        );

        audit_log('fdp_review', "Marked FDP #{$fdp->id} as {$data['status']}");

        return redirect()->back()->with('success', 'FDP entry ' . $data['status'] . '.');
    }

    public function fdpCertificate(FacultyFdp $fdp)
    {
        $fdp->loadMissing('employee:id,department_id');
        $ownerDeptId = $fdp->employee?->department_id !== null ? (int) $fdp->employee->department_id : null;
        if (! $this->canAccessRecord((int) $fdp->employee_id, $ownerDeptId)) {
            abort(403, 'Unauthorized');
        }

        return AttachmentService::serve($fdp->certificate_path, $fdp->certificate_name);
    }

    public function storeResearch()
    {
        $user = Auth::user();
        $data = $this->validateResearch();

        $attachment = ['path' => null, 'name' => null];
        if (setting('field_research_document_enabled', true) && request()->hasFile('document')) {
            $attachment = AttachmentService::store(request()->file('document'), 'research-documents');
        }

        $record = ResearchRecord::create([
            'employee_id' => (int) $user->id,
            'record_type' => $data['record_type'],
            'title' => trim($data['title']),
            'publication_name' => ! empty($data['publication_name']) ? trim($data['publication_name']) : null,
            'indexing' => ! empty($data['indexing']) ? $data['indexing'] : null,
            'issn_isbn_doi' => ! empty($data['issn_isbn_doi']) ? trim($data['issn_isbn_doi']) : null,
            'publication_date' => $data['publication_date'],
            'volume_issue_pages' => ! empty($data['volume_issue_pages']) ? trim($data['volume_issue_pages']) : null,
            'author_position' => ! empty($data['author_position']) ? $data['author_position'] : null,
            'grant_amount' => (float) ($data['grant_amount'] ?? 0),
            'url' => ! empty($data['url']) ? trim($data['url']) : null,
            'document_path' => $attachment['path'],
            'document_name' => $attachment['name'],
            'status' => 'pending',
        ]);

        audit_log('research_create', "Submitted research record #{$record->id}: {$record->title}");

        return redirect()->back()->with('success', 'Research record submitted for verification.');
    }

    public function updateResearch(ResearchRecord $record)
    {
        $user = Auth::user();
        $isOwner = (int) $record->employee_id === (int) $user->id;
        if (! $user->isAdmin() && ! ($isOwner && $record->status !== 'verified')) {
            abort(403, 'You cannot edit this research record.');
        }

        $data = $this->validateResearch();

        $update = [
            'record_type' => $data['record_type'],
            'title' => trim($data['title']),
            'publication_name' => ! empty($data['publication_name']) ? trim($data['publication_name']) : null,
            'indexing' => ! empty($data['indexing']) ? $data['indexing'] : null,
            'issn_isbn_doi' => ! empty($data['issn_isbn_doi']) ? trim($data['issn_isbn_doi']) : null,
            'publication_date' => $data['publication_date'],
            'volume_issue_pages' => ! empty($data['volume_issue_pages']) ? trim($data['volume_issue_pages']) : null,
            'author_position' => ! empty($data['author_position']) ? $data['author_position'] : null,
            'grant_amount' => (float) ($data['grant_amount'] ?? 0),
            'url' => ! empty($data['url']) ? trim($data['url']) : null,
        ];

        if (! $user->isAdmin() && $record->status === 'rejected') {
            $update['status'] = 'pending';
            $update['review_remarks'] = null;
        }

        if (setting('field_research_document_enabled', true) && request()->hasFile('document')) {
            $stored = AttachmentService::store(request()->file('document'), 'research-documents');
            if ($record->document_path) {
                AttachmentService::delete($record->document_path);
            }
            $update['document_path'] = $stored['path'];
            $update['document_name'] = $stored['name'];
        }

        $record->update($update);
        audit_log('research_update', "Updated research record #{$record->id}: {$record->title}");

        return redirect()->back()->with('success', 'Research record updated.');
    }

    public function destroyResearch(ResearchRecord $record)
    {
        $user = Auth::user();
        $isOwner = (int) $record->employee_id === (int) $user->id;
        if (! $user->isAdmin() && ! ($isOwner && $record->status !== 'verified')) {
            abort(403, 'You cannot delete this research record.');
        }

        $title = $record->title;
        if ($record->document_path) {
            AttachmentService::delete($record->document_path);
        }
        $record->delete();
        audit_log('research_delete', "Deleted research record #{$record->id}: {$title}");

        return redirect()->back()->with('success', 'Research record deleted.');
    }

    public function reviewResearch(ResearchRecord $record)
    {
        $record->loadMissing('employee:id,department_id');
        $ownerDeptId = $record->employee?->department_id !== null ? (int) $record->employee->department_id : null;
        if (! $this->canReviewRecord((int) $record->employee_id, $ownerDeptId)) {
            abort(403, 'You are not authorized to review this research record.');
        }

        $data = request()->validate([
            'status' => ['required', 'in:verified,rejected'],
            'review_remarks' => ['nullable', 'string', 'max:300'],
        ]);

        $record->update([
            'status' => $data['status'],
            'verified_by' => (int) Auth::id(),
            'verified_at' => now(),
            'review_remarks' => ! empty($data['review_remarks']) ? trim($data['review_remarks']) : null,
        ]);

        NotificationService::notify(
            (int) $record->employee_id,
            $data['status'] === 'verified' ? 'Research Record Verified' : 'Research Record Needs Revision',
            "\"{$record->title}\" was marked as {$data['status']}" . (! empty($data['review_remarks']) ? ": {$data['review_remarks']}" : '.'),
            $data['status'] === 'verified' ? 'success' : 'warning',
            '/research-fdp?tab=research'
        );

        audit_log('research_review', "Marked research record #{$record->id} as {$data['status']}");

        return redirect()->back()->with('success', 'Research record ' . $data['status'] . '.');
    }

    public function researchDocument(ResearchRecord $record)
    {
        $record->loadMissing('employee:id,department_id');
        $ownerDeptId = $record->employee?->department_id !== null ? (int) $record->employee->department_id : null;
        if (! $this->canAccessRecord((int) $record->employee_id, $ownerDeptId)) {
            abort(403, 'Unauthorized');
        }

        return AttachmentService::serve($record->document_path, $record->document_name);
    }

    public function exportCsv()
    {
        $tab = request('tab') === 'research' ? 'research' : 'fdp';
        $year = (string) request('year', 'all');
        if ($year !== 'all' && ! preg_match('/^\d{4}$/', $year)) {
            $year = 'all';
        }
        $deptFilter = (string) request('department_id', '');
        $statusFilter = in_array(request('status'), ['pending', 'verified', 'rejected'], true) ? request('status') : '';

        $csvCell = static function (mixed $value): string {
            $s = (string) ($value ?? '');
            if ($s !== '' && preg_match('/\A[=+\-@\t\r]/', $s) === 1) {
                $s = "'" . $s;
            }

            return $s;
        };

        $filename = $tab === 'research'
            ? "naac_research_repository_{$year}.csv"
            : "naac_fdp_repository_{$year}.csv";

        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ];

        if ($tab === 'research') {
            $query = ResearchRecord::query()
                ->with(['employee:id,emp_id,name,department_id', 'employee.department:id,name', 'verifier:id,name'])
                ->orderByDesc('publication_date');
            $this->applyScope($query, $deptFilter);
            if ($year !== 'all') {
                $query->where('publication_date', '>=', "{$year}-01-01")->where('publication_date', '<=', "{$year}-12-31");
            }
            if ($statusFilter !== '') {
                $query->where('status', $statusFilter);
            }
            $rows = $query->get();

            audit_log('research_export', "Exported NAAC research CSV ({$year})");

            return response()->stream(function () use ($rows, $csvCell) {
                $out = fopen('php://output', 'w');
                fwrite($out, "\xEF\xBB\xBF");
                fputcsv($out, [
                    'Emp ID', 'Faculty Name', 'Department', 'Type', 'Title', 'Journal / Publisher / Agency',
                    'Indexing', 'ISSN / ISBN / DOI', 'Date', 'Vol / Issue / Pages', 'Author Role',
                    'Grant Amount (INR)', 'URL', 'Status', 'Verified By', 'Remarks',
                ]);
                foreach ($rows as $r) {
                    fputcsv($out, array_map($csvCell, [
                        $r->employee?->emp_id ?? '',
                        $r->employee?->name ?? '',
                        $r->employee?->department?->name ?? '',
                        $r->record_type,
                        $r->title,
                        $r->publication_name ?? '',
                        $r->indexing ?? '',
                        $r->issn_isbn_doi ?? '',
                        $r->publication_date?->toDateString() ?? '',
                        $r->volume_issue_pages ?? '',
                        $r->author_position ?? '',
                        number_format((float) $r->grant_amount, 2, '.', ''),
                        $r->url ?? '',
                        $r->status,
                        $r->verifier?->name ?? '',
                        $r->review_remarks ?? '',
                    ]));
                }
                fclose($out);
            }, 200, $headers);
        }

        $query = FacultyFdp::query()
            ->with(['employee:id,emp_id,name,department_id', 'employee.department:id,name', 'verifier:id,name'])
            ->orderByDesc('start_date');
        $this->applyScope($query, $deptFilter);
        if ($year !== 'all') {
            $query->where('start_date', '>=', "{$year}-01-01")->where('start_date', '<=', "{$year}-12-31");
        }
        if ($statusFilter !== '') {
            $query->where('status', $statusFilter);
        }
        $rows = $query->get();

        audit_log('fdp_export', "Exported NAAC FDP CSV ({$year})");

        return response()->stream(function () use ($rows, $csvCell) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'Emp ID', 'Faculty Name', 'Department', 'Event Type', 'Role', 'Title', 'Organizer', 'Mode',
                'Start Date', 'End Date', 'Days', 'Financial Support (INR)', 'Funding Source', 'Status', 'Verified By', 'Remarks',
            ]);
            foreach ($rows as $f) {
                fputcsv($out, array_map($csvCell, [
                    $f->employee?->emp_id ?? '',
                    $f->employee?->name ?? '',
                    $f->employee?->department?->name ?? '',
                    $f->event_type,
                    $f->role_type,
                    $f->title,
                    $f->organizer,
                    $f->mode,
                    $f->start_date?->toDateString() ?? '',
                    $f->end_date?->toDateString() ?? '',
                    $f->duration_days,
                    number_format((float) $f->financial_support_amount, 2, '.', ''),
                    $f->funding_source ?? '',
                    $f->status,
                    $f->verifier?->name ?? '',
                    $f->review_remarks ?? '',
                ]));
            }
            fclose($out);
        }, 200, $headers);
    }

    private function validateFdp(): array
    {
        return request()->validate([
            'event_type' => ['required', 'in:' . implode(',', self::FDP_EVENT_TYPES)],
            'role_type' => ['required', 'in:' . implode(',', self::FDP_ROLE_TYPES)],
            'title' => ['required', 'string', 'max:255'],
            'organizer' => ['required', 'string', 'max:200'],
            'mode' => ['required', 'in:' . implode(',', self::FDP_MODES)],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'financial_support_amount' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'funding_source' => ['nullable', 'string', 'max:120'],
            'certificate' => AttachmentService::validationRule(),
        ]);
    }

    private function validateResearch(): array
    {
        return request()->validate([
            'record_type' => ['required', 'in:' . implode(',', self::RESEARCH_TYPES)],
            'title' => ['required', 'string', 'max:300'],
            'publication_name' => ['nullable', 'string', 'max:250'],
            'indexing' => ['nullable', 'in:' . implode(',', self::INDEXING_TYPES)],
            'issn_isbn_doi' => ['nullable', 'string', 'max:150'],
            'publication_date' => ['required', 'date'],
            'volume_issue_pages' => ['nullable', 'string', 'max:100'],
            'author_position' => ['nullable', 'in:' . implode(',', self::AUTHOR_POSITIONS)],
            'grant_amount' => ['nullable', 'numeric', 'min:0', 'max:99999999'],
            'url' => ['nullable', 'url:http,https', 'max:300'],
            'document' => AttachmentService::validationRule(),
        ]);
    }
}
