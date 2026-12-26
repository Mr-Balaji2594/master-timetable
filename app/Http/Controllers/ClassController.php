<?php

namespace App\Http\Controllers;

use App\Models\SchoolClass;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class ClassController extends Controller
{
    private function canModify(): bool
    {
        $user = Auth::user();
        return $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
    }

    public function index()
    {
        $user = Auth::user();
        SchoolClass::syncBatchPromotionsIfNeeded();

        $classes = SchoolClass::query()
            ->leftJoin('departments as dept', 'dept.id', '=', 'classes.department_id')
            ->when(!$user->isAdmin() && !$user->isPrincipal() && !$user->isVicePrincipal(), fn($q) => $q->where('classes.department_id', $user->department_id))
            ->orderByRaw("(classes.name REGEXP '^[0-9]+$') DESC, CAST(classes.name AS UNSIGNED) ASC, classes.name ASC")
            ->toBase()
            ->get([
                'classes.id', 'classes.name', 'classes.department_id', 'classes.program_type',
                'classes.batch_year', 'classes.year', 'classes.block', 'classes.floor',
                'dept.name as dept_name',
            ])
            ->map(fn($c) => [
                'id' => (int) $c->id,
                'name' => $c->name,
                'department_id' => $c->department_id !== null ? (int) $c->department_id : null,
                'program_type' => $c->program_type,
                'batch_year' => $c->batch_year,
                'year' => $c->year,
                'block' => $c->block,
                'floor' => $c->floor,
                'department' => $c->dept_name !== null ? ['id' => (int) $c->department_id, 'name' => $c->dept_name] : null,
            ]);

        $departments = collect(ReferenceCache::departments())
            ->map(fn($d) => ['id' => $d['id'], 'name' => $d['name']])
            ->values();

        return Inertia::render('Classes/Index', [
            'classes' => $classes,
            'departments' => $departments,
        ]);
    }

    public function store()
    {
        if (!$this->canModify()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'name' => 'required|string|max:255',
            'department_id' => 'required|integer|exists:departments,id',
            'program_type' => 'required|string|in:UG,PG',
            'batch_year' => 'nullable|string|max:50',
            'year' => 'nullable|string|max:20',
            'block' => 'nullable|string|in:Main,Old,New',
            'floor' => 'nullable|string|in:Ground,Floor 1,Floor 2',
        ]);

        if (empty($data['year']) && !empty($data['batch_year'])) {
            $data['year'] = SchoolClass::resolveAcademicYear($data['batch_year'], $data['program_type']);
        }

        SchoolClass::create($data);
        audit_log('class_create', "Created class: {$data['name']}");

        return redirect()->back()->with('success', 'Class created successfully');
    }

    public function update(SchoolClass $class)
    {
        if (!$this->canModify()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'name' => 'required|string|max:255',
            'department_id' => 'required|integer|exists:departments,id',
            'program_type' => 'required|string|in:UG,PG',
            'batch_year' => 'nullable|string|max:50',
            'year' => 'nullable|string|max:20',
            'block' => 'nullable|string|in:Main,Old,New',
            'floor' => 'nullable|string|in:Ground,Floor 1,Floor 2',
        ]);

        if (empty($data['year']) && !empty($data['batch_year'])) {
            $data['year'] = SchoolClass::resolveAcademicYear($data['batch_year'], $data['program_type']);
        }

        $class->update($data);
        audit_log('class_update', "Updated class: {$data['name']}");

        return redirect()->back()->with('success', 'Class updated successfully');
    }

    public function destroy(SchoolClass $class)
    {
        $user = Auth::user();
        if (!$user->isAdmin() && !$user->isPrincipal()) {
            abort(403, 'Unauthorized');
        }

        $class->delete();
        audit_log('class_delete', "Deleted class: {$class->name}");

        return redirect()->back()->with('success', 'Class deleted successfully');
    }

    public function promote()
    {
        if (!$this->canModify()) {
            abort(403, 'Unauthorized');
        }

        $updated = SchoolClass::syncBatchPromotions();
        audit_log('class_promote', "Synced batch year promotion ({$updated} class(es) updated)");

        $message = $updated > 0
            ? "Updated academic year for {$updated} class(es)."
            : 'All classes are already up to date for the current academic year.';

        return redirect()->back()->with('success', $message);
    }
}
