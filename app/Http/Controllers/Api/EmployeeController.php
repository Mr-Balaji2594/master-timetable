<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\TimetableSlot;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class EmployeeController extends Controller
{
    private function authorizeEmployeeAccess(Employee $target): void
    {
        $user = Auth::user();
        if (! $user) {
            abort(401);
        }

        if ($user->isManagement() || (int) $user->id === (int) $target->id) {
            return;
        }

        if ($user->isHOD() && $user->managesDepartment($target->department_id !== null ? (int) $target->department_id : null)) {
            return;
        }

        abort(403, 'Unauthorized');
    }

    public function subjects(Request $request)
    {
        $validated = $request->validate([
            'employee_id' => 'required|integer|exists:employees,id',
        ]);

        $employee = Employee::findOrFail($validated['employee_id']);
        $this->authorizeEmployeeAccess($employee);

        $subjects = $employee->subjects()->get(['subjects.id', 'subjects.name', 'subjects.code', 'subjects.department_id']);

        if ($subjects->isEmpty()) {
            $subjects = Subject::where('department_id', $employee->department_id)
                ->get(['id', 'name', 'code', 'department_id']);
        }

        return response()->json($subjects);
    }

    public function classes(Request $request)
    {
        $validated = $request->validate([
            'employee_id' => 'required|integer|exists:employees,id',
        ]);

        $employeeId = (int) $validated['employee_id'];
        $employee = Employee::findOrFail($employeeId);
        $this->authorizeEmployeeAccess($employee);

        $subjectIds = $employee->subjects()->pluck('subjects.id');

        if ($subjectIds->isEmpty()) {
            $subjectIds = Subject::where('department_id', $employee->department_id)->pluck('id');
        }

        $classIds = TimetableSlot::whereIn('subject_id', $subjectIds)
            ->where('employee_id', $employeeId)
            ->pluck('class_id')
            ->unique();

        $classes = SchoolClass::whereIn('id', $classIds)
            ->orWhere('department_id', $employee->department_id)
            ->get(['id', 'name', 'department_id', 'year']);

        return response()->json($classes);
    }

    public function employees(Request $request)
    {
        $user = Auth::user();
        if (! $user) {
            abort(401);
        }

        $validated = $request->validate([
            'department_id' => 'nullable|integer|exists:departments,id',
        ]);

        $query = Employee::where('is_active', true);

        if ($user->isStaff()) {
            $query->where('id', $user->id);
        } elseif ($user->isHOD()) {
            $query->whereIn('department_id', $user->managedDepartmentIds());
        }

        if (! empty($validated['department_id'])) {
            $query->where('department_id', (int) $validated['department_id']);
        }

        return response()->json($query->get(['id', 'emp_id', 'name', 'department_id']));
    }
}
