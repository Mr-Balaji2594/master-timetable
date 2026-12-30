<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Department;
use App\Models\SchoolClass;
use App\Models\Subject;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AcademicAdminController extends Controller
{
    public function departments(): JsonResponse
    {
        $items = Department::query()
            ->with('hod:id,emp_id,name')
            ->orderBy('name')
            ->get()
            ->map(fn (Department $d) => [
                'id' => $d->id,
                'code' => $d->code,
                'name' => $d->name,
                'branch_code' => $d->branch_code,
                'hod_id' => $d->hod_id,
                'staff_count' => (int) ($d->staff_count ?? 0),
                'hod_name' => $d->hod?->name,
            ])
            ->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function storeDepartment(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'code' => 'required|string|max:30|unique:departments,code',
            'branch_code' => 'nullable|string|max:30',
            'hod_id' => 'nullable|integer|exists:employees,id',
            'staff_count' => 'nullable|integer|min:0|max:500',
        ]);

        $dept = Department::create($data);
        audit_log('department_create_mobile', "Created department {$dept->code} ({$dept->name})");

        return response()->json([
            'success' => true,
            'message' => 'Department created.',
            'data' => ['id' => $dept->id],
        ], 201);
    }

    public function updateDepartment(Request $request, Department $department): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:120',
            'code' => 'sometimes|required|string|max:30|unique:departments,code,' . $department->id,
            'branch_code' => 'nullable|string|max:30',
            'hod_id' => 'nullable|integer|exists:employees,id',
            'staff_count' => 'nullable|integer|min:0|max:500',
        ]);

        $department->fill($data)->save();
        audit_log('department_update_mobile', "Updated department {$department->code}");

        return response()->json([
            'success' => true,
            'message' => 'Department updated.',
            'data' => ['id' => $department->id],
        ]);
    }

    public function destroyDepartment(Department $department): JsonResponse
    {
        if ($department->employees()->exists() || $department->classes()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot delete a department that still has staff or classes assigned.',
            ], 422);
        }

        $code = $department->code;
        $department->delete();
        audit_log('department_delete_mobile', "Deleted department {$code}");

        return response()->json(['success' => true, 'message' => 'Department deleted.']);
    }

    public function classes(Request $request): JsonResponse
    {
        $departmentId = $request->query('department_id');

        $items = SchoolClass::query()
            ->with('department:id,name')
            ->when($departmentId && is_numeric($departmentId), fn ($q) => $q->where('department_id', (int) $departmentId))
            ->orderBy('name')
            ->limit(150)
            ->get()
            ->map(fn (SchoolClass $c) => [
                'id' => $c->id,
                'name' => $c->name,
                'department_id' => $c->department_id,
                'program_type' => $c->program_type,
                'batch_year' => $c->batch_year,
                'year' => $c->year,
                'block' => $c->block,
                'floor' => $c->floor,
                'department_name' => $c->department?->name,
            ])
            ->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function storeClass(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'department_id' => 'required|integer|exists:departments,id',
            'program_type' => 'nullable|string|max:20',
            'batch_year' => 'nullable|string|max:20',
            'year' => 'nullable|string|max:20',
            'block' => 'nullable|string|max:40',
            'floor' => 'nullable|string|max:20',
        ]);

        $cls = SchoolClass::create($data);
        audit_log('class_create_mobile', "Created class {$cls->name}");

        return response()->json(['success' => true, 'message' => 'Class created.', 'data' => ['id' => $cls->id]], 201);
    }

    public function updateClass(Request $request, SchoolClass $schoolClass): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:120',
            'department_id' => 'sometimes|required|integer|exists:departments,id',
            'program_type' => 'nullable|string|max:20',
            'batch_year' => 'nullable|string|max:20',
            'year' => 'nullable|string|max:20',
            'block' => 'nullable|string|max:40',
            'floor' => 'nullable|string|max:20',
        ]);

        $schoolClass->fill($data)->save();
        audit_log('class_update_mobile', "Updated class {$schoolClass->name}");

        return response()->json(['success' => true, 'message' => 'Class updated.', 'data' => ['id' => $schoolClass->id]]);
    }

    public function destroyClass(SchoolClass $schoolClass): JsonResponse
    {
        if ($schoolClass->timetableSlots()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot delete a class that has timetable slots.',
            ], 422);
        }

        $name = $schoolClass->name;
        $schoolClass->delete();
        audit_log('class_delete_mobile', "Deleted class {$name}");

        return response()->json(['success' => true, 'message' => 'Class deleted.']);
    }

    public function subjects(Request $request): JsonResponse
    {
        $user = $request->user();
        $departmentId = $request->query('department_id');

        $query = Subject::query()
            ->forActiveSemester()
            ->with('department:id,name')
            ->when($departmentId && is_numeric($departmentId), fn ($q) => $q->where('department_id', (int) $departmentId))
            ->orderBy('code');

        $isPrivileged = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
        if (! $isPrivileged) {
            if ($user->actsAsHOD()) {
                $query->whereIn('department_id', $user->managedDepartmentIds());
            } else {
                $assignedSubIds = \App\Models\EmployeeSubject::where('employee_id', $user->id)
                    ->forActiveSemester()
                    ->pluck('subject_id');
                $timetableSubIds = \App\Models\TimetableSlot::where('employee_id', $user->id)
                    ->forActiveSemester()
                    ->pluck('subject_id')
                    ->filter();
                $subIds = $assignedSubIds->merge($timetableSubIds)->map(fn ($id) => (int) $id)->unique()->all();

                if (! empty($subIds)) {
                    $query->whereIn('id', $subIds);
                } else {
                    $query->where('department_id', $user->department_id);
                }
            }
        }

        $items = $query
            ->limit(200)
            ->get()
            ->map(fn (Subject $s) => [
                'id' => $s->id,
                'code' => $s->code,
                'name' => $s->name,
                'department_id' => $s->department_id,
                'credits' => $s->credits,
                'lecture_hours_per_week' => $s->lecture_hours_per_week,
                'year' => $s->year,
                'sem' => $s->sem,
                'sem_mode' => $s->sem_mode,
                'is_common' => (bool) $s->is_common,
                'department_name' => $s->department?->name,
            ])
            ->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function storeSubject(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => 'required|string|max:40',
            'name' => 'required|string|max:160',
            'department_id' => 'required|integer|exists:departments,id',
            'credits' => 'nullable|integer|min:0|max:12',
            'lecture_hours_per_week' => 'nullable|integer|min:0|max:20',
            'year' => 'nullable|string|max:20',
            'sem' => 'nullable|string|max:20',
            'sem_mode' => 'nullable|string|max:20',
            'is_common' => 'nullable|boolean',
        ]);

        if (empty($data['sem_mode'])) {
            $data['sem_mode'] = (string) setting('academic_semester', 'Odd');
        }

        $subject = Subject::create($data);
        audit_log('subject_create_mobile', "Created subject {$subject->code}");

        return response()->json(['success' => true, 'message' => 'Subject created.', 'data' => ['id' => $subject->id]], 201);
    }

    public function updateSubject(Request $request, Subject $subject): JsonResponse
    {
        $data = $request->validate([
            'code' => 'sometimes|required|string|max:40',
            'name' => 'sometimes|required|string|max:160',
            'department_id' => 'sometimes|required|integer|exists:departments,id',
            'credits' => 'nullable|integer|min:0|max:12',
            'lecture_hours_per_week' => 'nullable|integer|min:0|max:20',
            'year' => 'nullable|string|max:20',
            'sem' => 'nullable|string|max:20',
            'sem_mode' => 'nullable|string|max:20',
            'is_common' => 'nullable|boolean',
        ]);

        $subject->fill($data)->save();
        audit_log('subject_update_mobile', "Updated subject {$subject->code}");

        return response()->json(['success' => true, 'message' => 'Subject updated.', 'data' => ['id' => $subject->id]]);
    }

    public function destroySubject(Subject $subject): JsonResponse
    {
        if ($subject->timetableSlots()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot delete a subject that is used in timetable slots.',
            ], 422);
        }

        $code = $subject->code;
        $subject->delete();
        audit_log('subject_delete_mobile', "Deleted subject {$code}");

        return response()->json(['success' => true, 'message' => 'Subject deleted.']);
    }
}
