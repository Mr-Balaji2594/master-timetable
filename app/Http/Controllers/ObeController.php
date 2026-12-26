<?php

namespace App\Http\Controllers;

use App\Models\CoPoMapping;
use App\Models\CourseOutcome;
use App\Models\EmployeeSubject;
use App\Models\LessonPlan;
use App\Models\ProgramOutcome;
use App\Models\Subject;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class ObeController extends Controller
{
    private const BLOOM_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'];

    private function canManageAllDepts(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal());
    }

    private function canManageSubject(Subject $subject): bool
    {
        $user = Auth::user();
        if (! $user) {
            return false;
        }
        if ($this->canManageAllDepts()) {
            return true;
        }
        if ($user->actsAsHOD() && $user->managesDepartment($subject->department_id !== null ? (int) $subject->department_id : null)) {
            return true;
        }

        return EmployeeSubject::where('employee_id', $user->id)
            ->where('subject_id', $subject->id)
            ->exists();
    }

    private function canManagePo(?int $departmentId): bool
    {
        $user = Auth::user();
        if (! $user) {
            return false;
        }
        if ($this->canManageAllDepts()) {
            return true;
        }
        if ($user->actsAsHOD() && $departmentId !== null && $user->managesDepartment($departmentId)) {
            return true;
        }

        return false;
    }

    private function scopedSubjects()
    {
        $user = Auth::user();
        $query = Subject::query()
            ->with('department:id,name')
            ->orderBy('code')
            ->orderBy('name');

        if ($this->canManageAllDepts()) {
            return $query->get(['id', 'name', 'code', 'department_id', 'sem', 'sem_mode', 'year']);
        }

        if ($user->actsAsHOD()) {
            $deptIds = $user->managedDepartmentIds();
            $assignedIds = EmployeeSubject::where('employee_id', $user->id)->pluck('subject_id')->all();

            return $query->where(function ($q) use ($deptIds, $assignedIds) {
                if ($deptIds !== []) {
                    $q->whereIn('department_id', $deptIds);
                }
                if ($assignedIds !== []) {
                    $q->orWhereIn('id', $assignedIds);
                }
            })->get(['id', 'name', 'code', 'department_id', 'sem', 'sem_mode', 'year']);
        }

        $assignedIds = EmployeeSubject::where('employee_id', $user->id)->pluck('subject_id')->all();
        if ($assignedIds === []) {
            return collect();
        }

        return $query->whereIn('id', $assignedIds)->get(['id', 'name', 'code', 'department_id', 'sem', 'sem_mode', 'year']);
    }

    public function index()
    {
        $user = Auth::user();
        $tab = in_array(request('tab'), ['matrix', 'pos', 'coverage'], true) ? request('tab') : 'matrix';
        $subjects = $this->scopedSubjects();

        $selectedSubjectId = request('subject_id');
        $selectedSubject = null;
        if ($selectedSubjectId && ctype_digit((string) $selectedSubjectId)) {
            $selectedSubject = $subjects->firstWhere('id', (int) $selectedSubjectId);
        }
        if (! $selectedSubject && $subjects->isNotEmpty()) {
            $selectedSubject = $subjects->first();
        }

        $deptFilter = (string) request('department_id', '');
        $canFilterDept = $this->canManageAllDepts();
        $departments = $canFilterDept
            ? collect(ReferenceCache::departments())->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])->values()
            : collect(ReferenceCache::departments())
                ->filter(fn ($d) => $user->actsAsHOD() && in_array((int) $d['id'], $user->managedDepartmentIds(), true))
                ->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])
                ->values();

        // Load POs/PSOs applicable to the selected subject's department (or institution-wide).
        $posForSubject = collect();
        $cos = collect();
        $mappings = [];
        $coverage = [];
        $bloomSummary = [];

        if ($selectedSubject) {
            $posForSubject = ProgramOutcome::query()
                ->where(function ($q) use ($selectedSubject) {
                    $q->whereNull('department_id');
                    if ($selectedSubject->department_id !== null) {
                        $q->orWhere('department_id', (int) $selectedSubject->department_id);
                    }
                })
                ->orderBy('outcome_type')
                ->orderBy('sort_order')
                ->orderBy('code')
                ->get(['id', 'department_id', 'outcome_type', 'code', 'statement', 'sort_order']);

            $cos = CourseOutcome::where('subject_id', $selectedSubject->id)
                ->orderBy('sort_order')
                ->orderBy('code')
                ->get(['id', 'subject_id', 'code', 'statement', 'bloom_level', 'sort_order']);

            $coIds = $cos->pluck('id')->all();
            if ($coIds !== []) {
                foreach (CoPoMapping::whereIn('course_outcome_id', $coIds)->get(['course_outcome_id', 'program_outcome_id', 'level']) as $m) {
                    $mappings[$m->course_outcome_id . '_' . $m->program_outcome_id] = (int) $m->level;
                }
            }

            // Coverage analytics from LessonPlan entries for this subject.
            $activeSemester = (string) setting('academic_semester', 'Odd');
            $plans = LessonPlan::where('subject_id', $selectedSubject->id)
                ->forActiveSemester($activeSemester)
                ->toBase()
                ->get(['co_code', 'bloom_level', 'period', 'period_to', 'status']);

            $coStats = [];
            foreach ($plans as $p) {
                $span = 1;
                if ($p->period !== null && $p->period_to !== null && (int) $p->period_to > (int) $p->period) {
                    $span = ((int) $p->period_to - (int) $p->period) + 1;
                }
                $coKey = strtoupper(trim((string) ($p->co_code ?? '')));
                if ($coKey !== '') {
                    if (! isset($coStats[$coKey])) {
                        $coStats[$coKey] = ['approved' => 0, 'pending' => 0, 'total' => 0, 'topics' => 0];
                    }
                    $coStats[$coKey]['topics']++;
                    $coStats[$coKey]['total'] += $span;
                    if ($p->status === 'approved') {
                        $coStats[$coKey]['approved'] += $span;
                    } elseif (in_array($p->status, ['pending_hod', 'pending_principal'], true)) {
                        $coStats[$coKey]['pending'] += $span;
                    }
                }
                $bl = strtoupper(trim((string) ($p->bloom_level ?? '')));
                if ($bl !== '') {
                    $bloomSummary[$bl] = ($bloomSummary[$bl] ?? 0) + $span;
                }
            }

            foreach ($cos as $co) {
                $st = $coStats[strtoupper($co->code)] ?? ['approved' => 0, 'pending' => 0, 'total' => 0, 'topics' => 0];
                $coverage[] = [
                    'co_id' => (int) $co->id,
                    'code' => $co->code,
                    'statement' => $co->statement,
                    'bloom_level' => $co->bloom_level,
                    'topics' => $st['topics'],
                    'approved_hours' => $st['approved'],
                    'pending_hours' => $st['pending'],
                    'total_hours' => $st['total'],
                    'covered' => $st['total'] > 0,
                ];
            }
        }

        // All POs/PSOs visible in the PO/PSO management tab.
        $allPosQuery = ProgramOutcome::query()
            ->with('department:id,name')
            ->orderByRaw('department_id IS NOT NULL')
            ->orderBy('outcome_type')
            ->orderBy('sort_order')
            ->orderBy('code');

        if ($this->canManageAllDepts()) {
            if ($deptFilter !== '' && ctype_digit($deptFilter)) {
                $did = (int) $deptFilter;
                $allPosQuery->where(fn ($q) => $q->whereNull('department_id')->orWhere('department_id', $did));
            }
        } else {
            $deptIds = $user->actsAsHOD() ? $user->managedDepartmentIds() : array_filter([(int) $user->department_id]);
            $allPosQuery->where(function ($q) use ($deptIds) {
                $q->whereNull('department_id');
                if ($deptIds !== []) {
                    $q->orWhereIn('department_id', $deptIds);
                }
            });
        }

        $allPos = $allPosQuery->get()->map(fn ($p) => [
            'id' => (int) $p->id,
            'department_id' => $p->department_id !== null ? (int) $p->department_id : null,
            'department_name' => $p->department?->name ?? 'Institution-wide',
            'outcome_type' => $p->outcome_type,
            'code' => $p->code,
            'statement' => $p->statement,
            'sort_order' => (int) $p->sort_order,
            'can_manage' => $this->canManagePo($p->department_id !== null ? (int) $p->department_id : null),
        ])->values();

        return Inertia::render('ObeMapping/Index', [
            'tab' => $tab,
            'subjects' => $subjects->map(fn ($s) => [
                'id' => (int) $s->id,
                'code' => $s->code,
                'name' => $s->name,
                'department_id' => $s->department_id !== null ? (int) $s->department_id : null,
                'department_name' => $s->department?->name ?? '—',
                'sem' => $s->sem,
                'sem_mode' => $s->sem_mode,
            ])->values(),
            'selectedSubject' => $selectedSubject ? [
                'id' => (int) $selectedSubject->id,
                'code' => $selectedSubject->code,
                'name' => $selectedSubject->name,
                'department_id' => $selectedSubject->department_id !== null ? (int) $selectedSubject->department_id : null,
                'department_name' => $selectedSubject->department?->name ?? '—',
            ] : null,
            'cos' => $cos->values(),
            'posForSubject' => $posForSubject->values(),
            'mappings' => $mappings,
            'coverage' => $coverage,
            'bloomSummary' => $bloomSummary,
            'allPos' => $allPos,
            'departments' => $departments,
            'departmentId' => $deptFilter,
            'canManageGlobalPos' => $this->canManageAllDepts(),
            'canManageAnyPo' => $this->canManageAllDepts() || $user->actsAsHOD(),
        ]);
    }

    public function seedDefaultPos()
    {
        if (! $this->canManageAllDepts()) {
            abort(403, 'Unauthorized');
        }

        $defaults = [
            ['PO1', 'Disciplinary Knowledge: Demonstrate comprehensive knowledge and understanding of the core discipline.', 1],
            ['PO2', 'Critical Thinking & Problem Solving: Apply analytical reasoning to evaluate problems and formulate evidence-based solutions.', 2],
            ['PO3', 'Communication Skills: Communicate ideas clearly and effectively in written, oral, and digital forms.', 3],
            ['PO4', 'Ethics & Social Responsibility: Exhibit ethical conduct, inclusivity, and awareness of societal and environmental impact.', 4],
            ['PO5', 'Lifelong Learning & Digital Literacy: Use modern digital tools and engage in continuous independent learning.', 5],
        ];

        $created = 0;
        foreach ($defaults as [$code, $statement, $order]) {
            $exists = ProgramOutcome::whereNull('department_id')->where('code', $code)->exists();
            if (! $exists) {
                ProgramOutcome::create([
                    'department_id' => null,
                    'outcome_type' => 'PO',
                    'code' => $code,
                    'statement' => $statement,
                    'sort_order' => $order,
                ]);
                $created++;
            }
        }

        audit_log('obe_seed_pos', "Seeded {$created} standard institution-wide PO(s)");

        return redirect()->back()->with('success', $created > 0 ? "Added {$created} standard PO(s)." : 'Standard POs already exist.');
    }

    public function storePo()
    {
        $data = request()->validate([
            'department_id' => ['nullable', 'integer', 'exists:departments,id'],
            'outcome_type' => ['required', 'in:PO,PSO'],
            'code' => ['required', 'string', 'max:15'],
            'statement' => ['required', 'string', 'max:1000'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:999'],
        ]);

        $deptId = ! empty($data['department_id']) ? (int) $data['department_id'] : null;
        if (! $this->canManagePo($deptId)) {
            abort(403, 'You are not authorized to create outcomes for this scope.');
        }

        $code = strtoupper(trim($data['code']));
        $exists = ProgramOutcome::where('code', $code)
            ->when($deptId === null, fn ($q) => $q->whereNull('department_id'), fn ($q) => $q->where('department_id', $deptId))
            ->exists();
        if ($exists) {
            return redirect()->back()->with('error', "Outcome {$code} already exists for this scope.");
        }

        ProgramOutcome::create([
            'department_id' => $deptId,
            'outcome_type' => $data['outcome_type'],
            'code' => $code,
            'statement' => trim($data['statement']),
            'sort_order' => (int) ($data['sort_order'] ?? 0),
        ]);

        audit_log('obe_po_create', "Created {$data['outcome_type']} {$code}");

        return redirect()->back()->with('success', "{$code} added successfully.");
    }

    public function updatePo(ProgramOutcome $po)
    {
        if (! $this->canManagePo($po->department_id !== null ? (int) $po->department_id : null)) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'outcome_type' => ['required', 'in:PO,PSO'],
            'code' => ['required', 'string', 'max:15'],
            'statement' => ['required', 'string', 'max:1000'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:999'],
        ]);

        $code = strtoupper(trim($data['code']));
        $po->update([
            'outcome_type' => $data['outcome_type'],
            'code' => $code,
            'statement' => trim($data['statement']),
            'sort_order' => (int) ($data['sort_order'] ?? $po->sort_order),
        ]);

        audit_log('obe_po_update', "Updated {$po->code}");

        return redirect()->back()->with('success', "{$po->code} updated.");
    }

    public function destroyPo(ProgramOutcome $po)
    {
        if (! $this->canManagePo($po->department_id !== null ? (int) $po->department_id : null)) {
            abort(403, 'Unauthorized');
        }

        $code = $po->code;
        $po->delete();
        audit_log('obe_po_delete', "Deleted {$code}");

        return redirect()->back()->with('success', "{$code} deleted.");
    }

    public function storeCo()
    {
        $data = request()->validate([
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'code' => ['required', 'string', 'max:15'],
            'statement' => ['required', 'string', 'max:1000'],
            'bloom_level' => ['required', 'in:' . implode(',', self::BLOOM_LEVELS)],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:999'],
        ]);

        $subject = Subject::findOrFail((int) $data['subject_id']);
        if (! $this->canManageSubject($subject)) {
            abort(403, 'You are not authorized to edit outcomes for this subject.');
        }

        $code = strtoupper(trim($data['code']));
        if (CourseOutcome::where('subject_id', $subject->id)->where('code', $code)->exists()) {
            return redirect()->back()->with('error', "{$code} already exists for {$subject->code}.");
        }

        CourseOutcome::create([
            'subject_id' => $subject->id,
            'code' => $code,
            'statement' => trim($data['statement']),
            'bloom_level' => $data['bloom_level'],
            'sort_order' => (int) ($data['sort_order'] ?? 0),
        ]);

        audit_log('obe_co_create', "Created {$code} for subject {$subject->code}");

        return redirect()->back()->with('success', "{$code} added to {$subject->code}.");
    }

    public function updateCo(CourseOutcome $co)
    {
        $co->loadMissing('subject');
        if (! $co->subject || ! $this->canManageSubject($co->subject)) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'code' => ['required', 'string', 'max:15'],
            'statement' => ['required', 'string', 'max:1000'],
            'bloom_level' => ['required', 'in:' . implode(',', self::BLOOM_LEVELS)],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:999'],
        ]);

        $code = strtoupper(trim($data['code']));
        $dup = CourseOutcome::where('subject_id', $co->subject_id)
            ->where('code', $code)
            ->where('id', '!=', $co->id)
            ->exists();
        if ($dup) {
            return redirect()->back()->with('error', "{$code} already exists for this subject.");
        }

        $co->update([
            'code' => $code,
            'statement' => trim($data['statement']),
            'bloom_level' => $data['bloom_level'],
            'sort_order' => (int) ($data['sort_order'] ?? $co->sort_order),
        ]);

        audit_log('obe_co_update', "Updated CO {$co->code} (#{$co->id})");

        return redirect()->back()->with('success', "{$co->code} updated.");
    }

    public function destroyCo(CourseOutcome $co)
    {
        $co->loadMissing('subject');
        if (! $co->subject || ! $this->canManageSubject($co->subject)) {
            abort(403, 'Unauthorized');
        }

        $code = $co->code;
        $co->delete();
        audit_log('obe_co_delete', "Deleted CO {$code}");

        return redirect()->back()->with('success', "{$code} deleted.");
    }

    public function saveMatrix()
    {
        $data = request()->validate([
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'cells' => ['present', 'array'],
            'cells.*.course_outcome_id' => ['required', 'integer'],
            'cells.*.program_outcome_id' => ['required', 'integer'],
            'cells.*.level' => ['required', 'integer', 'in:0,1,2,3'],
        ]);

        $subject = Subject::findOrFail((int) $data['subject_id']);
        if (! $this->canManageSubject($subject)) {
            abort(403, 'Unauthorized');
        }

        $validCoIds = CourseOutcome::where('subject_id', $subject->id)->pluck('id')->all();
        $validPoIds = ProgramOutcome::where(function ($q) use ($subject) {
            $q->whereNull('department_id');
            if ($subject->department_id !== null) {
                $q->orWhere('department_id', (int) $subject->department_id);
            }
        })->pluck('id')->all();

        $coSet = array_flip($validCoIds);
        $poSet = array_flip($validPoIds);

        DB::transaction(function () use ($data, $coSet, $poSet) {
            foreach ($data['cells'] as $cell) {
                $coId = (int) $cell['course_outcome_id'];
                $poId = (int) $cell['program_outcome_id'];
                $level = (int) $cell['level'];

                if (! isset($coSet[$coId]) || ! isset($poSet[$poId])) {
                    continue;
                }

                if ($level === 0) {
                    CoPoMapping::where('course_outcome_id', $coId)
                        ->where('program_outcome_id', $poId)
                        ->delete();
                } else {
                    CoPoMapping::updateOrCreate(
                        ['course_outcome_id' => $coId, 'program_outcome_id' => $poId],
                        ['level' => $level]
                    );
                }
            }
        });

        audit_log('obe_matrix_save', "Updated CO-PO matrix for subject {$subject->code}");

        return redirect()->back()->with('success', "CO–PO matrix saved for {$subject->code}.");
    }

    public function exportCsv()
    {
        $subjectId = request('subject_id');
        if (! $subjectId || ! ctype_digit((string) $subjectId)) {
            abort(404, 'Subject is required.');
        }

        $subject = Subject::with('department:id,name')->findOrFail((int) $subjectId);
        if (! $this->canManageSubject($subject)) {
            abort(403, 'Unauthorized');
        }

        $pos = ProgramOutcome::where(function ($q) use ($subject) {
            $q->whereNull('department_id');
            if ($subject->department_id !== null) {
                $q->orWhere('department_id', (int) $subject->department_id);
            }
        })->orderBy('outcome_type')->orderBy('sort_order')->orderBy('code')->get();

        $cos = CourseOutcome::where('subject_id', $subject->id)
            ->orderBy('sort_order')
            ->orderBy('code')
            ->get();

        $map = [];
        if ($cos->isNotEmpty()) {
            foreach (CoPoMapping::whereIn('course_outcome_id', $cos->pluck('id')->all())->get() as $m) {
                $map[$m->course_outcome_id][$m->program_outcome_id] = (int) $m->level;
            }
        }

        $safeCode = preg_replace('/[^A-Za-z0-9_-]/', '_', (string) $subject->code);
        $filename = "co_po_matrix_{$safeCode}.csv";
        $csvCell = static function (mixed $value): string {
            $s = (string) ($value ?? '');
            if ($s !== '' && preg_match('/\A[=+\-@\t\r]/', $s) === 1) {
                $s = "'" . $s;
            }

            return $s;
        };

        audit_log('obe_export', "Exported CO-PO matrix CSV for {$subject->code}");

        return response()->stream(function () use ($cos, $pos, $map, $csvCell) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");

            $header = array_merge(['CO Code', 'Bloom Level', 'Course Outcome Statement'], $pos->pluck('code')->all());
            fputcsv($out, array_map($csvCell, $header));

            $colSums = [];
            $colCounts = [];
            foreach ($cos as $co) {
                $row = [$co->code, $co->bloom_level, $co->statement];
                foreach ($pos as $po) {
                    $val = $map[$co->id][$po->id] ?? null;
                    $row[] = $val !== null ? (string) $val : '-';
                    if ($val !== null) {
                        $colSums[$po->id] = ($colSums[$po->id] ?? 0) + $val;
                        $colCounts[$po->id] = ($colCounts[$po->id] ?? 0) + 1;
                    }
                }
                fputcsv($out, array_map($csvCell, $row));
            }

            $avgRow = ['Average', '', 'Correlation average across mapped COs'];
            foreach ($pos as $po) {
                $avgRow[] = ! empty($colCounts[$po->id])
                    ? number_format($colSums[$po->id] / $colCounts[$po->id], 2, '.', '')
                    : '-';
            }
            fputcsv($out, array_map($csvCell, $avgRow));

            fclose($out);
        }, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ]);
    }
}
