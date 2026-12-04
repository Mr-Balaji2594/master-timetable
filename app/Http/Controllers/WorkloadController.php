<?php

namespace App\Http\Controllers;

use App\Models\Department;
use App\Models\Subject;
use App\Models\Workload;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class WorkloadController extends Controller
{
    public function index()
    {
        $user = Auth::user();

        $departments = Department::where('code', '!=', '001')->orderBy('name')->get(['id', 'name']);

        $workloads = Workload::with('department:id,name')
            ->whereIn('department_id', $departments->pluck('id'))
            ->when($user->isStaff() || $user->isHOD(), fn($q) => $q->where('department_id', $user->department_id))
            ->forActiveSemester()
            ->orderBy('year')->orderBy('subject_name')->get();

        $years = Workload::select('year')->distinct()->orderBy('year')->pluck('year');

        $subjects = Subject::whereNotNull('name')
            ->when(!$user->isAdmin() && !$user->isPrincipal() && !$user->isVicePrincipal(), fn($q) => $q->where('department_id', $user->department_id))
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'department_id', 'lecture_hours_per_week']);

        return Inertia::render('Workload/Index', [
            'workloads' => $workloads,
            'years' => $years,
            'departments' => $departments,
            'subjects' => $subjects,
        ]);
    }

    public function store()
    {
        $user = Auth::user();

        $data = request()->validate([
            'year' => 'required|string|max:20',
            'sem_mode' => 'required|string|in:odd,even',
            'department_id' => 'required|integer|exists:departments,id',
            'subject_name' => 'required|string|max:255',
            'total_hours' => 'required|numeric|min:0',
        ]);

        if ($user->isStaff() || $user->isHOD()) {
            if ($data['department_id'] != $user->department_id) {
                return redirect()->back()->with('error', 'You can only add workload for your own department');
            }
        }

        Workload::create($data);
        audit_log('workload_create', "Created workload: {$data['subject_name']} - {$data['year']} - {$data['total_hours']}h");

        return redirect()->back()->with('success', 'Workload entry created successfully');
    }

    public function update(Workload $workload)
    {
        $user = Auth::user();

        $data = request()->validate([
            'year' => 'required|string|max:20',
            'sem_mode' => 'required|string|in:odd,even',
            'department_id' => 'required|integer|exists:departments,id',
            'subject_name' => 'required|string|max:255',
            'total_hours' => 'required|numeric|min:0',
        ]);

        if ($user->isStaff() || $user->isHOD()) {
            // Both the submitted department AND the row being edited must
            // belong to the caller, otherwise a HOD could rewrite another
            // department's workload by sending their own department_id.
            if ($data['department_id'] != $user->department_id
                || (int) $workload->department_id !== (int) $user->department_id) {
                return redirect()->back()->with('error', 'You can only edit workload for your own department');
            }
        }

        $workload->update($data);
        audit_log('workload_update', "Updated workload #{$workload->id}: {$data['subject_name']} - {$data['year']} - {$data['total_hours']}h");

        return redirect()->back()->with('success', 'Workload entry updated successfully');
    }

    public function destroy(Workload $workload)
    {
        $user = Auth::user();

        if ($user->isStaff() || $user->isHOD()) {
            if ((int) $workload->department_id !== (int) $user->department_id) {
                return redirect()->back()->with('error', 'You can only delete workload for your own department');
            }
        }

        $label = "{$workload->subject_name} ({$workload->year})";
        $workload->delete();
        audit_log('workload_delete', "Deleted workload #{$workload->id}: {$label}");

        return redirect()->back()->with('success', 'Workload entry deleted successfully');
    }
}
