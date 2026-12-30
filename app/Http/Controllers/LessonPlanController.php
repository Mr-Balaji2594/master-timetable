<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\Employee;
use App\Models\LessonPlan;
use App\Services\AttachmentService;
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

        $hodDeptIds = $user->actsAsHOD() ? $user->managedDepartmentIds() : [];
        $deptEmployeeIds = $user->actsAsHOD()
            ? Employee::whereIn('department_id', $hodDeptIds)->pluck('id')->all()
            : null;

        $rows = LessonPlan::query()
            ->when($user->isStaff() && ! $user->hasActiveDelegation(), fn ($q) => $q->where('lesson_plans.employee_id', $user->id))
            ->when($user->actsAsHOD(), fn ($q) => $q->where(function ($q) use ($user, $deptEmployeeIds) {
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
                'lesson_plans.attachment_path',
                'lesson_plans.attachment_name',
                'lesson_plans.resource_url',
                'lesson_plans.unit',
                'lesson_plans.co_code',
                'lesson_plans.bloom_level',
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
            'attachment_name' => $p->attachment_name,
            'has_attachment' => ! empty($p->attachment_path),
            'resource_url' => $p->resource_url,
            'unit' => $p->unit,
            'co_code' => $p->co_code,
            'bloom_level' => $p->bloom_level,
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

        $activeSemester = strtolower(trim((string) setting('academic_semester', 'Odd')));

        $subjects = collect(ReferenceCache::subjects())
            ->filter(function ($s) use ($activeSemester) {
                $semMode = strtolower(trim((string) ($s['sem_mode'] ?? '')));
                if ($activeSemester === 'odd') {
                    return $semMode === '' || $semMode === 'odd';
                }

                return $semMode === $activeSemester;
            })
            ->map(fn ($s) => [
                'id' => $s['id'],
                'name' => $s['name'],
                'code' => $s['code'],
                'department_id' => $s['department_id'],
                'department' => $s['department'] ? ['id' => $s['department']['id'], 'name' => $s['department']['name']] : null,
            ])
            ->values();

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
            $assignedSubjectIds = \App\Models\EmployeeSubject::where('employee_id', $user->id)
                ->forActiveSemester()
                ->pluck('subject_id');
            $timetableSubjectIds = $myTimetable->pluck('subject_id')->filter();
            $mySubjectIds = $assignedSubjectIds->merge($timetableSubjectIds)->unique();

            if ($mySubjectIds->isEmpty()) {
                $mySubjectIds = $user->isHOD()
                    ? $subjects->whereIn('department_id', $hodDeptIds)->pluck('id')
                    : $subjects->where('department_id', $user->department_id)->pluck('id');
            }

            $mySubjectIds = $mySubjectIds->map(fn ($id) => (int) $id)->unique();
            $myClassIds = $myTimetable->pluck('class_id')->filter()->unique();
            if ($user->isHOD() && $hodDeptIds !== []) {
                $myClassIds = $myClassIds
                    ->merge($classes->whereIn('department_id', $hodDeptIds)->pluck('id'))
                    ->unique();
            }

            $myClasses = $classes->whereIn('id', $myClassIds)->values();
            $mySubjects = $subjects->whereIn('id', $mySubjectIds->all())->values();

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

        if (request()->has('entries')) {
            $payload = request()->validate([
                'entries' => 'required|array|min:1|max:50',
                'entries.*.class_id' => 'required|integer|exists:classes,id',
                'entries.*.subject_id' => 'required|integer|exists:subjects,id',
                'entries.*.day' => 'nullable|integer|between:1,6',
                'entries.*.period' => 'nullable|integer|min:1|max:6',
                'entries.*.period_to' => 'nullable|integer|min:1|max:6',
                'entries.*.semester' => 'nullable|string|max:10',
                'entries.*.topic' => 'required|string|max:255',
                'entries.*.description' => 'nullable|string',
                'entries.*.unit' => 'nullable|string|max:255',
                'entries.*.co_code' => 'nullable|string|max:15',
                'entries.*.bloom_level' => 'nullable|string|in:L1,L2,L3,L4,L5,L6',
                'entries.*.plan_date' => 'required|date',
                'entries.*.combined_classes' => 'nullable|array|max:10',
                'entries.*.combined_classes.*' => 'required|integer|exists:classes,id',
            ]);

            $defaultSemester = setting('academic_semester', 'Odd');
            $status = ($user->isHOD() || $user->isPrincipal()) ? 'pending_principal' : 'pending_hod';
            $entries = $payload['entries'];

            foreach ($entries as $idx => $entry) {
                if (!empty($entry['period_to'])) {
                    if (empty($entry['period'])) {
                        throw ValidationException::withMessages(["entries.{$idx}.period" => 'Start period is required when combining periods']);
                    }
                    if ((int) $entry['period_to'] <= (int) $entry['period']) {
                        throw ValidationException::withMessages(["entries.{$idx}.period_to" => 'End period must be after start period']);
                    }
                }
                try {
                    $this->assertPlanDateWithinEntryWindow($entry['plan_date'], $user);
                } catch (ValidationException $e) {
                    $msg = collect($e->errors())->flatten()->first() ?? 'Invalid plan date';
                    throw ValidationException::withMessages(["entries.{$idx}.plan_date" => $msg]);
                }
            }

            $createdCount = DB::transaction(function () use ($entries, $user, $defaultSemester, $status) {
                $count = 0;
                foreach ($entries as $entry) {
                    $entry['employee_id'] = $user->id;
                    $entry['semester'] = ! empty($entry['semester']) ? $entry['semester'] : $defaultSemester;
                    $entry['status'] = $status;
                    $entry = $this->stripDisabledOptionalFields($entry);

                    $plan = LessonPlan::create($entry);
                    $this->applyCombinedClasses($plan, $entry);
                    $count++;
                }
                return $count;
            });

            audit_log('lesson_plan_bulk_create', "Created {$createdCount} lesson plans");

            return redirect()->back()->with('success', "{$createdCount} lesson plan(s) created successfully");
        }

        $data = $this->validatedPlanData();
        $this->assertPlanDateWithinEntryWindow($data['plan_date'], $user);
        $data['employee_id'] = $user->id;
        $data['semester'] = ! empty($data['semester']) ? $data['semester'] : setting('academic_semester', 'Odd');
        $data['status'] = ($user->isHOD() || $user->isPrincipal()) ? 'pending_principal' : 'pending_hod';

        if (setting('field_lp_attachment_enabled', true) && request()->hasFile('attachment')) {
            $stored = AttachmentService::store(request()->file('attachment'), 'lesson-plan-attachments');
            $data['attachment_path'] = $stored['path'];
            $data['attachment_name'] = $stored['name'];
        }
        unset($data['attachment']);

        $plan = LessonPlan::create($this->stripDisabledOptionalFields($data));
        $this->applyCombinedClasses($plan, $data);
        audit_log('lesson_plan_create', "Created lesson plan: {$data['topic']}");

        return redirect()->back()->with('success', 'Lesson plan created successfully');
    }

    public function approveHod(LessonPlan $lessonPlan)
    {
        $user = Auth::user();

        if (!$user->actsAsHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $status = $lessonPlan->status ?: 'pending_hod';
        if ($status !== 'pending_hod') {
            return redirect()->back()->with('error', 'Lesson plan is already ' . $status);
        }

        if ((int) $lessonPlan->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot approve your own lesson plan');
        }

        if ($user->actsAsHOD() && ! $user->managesDepartment($lessonPlan->employee?->department_id !== null ? (int) $lessonPlan->employee->department_id : null)) {
            return redirect()->back()->with('error', 'You can only approve plans from your department');
        }

        if ($user->actsAsHOD() && setting('hod_forward_window_enabled', true)) {
            $windowDays = max(1, (int) setting('hod_forward_window_days', 3));
            $cutoff = now()->startOfDay()->subDays($windowDays - 1);
            $refDate = $lessonPlan->created_at ?? $lessonPlan->plan_date;
            if ($refDate && \Illuminate\Support\Carbon::parse($refDate)->startOfDay()->lt($cutoff)) {
                return redirect()->back()->with('error', "HOD forward/approval window ({$windowDays} days) has expired for this lesson plan. Please contact Principal/Admin.");
            }
        }

        $lessonPlan->update([
            'status' => 'pending_principal',
            'hod_approved_by' => $user->id,
            'hod_approved_at' => now(),
        ]);

        audit_log('lesson_plan_hod_approve', "HOD approved lesson plan #{$lessonPlan->id}");
        \App\Services\NotificationService::notify(
            (int) $lessonPlan->employee_id,
            'Lesson Plan Forwarded',
            "Your lesson plan \"{$lessonPlan->topic}\" was forwarded to the Principal by HOD.",
            'info',
            '/lesson-plans'
        );
        $principalIds = Employee::whereIn('role', ['principal', 'admin'])->where('is_active', true)->pluck('id');
        \App\Services\NotificationService::notifyMany(
            $principalIds,
            'Lesson Plan Pending Approval',
            "Lesson plan \"{$lessonPlan->topic}\" was forwarded by HOD and needs your approval.",
            'warning',
            '/lesson-plans'
        );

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
        \App\Services\NotificationService::notify(
            (int) $lessonPlan->employee_id,
            'Lesson Plan Approved',
            "Your lesson plan \"{$lessonPlan->topic}\" has been approved.",
            'success',
            '/lesson-plans'
        );

        return redirect()->back()->with('success', 'Lesson plan approved by Principal');
    }

    public function update(LessonPlan $lessonPlan)
    {
        $user = Auth::user();

        $isOwner = $lessonPlan->employee_id === $user->id;
        $isManagement = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
        $isDeptHod = $user->actsAsHOD() && $user->managesDepartment($lessonPlan->employee?->department_id !== null ? (int) $lessonPlan->employee->department_id : null);

        if (!$isOwner && !$isManagement && !$isDeptHod) {
            return redirect()->back()->with('error', 'You can only edit your own or your department\'s lesson plans');
        }

        if (!$user->isAdmin() && in_array($lessonPlan->status, ['approved', 'rejected'])) {
            return redirect()->back()->with('error', 'Cannot edit a lesson plan that is already ' . $lessonPlan->status);
        }

        if ($user->isStaff() && ($lessonPlan->status ?: 'pending_hod') !== 'pending_hod') {
            return redirect()->back()->with('error', 'Lesson plan can only be edited while pending HOD approval');
        }

        $data = $this->validatedPlanData();

        if (setting('field_lp_attachment_enabled', true) && request()->hasFile('attachment')) {
            $stored = AttachmentService::store(request()->file('attachment'), 'lesson-plan-attachments');
            if ($lessonPlan->attachment_path) {
                AttachmentService::delete($lessonPlan->attachment_path);
            }
            $data['attachment_path'] = $stored['path'];
            $data['attachment_name'] = $stored['name'];
        }
        unset($data['attachment']);

        $lessonPlan->update($this->stripDisabledOptionalFields($data));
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
            if (! $user->managesDepartment($lessonPlan->employee?->department_id !== null ? (int) $lessonPlan->employee->department_id : null)) {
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

        $reason = trim((string) request()->input('rejection_reason', ''));
        $reason = $reason !== '' ? mb_substr($reason, 0, 500) : null;
        $updates = ['status' => 'rejected'];
        if ($reason !== null && \Illuminate\Support\Facades\Schema::hasColumn('lesson_plans', 'rejection_reason')) {
            $updates['rejection_reason'] = $reason;
        }
        $lessonPlan->update($updates);
        audit_log('lesson_plan_reject', "Rejected lesson plan #{$lessonPlan->id}" . ($reason ? " (reason: {$reason})" : ''));
        \App\Services\NotificationService::notify(
            (int) $lessonPlan->employee_id,
            'Lesson Plan Rejected',
            "Your lesson plan \"{$lessonPlan->topic}\" was rejected." . ($reason ? " Reason: {$reason}" : ''),
            'danger',
            '/lesson-plans'
        );

        return redirect()->back()->with('success', 'Lesson plan rejected');
    }

    public function destroy(LessonPlan $lessonPlan)
    {
        $user = Auth::user();

        if ($lessonPlan->employee_id !== $user->id && !$user->isAdmin() && !$user->isPrincipal() && !$user->isHOD()) {
            return redirect()->back()->with('error', 'You are not authorized to delete this lesson plan');
        }

        if ($user->isHOD() && (int) $lessonPlan->employee_id !== (int) $user->id && ! $user->managesDepartment($lessonPlan->employee?->department_id !== null ? (int) $lessonPlan->employee->department_id : null)) {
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
        if ($lessonPlan->attachment_path) {
            AttachmentService::delete($lessonPlan->attachment_path);
        }
        $lessonPlan->delete();
        audit_log('lesson_plan_delete', "Deleted lesson plan #{$lessonPlan->id}: {$topic}");

        return redirect()->back()->with('success', 'Lesson plan deleted successfully');
    }

    public function attachment(LessonPlan $lessonPlan)
    {
        $user = Auth::user();
        $isOwner = (int) $lessonPlan->employee_id === (int) $user->id;
        $isPrivileged = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
        $isDeptHod = $user->actsAsHOD() && $user->managesDepartment($lessonPlan->employee?->department_id !== null ? (int) $lessonPlan->employee->department_id : null);

        if (! $isOwner && ! $isPrivileged && ! $isDeptHod) {
            abort(403, 'You are not authorized to view this attachment.');
        }

        return AttachmentService::serve($lessonPlan->attachment_path, $lessonPlan->attachment_name);
    }

    private function eligibleBulkQuery(array $ids)
    {
        $user = Auth::user();
        $query = LessonPlan::whereIn('id', $ids);

        // Nobody gets to bulk-approve a plan they authored themselves.
        $query->where('employee_id', '!=', $user->id);

        if (!$user->isAdmin() && !$user->isPrincipal()) {
            $deptIds = $user->managedDepartmentIds();
            $query->whereHas('employee', fn($q) => $q->whereIn('department_id', $deptIds));
        }

        return $query;
    }

    public function bulkApproveHod()
    {
        $user = Auth::user();
        if (!$user->actsAsHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $ids = request()->validate(['ids' => ['required', 'array'], 'ids.*' => ['integer']])['ids'];

        $query = $this->eligibleBulkQuery($ids)
            ->where(fn($q) => $q->whereNull('status')->orWhere('status', 'pending_hod'));

        if ($user->actsAsHOD() && setting('hod_forward_window_enabled', true)) {
            $windowDays = max(1, (int) setting('hod_forward_window_days', 3));
            $cutoff = now()->startOfDay()->subDays($windowDays - 1);
            $query->where(fn($q) => $q->whereDate('created_at', '>=', $cutoff->toDateString())->orWhere(fn($q2) => $q2->whereNull('created_at')->whereDate('plan_date', '>=', $cutoff->toDateString())));
        }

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
        if (!$user->actsAsHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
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
            'resource_url' => 'nullable|url:http,https|max:500',
            'attachment' => AttachmentService::validationRule(),
            'unit' => 'nullable|string|max:255',
            'co_code' => 'nullable|string|max:15',
            'bloom_level' => 'nullable|string|in:L1,L2,L3,L4,L5,L6',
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
     * Drop disabled optional form fields so turning a field off in Settings
     * ignores submitted values without wiping previously saved data on update.
     */
    private function stripDisabledOptionalFields(array $data): array
    {
        $map = [
            'unit' => 'field_lp_unit_enabled',
            'co_code' => 'field_lp_co_code_enabled',
            'bloom_level' => 'field_lp_bloom_level_enabled',
            'description' => 'field_lp_description_enabled',
            'resource_url' => 'field_lp_resource_url_enabled',
        ];

        foreach ($map as $field => $settingKey) {
            if (! (bool) setting($settingKey, true)) {
                unset($data[$field]);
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
        $planDay = \Illuminate\Support\Carbon::parse($planDate)->startOfDay();
        if ($planDay->gt(now()->startOfDay())) {
            throw ValidationException::withMessages([
                'plan_date' => 'Lesson plan cannot be entered for a future date.',
            ]);
        }

        if ($user->isAdmin() || ! setting('lesson_plan_entry_window_enabled', true)) {
            return;
        }

        $windowDays = max(1, (int) setting('lesson_plan_entry_window_days', 3));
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
