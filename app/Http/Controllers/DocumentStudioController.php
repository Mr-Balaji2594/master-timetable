<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\IssuedDocument;
use App\Models\SalaryStructure;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Inertia\Inertia;

class DocumentStudioController extends Controller
{
    private const DOC_TYPES = [
        'on_duty_order' => 'On-Duty / Deputation Order',
        'service_certificate' => 'Service / Experience Certificate',
        'salary_certificate' => 'Salary Certificate',
        'exam_duty_order' => 'Exam Invigilation Duty Order',
    ];

    private function canIssue(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isOfficeAdmin());
    }

    public function index()
    {
        $user = Auth::user();
        $canIssue = $this->canIssue();

        $docs = IssuedDocument::with(['employee:id,emp_id,name,department_id', 'employee.department:id,name', 'issuer:id,name'])
            ->when(! $canIssue, fn ($q) => $q->where('employee_id', $user->id))
            ->orderByDesc('issued_at')
            ->limit(250)
            ->get()
            ->map(fn ($d) => [
                'id' => (int) $d->id,
                'doc_type' => $d->doc_type,
                'doc_label' => self::DOC_TYPES[$d->doc_type] ?? $d->doc_type,
                'reference_no' => $d->reference_no,
                'title' => $d->title,
                'employee_name' => $d->employee?->name ?? '—',
                'emp_id' => $d->employee?->emp_id ?? '',
                'department_name' => $d->employee?->department?->name ?? '—',
                'issuer_name' => $d->issuer?->name ?? 'Administration',
                'checksum' => $d->checksum,
                'short_checksum' => substr($d->checksum, 0, 12),
                'verify_url' => url("/verify-document/{$d->checksum}"),
                'issued_at' => $d->issued_at?->format('d/m/Y h:i A'),
            ]);

        $employees = $canIssue
            ? Employee::where('is_active', true)->where('role', '!=', 'admin')->orderBy('name')->get(['id', 'emp_id', 'name'])
            : collect();

        return Inertia::render('Documents/Index', [
            'documents' => $docs,
            'employees' => $employees,
            'docTypes' => self::DOC_TYPES,
            'canIssue' => $canIssue,
            'canDelete' => (bool) ($user && ($user->isAdmin() || $user->isPrincipal())),
        ]);
    }

    public function store()
    {
        if (! $this->canIssue()) {
            abort(403, 'Only Admin, Principal, or Office Admin can issue digital certificates.');
        }

        $data = request()->validate([
            'doc_type' => ['required', 'in:' . implode(',', array_keys(self::DOC_TYPES))],
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'purpose' => ['nullable', 'string', 'max:500'],
            'effective_date' => ['nullable', 'date'],
        ]);

        $emp = Employee::with('department:id,name')->findOrFail((int) $data['employee_id']);
        $docType = $data['doc_type'];
        $docLabel = self::DOC_TYPES[$docType];
        $refNo = strtoupper(substr($docType, 0, 3)) . '-' . now()->format('Ymd') . '-' . strtoupper(Str::random(4));
        $institution = (string) setting('institution_name', config('app.name', 'Master Timetable'));

        $extra = [];
        if ($docType === 'salary_certificate' && Schema::hasTable('salary_structures')) {
            $s = SalaryStructure::where('employee_id', $emp->id)->first();
            if ($s) {
                $gross = (float) $s->basic_pay + (float) $s->hra + (float) $s->da + (float) $s->ta + (float) $s->special_allowance;
                $extra['monthly_gross'] = round($gross, 2);
            }
        }

        $payload = [
            'institution' => $institution,
            'reference_no' => $refNo,
            'doc_type' => $docType,
            'doc_label' => $docLabel,
            'employee' => [
                'emp_id' => $emp->emp_id,
                'name' => $emp->name,
                'designation' => $emp->designation ?? '',
                'department' => $emp->department?->name ?? '—',
                'mode' => $emp->mode ?? 'permanent',
            ],
            'purpose' => ! empty($data['purpose']) ? trim($data['purpose']) : null,
            'effective_date' => $data['effective_date'] ?? now()->toDateString(),
            'extra' => $extra,
            'issued_by' => Auth::user()->name,
            'issued_at' => now()->toIso8601String(),
        ];

        $canonicalJson = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $checksum = hash('sha256', $canonicalJson);

        $doc = IssuedDocument::create([
            'doc_type' => $docType,
            'employee_id' => $emp->id,
            'reference_no' => $refNo,
            'title' => "{$docLabel} — {$emp->name}",
            'checksum' => $checksum,
            'payload_json' => $canonicalJson,
            'issued_by' => (int) Auth::id(),
            'issued_at' => now(),
        ]);

        audit_log('document_issue', "Issued {$docLabel} ({$refNo}) for {$emp->emp_id}");

        return redirect()->route('documents.show', $doc)->with('success', "Digital certificate {$refNo} issued and SHA-256 signed.");
    }

    public function show(IssuedDocument $document)
    {
        $user = Auth::user();
        if (! $this->canIssue() && (int) $document->employee_id !== (int) $user->id) {
            abort(403, 'Unauthorized');
        }

        return Inertia::render('Documents/Show', [
            'document' => [
                'id' => (int) $document->id,
                'reference_no' => $document->reference_no,
                'checksum' => $document->checksum,
                'verify_url' => url("/verify-document/{$document->checksum}"),
                'payload' => json_decode($document->payload_json, true),
            ],
        ]);
    }

    public function destroy(IssuedDocument $document)
    {
        $user = Auth::user();
        if (! $user || (! $user->isAdmin() && ! $user->isPrincipal())) {
            abort(403, 'Only Admin or Principal can delete issued digital certificates.');
        }

        $refNo = $document->reference_no;
        $document->delete();
        audit_log('document_delete', "Deleted issued document {$refNo}");

        return redirect()->back()->with('success', "Digital certificate {$refNo} deleted.");
    }

    public function verifyPublic(string $checksum)
    {
        $doc = IssuedDocument::where('checksum', $checksum)->first();
        $valid = $doc !== null && hash_equals($doc->checksum, hash('sha256', $doc->payload_json));

        return Inertia::render('Public/VerifyDocument', [
            'found' => $doc !== null,
            'valid' => $valid,
            'checksum' => $checksum,
            'payload' => $doc ? json_decode($doc->payload_json, true) : null,
        ]);
    }
}
