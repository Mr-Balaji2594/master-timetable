<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\FeedbackCampaign;
use App\Models\FeedbackResponse;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Services\ReferenceCache;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Inertia\Inertia;

class StudentFeedbackController extends Controller
{
    private function canManageAll(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal());
    }

    private function canManageCampaign(FeedbackCampaign $campaign): bool
    {
        $user = Auth::user();
        if (! $user) {
            return false;
        }
        if ($this->canManageAll()) {
            return true;
        }
        if ($user->actsAsHOD()) {
            $campaign->loadMissing('employee:id,department_id');

            return $user->managesDepartment($campaign->employee?->department_id !== null ? (int) $campaign->employee->department_id : null);
        }

        return false;
    }

    private function canViewCampaign(FeedbackCampaign $campaign): bool
    {
        $user = Auth::user();
        if (! $user) {
            return false;
        }

        return (int) $campaign->employee_id === (int) $user->id || $this->canManageCampaign($campaign);
    }

    private function applyScope($query, ?string $deptFilter): void
    {
        $user = Auth::user();
        if ($this->canManageAll()) {
            if ($deptFilter !== null && $deptFilter !== '' && ctype_digit($deptFilter)) {
                $did = (int) $deptFilter;
                $query->whereHas('employee', fn ($q) => $q->where('department_id', $did));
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
        $deptFilter = (string) request('department_id', '');
        $semesterFilter = (string) request('semester', '');

        $query = FeedbackCampaign::query()
            ->with([
                'schoolClass:id,name,year',
                'subject:id,code,name',
                'employee:id,emp_id,name,designation,department_id',
                'employee.department:id,name',
                'atrReviewer:id,name',
            ])
            ->withCount('responses')
            ->withAvg('responses as avg_overall', 'overall_score')
            ->withAvg('responses as avg_knowledge', 'q_knowledge')
            ->withAvg('responses as avg_punctuality', 'q_punctuality')
            ->withAvg('responses as avg_communication', 'q_communication')
            ->withAvg('responses as avg_syllabus', 'q_syllabus')
            ->withAvg('responses as avg_mentoring', 'q_mentoring')
            ->orderByDesc('created_at');

        $this->applyScope($query, $deptFilter);
        if (in_array($semesterFilter, ['Odd', 'Even'], true)) {
            $query->where('semester', $semesterFilter);
        }

        $campaigns = $query->limit(250)->get()->map(function ($c) use ($user) {
            $ownerDeptId = $c->employee?->department_id !== null ? (int) $c->employee->department_id : null;
            $canManage = $this->canManageAll() || ($user->actsAsHOD() && $user->managesDepartment($ownerDeptId));
            $expired = $c->expires_at && $c->expires_at->lt(now()->startOfDay());

            return [
                'id' => (int) $c->id,
                'title' => $c->title,
                'token' => $c->token,
                'feedback_url' => url("/feedback/{$c->token}"),
                'semester' => $c->semester,
                'academic_year' => $c->academic_year ?? '',
                'class_id' => $c->class_id !== null ? (int) $c->class_id : null,
                'class_name' => trim(($c->schoolClass?->name ?? '—') . ' ' . ($c->schoolClass?->year ?? '')),
                'subject_id' => $c->subject_id !== null ? (int) $c->subject_id : null,
                'subject_code' => $c->subject?->code ?? '',
                'subject_name' => $c->subject?->name ?? '—',
                'employee_id' => $c->employee_id !== null ? (int) $c->employee_id : null,
                'employee_name' => $c->employee?->name ?? '—',
                'emp_id' => $c->employee?->emp_id ?? '',
                'department_name' => $c->employee?->department?->name ?? '—',
                'is_active' => (bool) $c->is_active,
                'is_open' => (bool) $c->is_active && ! $expired && $c->responses_count < $c->max_responses,
                'expires_at' => $c->expires_at?->toDateString(),
                'max_responses' => (int) $c->max_responses,
                'responses_count' => (int) $c->responses_count,
                'avg_overall' => $c->responses_count > 0 ? round((float) $c->avg_overall, 2) : null,
                'avg_knowledge' => $c->responses_count > 0 ? round((float) $c->avg_knowledge, 2) : null,
                'avg_punctuality' => $c->responses_count > 0 ? round((float) $c->avg_punctuality, 2) : null,
                'avg_communication' => $c->responses_count > 0 ? round((float) $c->avg_communication, 2) : null,
                'avg_syllabus' => $c->responses_count > 0 ? round((float) $c->avg_syllabus, 2) : null,
                'avg_mentoring' => $c->responses_count > 0 ? round((float) $c->avg_mentoring, 2) : null,
                'atr_status' => $c->atr_status,
                'atr_notes' => $c->atr_notes ?? '',
                'atr_reviewer' => $c->atrReviewer?->name,
                'atr_at' => $c->atr_at?->format('d/m/Y h:i A'),
                'can_manage' => $canManage,
            ];
        })->values();

        $canCreate = $this->canManageAll() || $user->actsAsHOD();
        $classes = [];
        $subjects = [];
        $employees = [];
        if ($canCreate) {
            $deptIds = $this->canManageAll() ? null : $user->managedDepartmentIds();
            $classes = SchoolClass::where('year', '!=', 'Passed Out')
                ->when($deptIds !== null, fn ($q) => $q->whereIn('department_id', $deptIds))
                ->orderBy('name')->get(['id', 'name', 'year']);
            $subjects = Subject::when($deptIds !== null, fn ($q) => $q->whereIn('department_id', $deptIds))
                ->orderBy('code')->get(['id', 'code', 'name']);
            $employees = Employee::where('is_active', true)->where('role', '!=', 'admin')
                ->when($deptIds !== null, fn ($q) => $q->whereIn('department_id', $deptIds))
                ->orderBy('name')->get(['id', 'emp_id', 'name']);
        }

        $scored = $campaigns->whereNotNull('avg_overall');
        $stats = [
            'campaigns' => $campaigns->count(),
            'active' => $campaigns->where('is_open', true)->count(),
            'responses' => (int) $campaigns->sum('responses_count'),
            'avg_score' => $scored->count() > 0 ? round((float) $scored->avg('avg_overall'), 2) : null,
            'atr_pending' => $campaigns->where('atr_status', 'open')->where('responses_count', '>', 0)->count(),
        ];

        $departments = $this->canManageAll()
            ? collect(ReferenceCache::departments())->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])->values()
            : [];

        return Inertia::render('StudentFeedback/Index', [
            'campaigns' => $campaigns,
            'stats' => $stats,
            'classes' => $classes,
            'subjects' => $subjects,
            'employees' => $employees,
            'departments' => $departments,
            'departmentId' => $deptFilter,
            'semesterFilter' => $semesterFilter,
            'canCreate' => $canCreate,
            'canFilterDept' => $this->canManageAll(),
            'defaultSemester' => (string) setting('academic_semester', 'Odd'),
            'institution' => (string) setting('institution_name', config('app.name', 'Master Timetable')),
        ]);
    }

    public function store()
    {
        $user = Auth::user();
        if (! $this->canManageAll() && ! $user->actsAsHOD()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'title' => ['required', 'string', 'max:160'],
            'semester' => ['required', 'in:Odd,Even'],
            'class_id' => ['required', 'integer', 'exists:classes,id'],
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'expires_at' => ['nullable', 'date'],
            'max_responses' => ['nullable', 'integer', 'min:1', 'max:1000'],
        ]);

        $targetEmp = Employee::findOrFail((int) $data['employee_id']);
        if (! $this->canManageAll() && ! $user->managesDepartment($targetEmp->department_id !== null ? (int) $targetEmp->department_id : null)) {
            abort(403, 'You can only create feedback links for your managed department(s).');
        }

        $campaign = FeedbackCampaign::create([
            'token' => Str::random(32),
            'title' => trim($data['title']),
            'semester' => $data['semester'],
            'academic_year' => (string) setting('academic_year', ''),
            'class_id' => (int) $data['class_id'],
            'subject_id' => (int) $data['subject_id'],
            'employee_id' => $targetEmp->id,
            'is_active' => true,
            'expires_at' => ! empty($data['expires_at']) ? $data['expires_at'] : null,
            'max_responses' => (int) ($data['max_responses'] ?? 120),
            'atr_status' => 'open',
            'created_by' => (int) $user->id,
        ]);

        audit_log('feedback_campaign_create', "Created feedback campaign #{$campaign->id} for {$targetEmp->emp_id}");

        return redirect()->back()->with('success', 'Anonymous feedback link created. Share the link or QR code with students.');
    }

    public function update(FeedbackCampaign $campaign)
    {
        $user = Auth::user();
        $ownerDeptId = $campaign->employee?->department_id !== null ? (int) $campaign->employee->department_id : null;
        if (! $this->canManageAll() && ! ($user->actsAsHOD() && $user->managesDepartment($ownerDeptId))) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'title' => ['required', 'string', 'max:160'],
            'semester' => ['required', 'in:Odd,Even'],
            'class_id' => ['required', 'integer', 'exists:classes,id'],
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'expires_at' => ['nullable', 'date'],
            'max_responses' => ['nullable', 'integer', 'min:1', 'max:1000'],
        ]);

        $targetEmp = Employee::findOrFail((int) $data['employee_id']);
        if (! $this->canManageAll() && ! $user->managesDepartment($targetEmp->department_id !== null ? (int) $targetEmp->department_id : null)) {
            abort(403, 'You can only assign feedback links within your managed department(s).');
        }

        $campaign->update([
            'title' => trim($data['title']),
            'semester' => $data['semester'],
            'class_id' => (int) $data['class_id'],
            'subject_id' => (int) $data['subject_id'],
            'employee_id' => $targetEmp->id,
            'expires_at' => ! empty($data['expires_at']) ? $data['expires_at'] : null,
            'max_responses' => (int) ($data['max_responses'] ?? $campaign->max_responses ?? 120),
        ]);

        audit_log('feedback_campaign_update', "Updated feedback campaign #{$campaign->id}: {$campaign->title}");

        return redirect()->back()->with('success', 'Feedback campaign updated.');
    }

    public function toggle(FeedbackCampaign $campaign)
    {
        if (! $this->canManageCampaign($campaign)) {
            abort(403, 'Unauthorized');
        }

        $campaign->update(['is_active' => ! $campaign->is_active]);
        audit_log('feedback_campaign_toggle', "Toggled feedback campaign #{$campaign->id}");

        return redirect()->back()->with('success', $campaign->is_active ? 'Feedback link reopened.' : 'Feedback link closed.');
    }

    public function saveAtr(FeedbackCampaign $campaign)
    {
        if (! $this->canManageCampaign($campaign)) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'atr_status' => ['required', 'in:open,reviewed,closed'],
            'atr_notes' => ['required', 'string', 'max:3000'],
        ]);

        $campaign->update([
            'atr_status' => $data['atr_status'],
            'atr_notes' => trim($data['atr_notes']),
            'atr_by' => (int) Auth::id(),
            'atr_at' => now(),
        ]);

        audit_log('feedback_atr_update', "Updated ATR for feedback campaign #{$campaign->id} ({$data['atr_status']})");

        return redirect()->back()->with('success', 'Action Taken Report (ATR) saved.');
    }

    public function comments(FeedbackCampaign $campaign)
    {
        if (! $this->canViewCampaign($campaign)) {
            abort(403, 'Unauthorized');
        }

        $comments = $campaign->responses()
            ->whereNotNull('comment')
            ->where('comment', '!=', '')
            ->orderByDesc('submitted_at')
            ->limit(200)
            ->get(['id', 'overall_score', 'comment', 'submitted_at'])
            ->map(fn ($r) => [
                'id' => (int) $r->id,
                'overall_score' => (float) $r->overall_score,
                'comment' => $r->comment,
                'date' => $r->submitted_at?->format('d/m/Y') ?? '',
            ]);

        return response()->json(['comments' => $comments]);
    }

    public function destroy(FeedbackCampaign $campaign)
    {
        if (! $this->canManageCampaign($campaign)) {
            abort(403, 'Unauthorized');
        }

        $title = $campaign->title;
        $campaign->delete();
        audit_log('feedback_campaign_delete', "Deleted feedback campaign #{$campaign->id}: {$title}");

        return redirect()->back()->with('success', 'Feedback campaign deleted.');
    }

    public function exportCsv()
    {
        $deptFilter = (string) request('department_id', '');
        $query = FeedbackCampaign::query()
            ->with(['schoolClass:id,name,year', 'subject:id,code,name', 'employee:id,emp_id,name,department_id', 'employee.department:id,name', 'atrReviewer:id,name'])
            ->withCount('responses')
            ->withAvg('responses as avg_overall', 'overall_score')
            ->withAvg('responses as avg_knowledge', 'q_knowledge')
            ->withAvg('responses as avg_punctuality', 'q_punctuality')
            ->withAvg('responses as avg_communication', 'q_communication')
            ->withAvg('responses as avg_syllabus', 'q_syllabus')
            ->withAvg('responses as avg_mentoring', 'q_mentoring')
            ->orderByDesc('created_at');
        $this->applyScope($query, $deptFilter);
        $rows = $query->get();

        $csvCell = static function (mixed $value): string {
            $s = (string) ($value ?? '');
            if ($s !== '' && preg_match('/\A[=+\-@\t\r]/', $s) === 1) {
                $s = "'" . $s;
            }

            return $s;
        };

        audit_log('feedback_export', 'Exported student feedback & ATR summary CSV');

        return response()->stream(function () use ($rows, $csvCell) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'Campaign', 'Semester', 'Academic Year', 'Department', 'Class', 'Subject', 'Faculty', 'Emp ID',
                'Responses', 'Avg Overall (/5)', 'Knowledge', 'Punctuality', 'Communication', 'Syllabus Pace', 'Mentoring',
                'ATR Status', 'ATR Notes', 'ATR Reviewed By',
            ]);
            foreach ($rows as $c) {
                fputcsv($out, array_map($csvCell, [
                    $c->title,
                    $c->semester,
                    $c->academic_year ?? '',
                    $c->employee?->department?->name ?? '',
                    trim(($c->schoolClass?->name ?? '') . ' ' . ($c->schoolClass?->year ?? '')),
                    trim(($c->subject?->code ?? '') . ' ' . ($c->subject?->name ?? '')),
                    $c->employee?->name ?? '',
                    $c->employee?->emp_id ?? '',
                    $c->responses_count,
                    $c->responses_count > 0 ? number_format((float) $c->avg_overall, 2, '.', '') : '',
                    $c->responses_count > 0 ? number_format((float) $c->avg_knowledge, 2, '.', '') : '',
                    $c->responses_count > 0 ? number_format((float) $c->avg_punctuality, 2, '.', '') : '',
                    $c->responses_count > 0 ? number_format((float) $c->avg_communication, 2, '.', '') : '',
                    $c->responses_count > 0 ? number_format((float) $c->avg_syllabus, 2, '.', '') : '',
                    $c->responses_count > 0 ? number_format((float) $c->avg_mentoring, 2, '.', '') : '',
                    $c->atr_status,
                    $c->atr_notes ?? '',
                    $c->atrReviewer?->name ?? '',
                ]));
            }
            fclose($out);
        }, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="student_feedback_atr.csv"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ]);
    }

    public function publicForm(string $token)
    {
        if (! (bool) setting('module_feedback_enabled', true)) {
            abort(403, 'Student feedback is currently disabled.');
        }

        $campaign = FeedbackCampaign::with(['schoolClass:id,name,year', 'subject:id,code,name', 'employee:id,name'])
            ->withCount('responses')
            ->where('token', $token)
            ->firstOrFail();

        $expired = $campaign->expires_at && $campaign->expires_at->lt(now()->startOfDay());
        $isFull = $campaign->responses_count >= $campaign->max_responses;

        return Inertia::render('Public/FeedbackForm', [
            'institution' => (string) setting('institution_name', config('app.name', 'Master Timetable')),
            'campaign' => [
                'token' => $campaign->token,
                'title' => $campaign->title,
                'semester' => $campaign->semester,
                'class_name' => trim(($campaign->schoolClass?->name ?? '') . ' ' . ($campaign->schoolClass?->year ?? '')),
                'subject_name' => trim(($campaign->subject?->code ?? '') . ' — ' . ($campaign->subject?->name ?? '')),
                'faculty_name' => $campaign->employee?->name ?? 'Faculty',
                'is_open' => (bool) $campaign->is_active && ! $expired && ! $isFull,
                'closed_reason' => ! $campaign->is_active
                    ? 'This feedback form has been closed.'
                    : ($expired ? 'This feedback form has expired.' : ($isFull ? 'Maximum response limit reached.' : null)),
            ],
        ]);
    }

    public function publicSubmit(Request $request, string $token)
    {
        if (! (bool) setting('module_feedback_enabled', true)) {
            abort(403, 'Student feedback is currently disabled.');
        }

        $campaign = FeedbackCampaign::withCount('responses')->where('token', $token)->firstOrFail();
        $expired = $campaign->expires_at && $campaign->expires_at->lt(now()->startOfDay());
        if (! $campaign->is_active || $expired || $campaign->responses_count >= $campaign->max_responses) {
            return redirect()->back()->with('error', 'This feedback form is no longer accepting responses.');
        }

        $data = $request->validate([
            'q_knowledge' => ['required', 'integer', 'between:1,5'],
            'q_punctuality' => ['required', 'integer', 'between:1,5'],
            'q_communication' => ['required', 'integer', 'between:1,5'],
            'q_syllabus' => ['required', 'integer', 'between:1,5'],
            'q_mentoring' => ['required', 'integer', 'between:1,5'],
            'comment' => ['nullable', 'string', 'max:600'],
        ]);

        // Anonymized one-way hash to deter duplicate submissions without storing IP/PII.
        $hash = hash('sha256', implode('|', [
            $campaign->token,
            (string) $request->ip(),
            (string) $request->userAgent(),
            (string) config('app.key'),
        ]));

        $overall = round((
            (int) $data['q_knowledge']
            + (int) $data['q_punctuality']
            + (int) $data['q_communication']
            + (int) $data['q_syllabus']
            + (int) $data['q_mentoring']
        ) / 5, 2);

        try {
            FeedbackResponse::create([
                'campaign_id' => $campaign->id,
                'submission_hash' => $hash,
                'q_knowledge' => (int) $data['q_knowledge'],
                'q_punctuality' => (int) $data['q_punctuality'],
                'q_communication' => (int) $data['q_communication'],
                'q_syllabus' => (int) $data['q_syllabus'],
                'q_mentoring' => (int) $data['q_mentoring'],
                'overall_score' => $overall,
                'comment' => ! empty($data['comment']) ? trim($data['comment']) : null,
                'submitted_at' => now(),
            ]);
        } catch (QueryException) {
            return redirect()->back()->with('error', 'Feedback from this device has already been submitted for this course.');
        }

        return redirect()->back()->with('success', 'Thank you! Your anonymous feedback has been recorded.');
    }
}
