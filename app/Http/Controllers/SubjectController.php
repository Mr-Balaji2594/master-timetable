<?php

namespace App\Http\Controllers;

use App\Models\Subject;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class SubjectController extends Controller
{
    private function canModify(): bool
    {
        $user = Auth::user();
        return $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isHOD();
    }

    public function index()
    {
        $user = Auth::user();

        $subjects = Subject::select([
                'id', 'name', 'code', 'department_id', 'credits',
                'lecture_hours_per_week', 'year', 'sem', 'sem_mode', 'is_common',
            ])
            ->with('department:id,name')
            ->when(!$user->isAdmin(), fn($q) => $q->forActiveSemester())
            ->when(!$user->isAdmin() && !$user->isPrincipal() && !$user->isVicePrincipal(), fn($q) => $q->whereIn('department_id', $user->managedDepartmentIds()))
            ->orderBy('name')
            ->get()
            ->map(fn($s) => [
                'id' => $s->id,
                'name' => $s->name,
                'code' => $s->code,
                'department_id' => $s->department_id,
                'credits' => $s->credits,
                'lecture_hours_per_week' => $s->lecture_hours_per_week,
                'year' => $s->year,
                'sem' => $s->sem,
                'sem_mode' => $s->sem_mode,
                'is_common' => $s->is_common,
                'department' => $s->department ? ['id' => $s->department->id, 'name' => $s->department->name] : null,
            ]);

        $departments = array_map(
            fn ($d) => ['id' => $d['id'], 'name' => $d['name']],
            ReferenceCache::departments()
        );

        return Inertia::render('Subjects/Index', [
            'subjects' => $subjects,
            'departments' => $departments,
        ]);
    }

    private function validateSubjectData(?Subject $existing = null): array
    {
        $uniqueCodeRule = 'required|string|max:50|unique:subjects,code';
        if ($existing) {
            $uniqueCodeRule .= ',' . $existing->id;
        }

        $data = request()->validate([
            'name' => 'required|string|max:255',
            'code' => $uniqueCodeRule,
            'department_id' => 'required|integer|exists:departments,id',
            'credits' => 'nullable|integer|min:0',
            'lecture_hours_per_week' => 'nullable|integer|min:0',
            'year' => 'nullable|string|max:10',
            'sem' => 'nullable|string|max:10',
            'sem_mode' => 'nullable|string|in:Odd,Even,odd,even',
            'is_common' => 'nullable|boolean',
        ]);

        if (!empty($data['sem_mode'])) {
            $data['sem_mode'] = ucfirst(strtolower($data['sem_mode']));
        } elseif (!empty($data['sem'])) {
            $sem = strtoupper(trim((string) $data['sem']));
            if (in_array($sem, ['I', 'III', 'V', '1', '3', '5'], true)) {
                $data['sem_mode'] = 'Odd';
            } elseif (in_array($sem, ['II', 'IV', 'VI', '2', '4', '6'], true)) {
                $data['sem_mode'] = 'Even';
            }
        }

        $user = Auth::user();
        if ($user->isHOD() && ! $user->managesDepartment(isset($data['department_id']) ? (int) $data['department_id'] : null)) {
            $data['department_id'] = $user->department_id;
        }

        return $data;
    }

    public function store()
    {
        if (!$this->canModify()) {
            abort(403, 'Unauthorized');
        }

        $data = $this->validateSubjectData();

        Subject::create($data);
        audit_log('subject_create', "Created subject: {$data['name']} ({$data['code']})");

        return redirect()->back()->with('success', 'Subject created successfully');
    }

    public function update(Subject $subject)
    {
        if (!$this->canModify()) {
            abort(403, 'Unauthorized');
        }

        $user = Auth::user();
        if ($user->isHOD() && ! $user->managesDepartment($subject->department_id !== null ? (int) $subject->department_id : null)) {
            return redirect()->back()->with('error', 'You can only update subjects in your own department');
        }

        $data = $this->validateSubjectData($subject);

        $subject->update($data);
        audit_log('subject_update', "Updated subject: {$data['name']} ({$data['code']})");

        return redirect()->back()->with('success', 'Subject updated successfully');
    }

    public function destroy(Subject $subject)
    {
        $user = Auth::user();
        if (!$user->isAdmin() && !$user->isPrincipal()) {
            abort(403, 'Unauthorized');
        }

        $subject->delete();
        audit_log('subject_delete', "Deleted subject: {$subject->name} ({$subject->code})");

        return redirect()->back()->with('success', 'Subject deleted successfully');
    }
}
