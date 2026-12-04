<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\Employee;
use App\Models\LessonPlan;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class LessonPlanController extends Controller
{
    public function index()
    {
        $user = Auth::user();

        $deptEmployeeIds = $user->isHOD()
            ? Employee::where('department_id', $user->department_id)->pluck('id')->all()
            : null;

        $rows = LessonPlan::query()
            ->when($user->isStaff(), fn ($q) => $q->where('lesson_plans.employee_id', $user->id))
            ->when($user->isHOD(), fn ($q) => $q->where(function ($q) use ($user, $deptEmployeeIds) {
                $q->where('lesson_plans.employee_id', $user->id)
                    ->orWhere(function ($w) use ($deptEmployeeIds) {
                        $w->whereIn('lesson_plans.employee_id', $deptEmployeeIds)
                            ->where(fn ($s) => $s->whereNull('lesson_plans.status')->orWhere('lesson_plans.status', 'pending_hod'));
                    });
            }))
            ->when($user->isPrincipal(), fn ($q) => $q->where(function ($q) use ($user) {
                $q->where('lesson_plans.employee_id', $user->id)
                    ->orWhere('lesson_plans.status', 'pending_principal');
            }))
            ->forActiveSemester()
            ->leftJoin('employees as emp', 'emp.id', '=', 'lesson_plans.employee_id')
            ->leftJoin('classes as cls', 'cls.id', '=', 'lesson_plans.class_id')
            ->leftJoin('departments as cls_dept', 'cls_dept.id', '=', 'cls.department_id')
            ->leftJoin('subjects as sub', 'sub.id', '=', 'lesson_plans.subject_id')
            ->leftJoin('employees as hod_emp', 'hod_emp.id', '=', 'lesson_plans.hod_approved_by')
            ->leftJoin('employees as pri_emp', 'pri_emp.id', '=', 'lesson_plans.principal_approved_by')
            ->orderByDesc('lesson_plans.plan_date')
            ->limit(500)
            ->toBase()
            ->get([
                'lesson_plans.id',
                'lesson_plans.employee_id',
                'lesson_plans.class_id',
                'lesson_plans.subject_id',
                'lesson_plans.day',
                'lesson_plans.period',
                'lesson_plans.period_to',
                'lesson_plans.semester',
                'lesson_plans.topic',
                'lesson_plans.description',
                'lesson_plans.unit',
                'lesson_plans.plan_date',
                'lesson_plans.status',
                'lesson_plans.hod_approved_by',
                'lesson_plans.hod_approved_at',
                'lesson_plans.principal_approved_by',
                'lesson_plans.principal_approved_at',
                'emp.emp_id as emp_code',
                'emp.name as emp_name',
                'cls.name as class_name',
                'cls.year as class_year',
                'cls_dept.name as class_dept_name',
                'sub.name as subject_name',
                'sub.code as subject_code',
                'hod_emp.name as hod_name',
                'pri_emp.name as pri_name',
            ]);

        $planIds = $rows->pluck('id')->all();
        $combinedByPlan = [];

        if ($planIds !== []) {
            $combinedRows = DB::table('lesson_plan_classes as lpc')
                ->join('classes as c', 'c.id', '=', 'lpc.class_id')
                ->leftJoin('departments as d', 'd.id', '=', 'c.department_id')
                ->whereIn('lpc.lesson_plan_id', $planIds)
                ->get([
                    'lpc.lesson_plan_id',
                    'c.id',
                    'c.name',
                    'c.year',
                    'd.name as dept_name',
                ]);

            foreach ($combinedRows as $c) {
                $combinedByPlan[$c->lesson_plan_id][] = [
                    'id' => (int) $c->id,
                    'name' => $c->name,
                    'department' => $c->dept_name !== null ? ['name' => $c->dept_name] : null,
                    'year' => $c->year,
                ];
            }
        }

        $plans = $rows->map(fn ($p) => [
            'id' => (int) $p->id,
            'employee_id' => (int) $p->employee_id,
            'class_id' => $p->class_id !== null ? (int) $p->class_id : null,
            'subject_id' => $p->subject_id !== null ? (int) $p->subject_id : null,
            'day' => $p->day !== null ? (int) $p->day : null,
            'period' => $p->period !== null ? (int) $p->period : null,
            'period_to' => $p->period_to !== null ? (int) $p->period_to : null,
            'semester' => $p->semester,
            'topic' => $p->topic,
            'description' => $p->description,
            'unit' => $p->unit,
            'plan_date' => $p->plan_date ? substr((string) $p->plan_date, 0, 10) : null,
            'status' => $p->status,
            'hod_approved_by' => $p->hod_approved_by !== null ? (int) $p->hod_approved_by : null,
            'hod_approved_at' => $p->hod_approved_at ? date('d/m/Y H:i:s', strtotime((string) $p->hod_approved_at)) : null,
            'principal_approved_by' => $p->principal_approved_by !== null ? (int) $p->principal_approved_by : null,
            'principal_approved_at' => $p->principal_approved_at ? date('d/m/Y H:i:s', strtotime((string) $p->principal_approved_at)) : null,
            'employee' => $p->emp_name !== null ? ['id' => (int) $p->employee_id, 'emp_id' => $p->emp_code, 'name' => $p->emp_name] : null,
            'class' => $p->class_name !== null ? [
                'id' => (int) $p->class_id,
                'name' => $p->class_name,
                'department' => $p->class_dept_name !== null ? ['name' => $p->class_dept_name] : null,
                'year' => $p->class_year,
            ] : null,
            'combined_classes' => $combinedByPlan[$p->id] ?? [],
            'subject' => $p->subject_name !== null ? ['id' => (int) $p->subject_id, 'name' => $p->subject_name, 'code' => $p->subject_code] : null,
            'hod_approver' => $p->hod_name !== null ? ['id' => (int) $p->hod_approved_by, 'name' => $p->hod_name] : null,
            'principal_approver' => $p->pri_name !== null ? ['id' => (int) $p->principal_approved_by, 'name' => $p->pri_name] : null,
        ])->all();

        $classes = collect(ReferenceCache::classes())->map(fn ($c) => [
            'id' => $c['id'],
            'name' => $c['name'],
            'department_id' => $c['department_id'],
            'year' => $c['year'],
            'department' => $c['department'] ? ['id' => $c['department']['id'], 'name' => $c['department']['name']] : null,
        ]);

        $subjects = collect(ReferenceCache::subjects())->map(fn ($s) => [
            'id' => $s['id'],
            'name' => $s['name'],
            'code' => $s['code'],
            'department_id' => $s['department_id'],
            'department' => $s['department'] ? ['id' => $s['department']['id'], 'name' => $s['department']['name']] : null,
        ]);

        // The logged-in teacher's own timetable, used to auto-fill Period,
        // Class and Subject for the selected day.
        $myTimetable = \App\Models\TimetableSlot::query()
            ->where('employee_id', $user->id)
            ->forActiveSemester()
            ->orderBy('day_of_week')
            ->orderBy('period_no')
            ->toBase()
            ->get(['day_of_week', 'period_no', 'class_id', 'subject_id', 'semester'])
            ->map(fn ($s) => [
                'day' => (int) $s->day_of_week,
                'period' => (int) $s->period_no,
                'class_id' => $s->class_id,
                'subject_id' => $s->subject_id,
                'semester' => $s->semester,
            ])
            ->values();

        // "My subjects": staff/HOD may only plan for subjects assigned to them
        // (falling back to their department when nothing is assigned yet).
        // Management keeps the full catalogue.
        $isPrivileged = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();

        if ($isPrivileged) {
            $myClasses = $classes;
            $mySubjects = $subjects;
        } else {
            $mySubjectIds = $user->subjects()->pluck('subjects.id');

            if ($mySubjectIds->isEmpty()) {
                $mySubjectIds = $subjects->where('department_id', $user->department_id)->pluck('id');
            }

            $mySubjectIds = $mySubjectIds->unique();
            $myClassIds = $myTimetable->pluck('class_id')->filter()->unique();

            $myClasses = $classes->whereIn('id', $myClassIds)->values();
            $mySubjects = $subjects->whereIn('id', $mySubjectIds)->values();

            if ($myClasses->isEmpty()) {
                $myClasses = $classes;
            }

            if ($mySubjects->isEmpty()) {
                $mySubjects = $subjects;
            }
        }

        $academicDays = AcademicCalendar::workingDayMap();

        return Inertia::render('LessonPlan/Index', [
            'plans' => $plans,
            'classes' => $classes,
            'subjects' => $subjects,
            'myClasses' => $myClasses,
            'mySubjects' => $mySubjects,
            'myTimetable' => $myTimetable,
            'academicDays' => $academicDays,
        ]);
    }

    public function store()
    {
        $user = Auth::user();

        $data = $this->validatedPlanData();
        $this->assertPlanDateWithinEntryWindow($data['plan_date'], $user);
        $data['employee_id'] = $user->id;
        $data['semester'] = ! empty($data['semester']) ? $data['semester'] : setting('academic_semester', 'Odd');
        $data['status'] = ($user->isHOD() || $user->isPrincipal()) ? 'pending_principal' : 'pending_hod';

        $plan = LessonPlan::create($data);
        $this->applyCombinedClasses($plan, $data);
        audit_log('lesson_plan_create', "Created lesson plan: {$data['topic']}");

        return redirect()->back()->with('success', 'Lesson plan created successfully');
    }

    public function approveHod(LessonPlan $lessonPlan)
    {
        $user = Auth::user();

        if (!$user->isHOD()) {
            abort(403, 'Unauthorized');
        }

        if ($lessonPlan->status !== 'pending_hod') {
            return redirect()->back()->with('error', 'Lesson plan is already ' . $lessonPlan->status);
        }

        if ($lessonPlan->employee_id === $user->id) {
            return redirect()->back()->with('error', 'You cannot approve your own lesson plan');
        }

        if ($lessonPlan->employee->department_id !== $user->department_id) {
            return redirect()->back()->with('error', 'You can only approve plans from your department');
        }

        $lessonPlan->update([
            'status' => 'pending_principal',
            'hod_approved_by' => $user->id,
            'hod_approved_at' => now(),
        ]);

        audit_log('lesson_plan_hod_approve', "HOD approved lesson plan #{$lessonPlan->id}");

        return redirect()->back()->with('success', 'Lesson plan approved by HOD');
    }

    public function approvePrincipal(LessonPlan $lessonPlan)
    {
        $user = Auth::user();
        if (!$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if (!in_array($lessonPlan->status, ['pending_hod', 'pending_principal'])) {
            return redirect()->back()->with('error', 'Lesson plan cannot be approved at this stage');
        }

        if ((int) $lessonPlan->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot approve your own lesson plan');
        }

        $lessonPlan->update([
            'status' => 'approved',
            'principal_approved_by' => $user->id,
            'principal_approved_at' => now(),
        ]);

        audit_log('lesson_plan_principal_approve', "Principal approved lesson plan #{$lessonPlan->id}");

        return redirect()->back()->with('success', 'Lesson plan approved by Principal');
    }

    public function update(LessonPlan $lessonPlan)
    {
        $user = Auth::user();

        $isOwner = $lessonPlan->employee_id === $user->id;
        $isManagement = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
        $isDeptHod = $user->isHOD() && $lessonPlan->employee->department_id === $user->department_id;

        if (!$isOwner && !$isManagement && !$isDeptHod) {
            return redirect()->back()->with('error', 'You can only edit your own or your department\'s lesson plans');
        }

        if (in_array($lessonPlan->status, ['approved', 'rejected'])) {
            return redirect()->back()->with('error', 'Cannot edit a lesson plan that is already ' . $lessonPlan->status);
        }

        if ($user->isStaff() && ($lessonPlan->status ?: 'pending_hod') !== 'pending_hod') {
            return redirect()->back()->with('error', 'Lesson plan can only be edited while pending HOD approval');
        }

        $data = $this->validatedPlanData();

        $lessonPlan->update($data);
        $this->applyCombinedClasses($lessonPlan, $data);
        audit_log('lesson_plan_update', "Updated lesson plan #{$lessonPlan->id}: {$data['topic']}");

        return redirect()->back()->with('success', 'Lesson plan updated successfully');
    }

    public function reject(LessonPlan $lessonPlan)
    {
        $user = Auth::user();

        if ($user->isHOD()) {
            if ($lessonPlan->employee_id === $user->id) {
                return redirect()->back()->with('error', 'You cannot reject your own lesson plan');
            }
            if ($lessonPlan->employee->department_id !== $user->department_id) {
                return redirect()->back()->with('error', 'You can only reject plans from your department');
            }
        } elseif (!$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if ((int) $lessonPlan->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot reject your own lesson plan');
        }

        if (in_array($lessonPlan->status, ['rejected', 'approved'])) {
            return redirect()->back()->with('error', 'Lesson plan cannot be rejected at this stage');
        }

        $lessonPlan->update(['status' => 'rejected']);
        audit_log('lesson_plan_reject', "Rejected lesson plan #{$lessonPlan->id}");

        return redirect()->back()->with('success', 'Lesson plan rejected');
    }

    public function destroy(LessonPlan $lessonPlan)
    {
        $user = Auth::user();

        if ($lessonPlan->employee_id !== $user->id && !$user->isAdmin() && !$user->isPrincipal() && !$user->isHOD()) {
            return redirect()->back()->with('error', 'You are not authorized to delete this lesson plan');
        }

        if ($user->isHOD() && $lessonPlan->employee_id !== $user->id && $lessonPlan->employee->department_id !== $user->department_id) {
            return redirect()->back()->with('error', 'You can only delete plans from your department');
        }

        $status = $lessonPlan->status ?: 'pending_hod';

        if (in_array($status, ['approved', 'rejected']) && !$user->isAdmin() && !$user->isPrincipal()) {
            return redirect()->back()->with('error', 'Cannot delete a lesson plan that is already ' . $status);
        }

        if ($user->isStaff() && $status !== 'pending_hod') {
            return redirect()->back()->with('error', 'Lesson plan can only be deleted while pending HOD approval');
        }

        $topic = $lessonPlan->topic;
        $lessonPlan->delete();
        audit_log('lesson_plan_delete', "Deleted lesson plan #{$lessonPlan->id}: {$topic}");

        return redirect()->back()->with('success', 'Lesson plan deleted successfully');
    }

    private function eligibleBulkQuery(array $ids)
    {
        $user = Auth::user();
        $query = LessonPlan::whereIn('id', $ids);

        // Nobody gets to bulk-approve a plan they authored themselves.
        $query->where('employee_id', '!=', $user->id);

        if (!$user->isAdmin() && !$user->isPrincipal()) {
            $query->whereHas('employee', fn($q) => $q->where('department_id', $user->department_id));
        }

        return $query;
    }

    public function bulkApproveHod()
    {
        $user = Auth::user();
        if (!$user->isHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $ids = request()->validate(['ids' => ['required', 'array'], 'ids.*' => ['integer']])['ids'];

        $query = $this->eligibleBulkQuery($ids)
            ->where('status', 'pending_hod');

        $now = now();
        $count = $query->update([
            'status' => 'pending_principal',
            'hod_approved_by' => $user->id,
            'hod_approved_at' => $now,
        ]);

        if ($count === 0) {
            return redirect()->back()->with('error', 'No pending plans found to forward');
        }

        audit_log('lesson_plan_bulk_hod_approve', "Bulk forwarded {$count} lesson plans to principal");

        return redirect()->back()->with('success', "Forwarded {$count} lesson plan(s) to Principal");
    }

    public function bulkApprovePrincipal()
    {
        $user = Auth::user();
        if (!$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $ids = request()->validate(['ids' => ['required', 'array'], 'ids.*' => ['integer']])['ids'];

        $query = $this->eligibleBulkQuery($ids)
            ->whereIn('status', ['pending_hod', 'pending_principal']);

        $count = $query->update([
            'status' => 'approved',
            'principal_approved_by' => $user->id,
            'principal_approved_at' => now(),
        ]);

        if ($count === 0) {
            return redirect()->back()->with('error', 'No pending plans found to approve');
        }

        audit_log('lesson_plan_bulk_principal_approve', "Bulk approved {$count} lesson plans");

        return redirect()->back()->with('success', "Approved {$count} lesson plan(s)");
    }

    public function bulkReject()
    {
        $user = Auth::user();
        if (!$user->isHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $ids = request()->validate(['ids' => ['required', 'array'], 'ids.*' => ['integer']])['ids'];

        $query = $this->eligibleBulkQuery($ids)
            ->whereNotIn('status', ['approved', 'rejected']);

        $count = $query->update(['status' => 'rejected']);

        if ($count === 0) {
            return redirect()->back()->with('error', 'No pending plans found to reject');
        }

        audit_log('lesson_plan_bulk_reject', "Bulk rejected {$count} lesson plans");

        return redirect()->back()->with('success', "Rejected {$count} lesson plan(s)");
    }

    private function validatedPlanData(): array
    {
        $data = request()->validate([
            'class_id' => 'required|integer|exists:classes,id',
            'subject_id' => 'required|integer|exists:subjects,id',
            'day' => 'nullable|integer|between:1,6',
            'period' => 'nullable|integer|min:1|max:6',
            'period_to' => 'nullable|integer|min:1|max:6',
            'semester' => 'nullable|string|max:10',
            'topic' => 'required|string|max:255',
            'description' => 'nullable|string',
            'unit' => 'nullable|string|max:255',
            'plan_date' => 'required|date',
            'combined_classes' => 'nullable|array|max:10',
            'combined_classes.*' => 'required|integer|exists:classes,id',
        ]);

        if (!empty($data['period_to'])) {
            if (empty($data['period'])) {
                throw ValidationException::withMessages(['period' => 'Start period is required when combining periods']);
            }
            if ((int) $data['period_to'] <= (int) $data['period']) {
                throw ValidationException::withMessages(['period_to' => 'End period must be after start period']);
            }
        }

        return $data;
    }

    /**
     * Non-admin users may only enter a lesson plan within 3 days of its plan_date
     * (plan date + next 2 days). After that only admin can enter it.
     */
    private function assertPlanDateWithinEntryWindow(string $planDate, $user): void
    {
        if ($user->isAdmin() || ! setting('lesson_plan_entry_window_enabled', true)) {
            return;
        }

        $windowDays = max(1, (int) setting('lesson_plan_entry_window_days', 3));
        $planDay = \Illuminate\Support\Carbon::parse($planDate)->startOfDay();
        $cutoff = now()->startOfDay()->subDays($windowDays - 1);

        if ($planDay->lt($cutoff)) {
            throw ValidationException::withMessages([
                'plan_date' => "Lesson plan can only be entered within {$windowDays} days of the plan date. Older dates require admin.",
            ]);
        }
    }

    private function applyCombinedClasses(LessonPlan $lessonPlan, array $data): void
    {
        $combinedIds = array_map('intval', $data['combined_classes'] ?? []);
        $classIds = array_merge([$data['class_id']], $combinedIds);

        if (count($classIds) !== count(array_unique($classIds))) {
            throw ValidationException::withMessages(['combined_classes' => 'A class cannot be combined with itself']);
        }

        $lessonPlan->combinedClasses()->sync($combinedIds);
    }
}
