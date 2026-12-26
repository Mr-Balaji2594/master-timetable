<?php

namespace App\Http\Controllers;

use App\Models\CommonPaperAllocation;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class CommonPaperController extends Controller
{
    public function index()
    {
        $user = Auth::user();
        $isFullAccess = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();

        $allocations = CommonPaperAllocation::query()
            ->leftJoin('classes as cls', 'cls.id', '=', 'common_paper_allocations.class_id')
            ->leftJoin('subjects as sub', 'sub.id', '=', 'common_paper_allocations.subject_id')
            ->when(!$isFullAccess, fn($q) => $q->where('sub.department_id', $user->department_id))
            ->toBase()
            ->get([
                'common_paper_allocations.id',
                'common_paper_allocations.subject_id',
                'common_paper_allocations.class_id',
                'cls.name as class_name',
            ]);

        $allCommonSubjects = collect(ReferenceCache::subjects())
            ->filter(fn($s) => !empty($s['is_common']))
            ->sortBy('name')
            ->values();

        $allocatedGrouped = $allocations->groupBy('subject_id')
            ->map(fn($group) => [
                'id' => (int) $group->first()->id,
                'slot_ids' => $group->pluck('id')->map(fn($id) => (int) $id)->toArray(),
                'subject_id' => (int) $group->first()->subject_id,
                'class_ids' => $group->pluck('class_id')->map(fn($id) => (int) $id)->toArray(),
                'classes' => $group->map(fn($a) => $a->class_name ? ['name' => $a->class_name] : null)->filter()->values(),
            ])
            ->values();

        $allocatedSubjectIds = $allocatedGrouped->pluck('subject_id')->unique()->values()->toArray();

        $commonSubjects = $allCommonSubjects->map(fn($s) => [
            'id' => $s['id'],
            'name' => $s['name'],
            'code' => $s['code'],
            'department' => $s['department'],
            'is_allocated' => in_array($s['id'], $allocatedSubjectIds),
            'allocations' => $allocatedGrouped->filter(fn($a) => $a['subject_id'] === $s['id'])->values(),
        ]);

        $classes = collect(ReferenceCache::classes())
            ->when(!$isFullAccess, fn($c) => $c->where('department_id', $user->department_id))
            ->map(fn($c) => [
                'id' => $c['id'],
                'name' => $c['name'],
                'department_id' => $c['department_id'],
                'year' => $c['year'],
                'department' => $c['department'],
            ])
            ->values();

        $commonSubjectOptions = $commonSubjects->map(fn($s) => [
            'id' => $s['id'],
            'name' => $s['name'],
            'code' => $s['code'],
        ])->values();

        return Inertia::render('CommonPapers/Index', [
            'commonSubjects' => $commonSubjects,
            'commonSubjectOptions' => $commonSubjectOptions,
            'classes' => $classes,
        ]);
    }

    public function allocate()
    {
        $user = Auth::user();
        if (!$user->isAdmin() && !$user->isPrincipal()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'subject_id' => 'required|integer|exists:subjects,id',
            'class_ids' => 'required|array',
            'class_ids.*' => 'integer|exists:classes,id',
        ]);

        $existingClassIds = CommonPaperAllocation::where('subject_id', $data['subject_id'])
            ->whereIn('class_id', $data['class_ids'])
            ->pluck('class_id')
            ->flip()
            ->all();

        $now = now();
        $rowsToInsert = [];
        foreach (array_unique($data['class_ids']) as $classId) {
            if (!isset($existingClassIds[$classId])) {
                $rowsToInsert[] = [
                    'class_id' => $classId,
                    'subject_id' => $data['subject_id'],
                    'created_at' => $now,
                ];
            }
        }

        if (!empty($rowsToInsert)) {
            CommonPaperAllocation::insert($rowsToInsert);
        }

        audit_log('common_paper_allocate', "Allocated common paper #{$data['subject_id']} to " . count($data['class_ids']) . " classes");

        return redirect()->back()->with('success', 'Common paper allocated successfully');
    }

    public function update(CommonPaperAllocation $commonPaperAllocation)
    {
        $user = Auth::user();
        if (!$user->isAdmin() && !$user->isPrincipal()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'class_ids' => 'required|array',
            'class_ids.*' => 'integer|exists:classes,id',
            'subject_id' => 'required|integer|exists:subjects,id',
        ]);

        // The subject of an allocation is fixed; ignore any tampered subject_id.
        $data['subject_id'] = $commonPaperAllocation->subject_id;

        $existingClassIds = CommonPaperAllocation::where('subject_id', $data['subject_id'])
            ->pluck('class_id')
            ->flip()
            ->all();
        $newClassIds = array_unique($data['class_ids']);

        CommonPaperAllocation::where('subject_id', $data['subject_id'])
            ->whereNotIn('class_id', $newClassIds)
            ->delete();

        $now = now();
        $rowsToInsert = [];
        foreach ($newClassIds as $classId) {
            if (!isset($existingClassIds[$classId])) {
                $rowsToInsert[] = [
                    'class_id' => $classId,
                    'subject_id' => $data['subject_id'],
                    'created_at' => $now,
                ];
            }
        }

        if (!empty($rowsToInsert)) {
            CommonPaperAllocation::insert($rowsToInsert);
        }

        audit_log('common_paper_update', "Updated common paper #{$data['subject_id']} allocation");

        return redirect()->back()->with('success', 'Common paper allocation updated successfully');
    }

    public function destroy(CommonPaperAllocation $commonPaperAllocation)
    {
        $user = Auth::user();
        if (!$user->isAdmin() && !$user->isPrincipal()) {
            abort(403, 'Unauthorized');
        }

        CommonPaperAllocation::where('subject_id', $commonPaperAllocation->subject_id)->delete();

        audit_log('common_paper_delete', "Deleted common paper allocation");

        return redirect()->back()->with('success', 'Common paper allocation deleted successfully');
    }
}
