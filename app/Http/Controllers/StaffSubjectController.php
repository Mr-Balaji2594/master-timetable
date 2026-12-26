<?php

namespace App\Http\Controllers;

use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeSubject;
use App\Models\Subject;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class StaffSubjectController extends Controller
{
    private function canAssign(): bool
    {
        $user = Auth::user();
        return $user->isAdmin() || $user->isHOD();
    }

    public function index()
    {
        $user = Auth::user();

        $isFullAccess = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
        $managedDeptIds = $user->managedDepartmentIds();

        $employees = Employee::where('is_active', true)
            ->when(!$isFullAccess, fn($q) => $q->whereIn('department_id', $managedDeptIds))
            ->orderBy('name')
            ->get(['id', 'emp_id', 'name', 'department_id']);

        $assignments = EmployeeSubject::select(['id', 'employee_id', 'subject_id', 'semester'])
            ->with([
                'employee:id,emp_id,name,department_id',
                'employee.department:id,name',
                'subject:id,name,code,department_id',
                'subject.department:id,name',
            ])
            ->forActiveSemester()
            ->when(!$isFullAccess, fn($q) => $q->whereIn('employee_id', $employees->pluck('id')))
            ->orderBy('employee_id')
            ->get()
            ->map(fn($a) => [
                'id' => $a->id,
                'employee_id' => $a->employee_id,
                'subject_id' => $a->subject_id,
                'semester' => $a->semester,
                'employee' => $a->employee ? ['id' => $a->employee->id, 'emp_id' => $a->employee->emp_id, 'name' => $a->employee->name, 'department' => $a->employee->department?->name] : null,
                'subject' => $a->subject ? [
                    'id' => $a->subject->id,
                    'name' => $a->subject->name,
                    'code' => $a->subject->code,
                    'department' => $a->subject->department ? ['id' => $a->subject->department->id, 'name' => $a->subject->department->name] : null,
                ] : null,
            ]);

        $subjects = Subject::with('department:id,name')
            ->forActiveSemester()
            ->when(!$isFullAccess && !$user->isHOD(), fn($q) => $q->whereIn('department_id', $managedDeptIds))
            ->orderBy('department_id')
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'department_id']);

        $departments = Department::orderBy('name')->get(['id', 'name']);

        return Inertia::render('StaffSubjects/Index', [
            'assignments' => $assignments,
            'employees' => $employees,
            'subjects' => $subjects,
            'departments' => $departments,
        ]);
    }

    public function store()
    {
        $user = Auth::user();
        if (!$this->canAssign()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'employee_id' => 'required|integer|exists:employees,id',
            'subject_ids' => 'required|array',
            'subject_ids.*' => 'integer|exists:subjects,id',
        ]);

        if ($user->isHOD()) {
            $employee = Employee::find($data['employee_id']);
            if ($employee === null || ! $user->managesDepartment($employee->department_id !== null ? (int) $employee->department_id : null)) {
                abort(403, 'You can only assign subjects to staff in your department.');
            }
        }

        $activeSemester = setting('academic_semester', 'Odd');

        $existingIds = EmployeeSubject::where('employee_id', $data['employee_id'])
            ->forActiveSemester($activeSemester)
            ->whereIn('subject_id', $data['subject_ids'])
            ->pluck('subject_id')
            ->flip()
            ->all();

        $now = now();
        $rowsToInsert = [];
        foreach (array_unique($data['subject_ids']) as $subjectId) {
            if (!isset($existingIds[$subjectId])) {
                $rowsToInsert[] = [
                    'employee_id' => $data['employee_id'],
                    'subject_id' => $subjectId,
                    'semester' => $activeSemester,
                    'created_at' => $now,
                ];
            }
        }

        $created = count($rowsToInsert);
        if ($created > 0) {
            EmployeeSubject::insert($rowsToInsert);
        }

        if ($created > 0) {
            audit_log('staff_subject_assign', "Assigned {$created} subject(s) to employee #{$data['employee_id']}");
            return redirect()->back()->with('success', "{$created} subject(s) assigned successfully");
        }

        return redirect()->back()->with('error', 'All selected subjects are already assigned');
    }

    public function destroy(EmployeeSubject $staffSubject)
    {
        $user = Auth::user();
        if (!$user->isAdmin() && !$user->isHOD()) {
            abort(403, 'Unauthorized');
        }

        if ($user->isHOD()
            && ! $user->managesDepartment($staffSubject->employee?->department_id !== null ? (int) $staffSubject->employee->department_id : null)) {
            abort(403, 'You can only remove subjects from staff in your department.');
        }

        $staffSubject->delete();
        audit_log('staff_subject_remove', "Removed subject assignment #{$staffSubject->id}");

        return redirect()->back()->with('success', 'Subject assignment removed successfully');
    }
}
