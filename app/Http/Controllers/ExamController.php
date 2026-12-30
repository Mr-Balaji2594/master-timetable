<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\ExamInvigilation;
use App\Models\ExamSchedule;
use App\Models\LeaveRequest;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Services\NotificationService;
use App\Services\ReferenceCache;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class ExamController extends Controller
{
    private function canManage(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin());
    }

    private function canSchedule(): bool
    {
        $user = Auth::user();

        return $this->canManage() || ($user && $user->actsAsHOD());
    }

    private function ensureClassInHodScope(?int $classId): void
    {
        $user = Auth::user();
        if ($this->canManage()) {
            return;
        }
        if (! $user || ! $user->actsAsHOD()) {
            abort(403, 'Unauthorized');
        }
        if ($classId === null) {
            abort(403, 'HODs must select a class from their own department.');
        }
        $deptId = SchoolClass::where('id', $classId)->value('department_id');
        if (! $user->managesDepartment($deptId !== null ? (int) $deptId : null)) {
            abort(403, 'HODs can only manage examinations for their own department.');
        }
    }

    public function index()
    {
        $user = Auth::user();
        $canManage = $this->canManage();
        $canSchedule = $this->canSchedule();
        $hodDeptIds = (! $canManage && $user->actsAsHOD()) ? $user->managedDepartmentIds() : null;

        $schedulesQuery = ExamSchedule::query()
            ->with([
                'schoolClass:id,name,year,department_id',
                'schoolClass.department:id,name',
                'subject:id,name,code',
                'invigilations.employee:id,emp_id,name,department_id',
                'invigilations.employee.department:id,name',
            ])
            ->orderByDesc('exam_date')
            ->orderBy('session');

        if ($hodDeptIds !== null) {
            $schedulesQuery->where(function ($q) use ($hodDeptIds, $user) {
                $q->whereHas('schoolClass', fn ($c) => $c->whereIn('department_id', $hodDeptIds))
                    ->orWhereHas('invigilations', fn ($i) => $i->where('employee_id', $user->id))
                    ->orWhere('created_by', $user->id);
            });
        } elseif (! $canManage && $user->isStaff()) {
            $schedulesQuery->whereHas('invigilations', fn ($q) => $q->where('employee_id', $user->id));
        }

        $schedules = $schedulesQuery->limit(200)->get()->map(fn ($s) => [
            'id' => (int) $s->id,
            'exam_name' => $s->exam_name,
            'exam_date' => $s->exam_date?->toDateString(),
            'session' => $s->session,
            'start_time' => $s->start_time,
            'end_time' => $s->end_time,
            'semester' => $s->semester,
            'class_id' => $s->class_id,
            'class_label' => $s->schoolClass
                ? "{$s->schoolClass->name}" . ($s->schoolClass->department ? " - {$s->schoolClass->department->name}" : '') . ($s->schoolClass->year ? " ({$s->schoolClass->year})" : '')
                : '—',
            'subject_id' => $s->subject_id,
            'subject_label' => $s->subject
                ? "{$s->subject->name}" . ($s->subject->code ? " ({$s->subject->code})" : '')
                : '—',
            'room_no' => $s->room_no,
            'notes' => $s->notes,
            'invigilations' => $s->invigilations->map(fn ($i) => [
                'id' => (int) $i->id,
                'employee_id' => (int) $i->employee_id,
                'emp_id' => $i->employee?->emp_id,
                'name' => $i->employee?->name,
                'department' => $i->employee?->department?->name ?? '—',
                'room_no' => $i->room_no ?: $s->room_no,
                'duty_role' => $i->duty_role,
                'status' => $i->status,
            ])->values(),
        ])->values();

        // Duty count balance per staff member
        $dutyCounts = ExamInvigilation::selectRaw('employee_id, COUNT(*) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id');

        $staff = collect(ReferenceCache::activeEmployees())
            ->reject(fn ($e) => in_array($e['role'] ?? '', ['admin', 'office_admin'], true))
            ->map(fn ($e) => [
                'id' => (int) $e['id'],
                'emp_id' => $e['emp_id'],
                'name' => $e['name'],
                'department' => $e['department']['name'] ?? '—',
                'duty_count' => (int) ($dutyCounts[$e['id']] ?? 0),
            ])
            ->sortBy('name')
            ->values();

        $coreDeptIds = collect(ReferenceCache::classes())
            ->pluck('department_id')
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->all();

        $departments = collect(ReferenceCache::departments())
            ->filter(fn ($d) => in_array((int) $d['id'], $coreDeptIds, true))
            ->when($hodDeptIds !== null, fn ($c) => $c->filter(fn ($d) => in_array((int) $d['id'], $hodDeptIds, true)))
            ->map(fn ($d) => [
                'id' => (int) $d['id'],
                'name' => $d['name'],
            ])
            ->values();

        $classes = collect(ReferenceCache::classes())
            ->when($hodDeptIds !== null, fn ($c) => $c->filter(fn ($cl) => in_array((int) ($cl['department_id'] ?? 0), $hodDeptIds, true)))
            ->map(fn ($c) => [
                'id' => $c['id'],
                'year' => $c['year'] ?? null,
                'department_id' => $c['department_id'] ?? null,
                'label' => "{$c['name']} - " . ($c['department']['name'] ?? '') . " - {$c['year']}",
            ])->values();

        $subjects = collect(ReferenceCache::subjects())->map(function ($s) {
            $yearNorm = strtoupper(trim((string) ($s['year'] ?? '')));
            $isYear1or2 = $yearNorm === '' || in_array($yearNorm, ['I', 'II', '1', '2', 'I YEAR', 'II YEAR', '1ST YEAR', '2ND YEAR'], true);
            $nameLower = strtolower((string) ($s['name'] ?? ''));
            $isLangCommon = $isYear1or2 && (bool) preg_match('/\b(tamil|english)\b/i', $nameLower);
            $isCommon = (bool) ($s['is_common'] ?? false) || $isLangCommon;

            return [
                'id' => $s['id'],
                'department_id' => $s['department_id'] ?? null,
                'year' => $s['year'] ?? null,
                'is_common' => $isCommon,
                'is_lang_common' => $isLangCommon,
                'sem_mode' => $s['sem_mode'] ?? null,
                'label' => "{$s['name']}" . ($s['code'] ? " ({$s['code']})" : '') . ($isCommon ? ' [Common]' : ''),
            ];
        })->values();

        $myDuties = $schedules->flatMap(function ($s) use ($user) {
            return collect($s['invigilations'])
                ->where('employee_id', (int) $user->id)
                ->map(fn ($d) => array_merge($d, [
                    'exam_name' => $s['exam_name'],
                    'exam_date' => $s['exam_date'],
                    'session' => $s['session'],
                    'start_time' => $s['start_time'],
                    'end_time' => $s['end_time'],
                    'subject_label' => $s['subject_label'],
                    'class_label' => $s['class_label'],
                ]));
        })->values();

        return Inertia::render('Exams/Index', [
            'schedules' => $schedules,
            'myDuties' => $myDuties,
            'staff' => $staff,
            'departments' => $departments,
            'classes' => $classes,
            'subjects' => $subjects,
            'defaultSemester' => setting('academic_semester', 'Odd'),
            'canManage' => $canManage,
            'canSchedule' => $canSchedule,
        ]);
    }

    public function store()
    {
        if (! $this->canSchedule()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'exam_name' => ['required', 'string', 'max:120'],
            'exam_date' => ['required', 'date'],
            'session' => ['required', 'in:FN,AN'],
            'start_time' => ['nullable', 'string', 'max:8'],
            'end_time' => ['nullable', 'string', 'max:8'],
            'semester' => ['nullable', 'string', 'max:10'],
            'class_id' => ['nullable', 'integer', 'exists:classes,id'],
            'subject_id' => ['nullable', 'integer', 'exists:subjects,id'],
            'room_no' => ['nullable', 'string', 'max:40'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $this->ensureClassInHodScope(isset($data['class_id']) ? (int) $data['class_id'] : null);

        $schedule = ExamSchedule::create([
            ...$data,
            'semester' => $data['semester'] ?? setting('academic_semester', 'Odd'),
            'created_by' => (int) Auth::id(),
        ]);

        audit_log('exam_schedule_create', "Created exam schedule #{$schedule->id}: {$schedule->exam_name}");

        return redirect()->back()->with('success', 'Exam schedule added.');
    }

    public function storeBulk()
    {
        if (! $this->canSchedule()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'exam_name' => ['required', 'string', 'max:120'],
            'session' => ['required', 'in:FN,AN'],
            'start_time' => ['nullable', 'string', 'max:8'],
            'end_time' => ['nullable', 'string', 'max:8'],
            'semester' => ['nullable', 'string', 'max:10'],
            'class_id' => ['nullable', 'integer', 'exists:classes,id'],
            'room_no' => ['nullable', 'string', 'max:40'],
            'notes' => ['nullable', 'string', 'max:300'],
            'days' => ['required', 'array', 'min:1', 'max:30'],
            'days.*.exam_date' => ['required', 'date'],
            'days.*.subject_id' => ['nullable', 'integer', 'exists:subjects,id'],
            'days.*.session' => ['nullable', 'in:FN,AN'],
            'days.*.room_no' => ['nullable', 'string', 'max:40'],
        ]);

        $this->ensureClassInHodScope(isset($data['class_id']) ? (int) $data['class_id'] : null);

        $semester = $data['semester'] ?? setting('academic_semester', 'Odd');
        $now = now();
        $userId = (int) Auth::id();
        $rows = [];

        foreach ($data['days'] as $dayRow) {
            if (empty($dayRow['subject_id'])) {
                continue;
            }
            $rows[] = [
                'exam_name' => $data['exam_name'],
                'exam_date' => $dayRow['exam_date'],
                'session' => $dayRow['session'] ?? $data['session'],
                'start_time' => $data['start_time'] ?? null,
                'end_time' => $data['end_time'] ?? null,
                'semester' => $semester,
                'class_id' => $data['class_id'] ?? null,
                'subject_id' => (int) $dayRow['subject_id'],
                'room_no' => $dayRow['room_no'] ?? ($data['room_no'] ?? null),
                'notes' => $data['notes'] ?? null,
                'created_by' => $userId,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows === []) {
            return redirect()->back()->with('error', 'Please select at least one subject for the multi-day exam schedule.');
        }

        DB::transaction(function () use ($rows) {
            foreach (array_chunk($rows, 100) as $chunk) {
                ExamSchedule::insert($chunk);
            }
        });

        $created = count($rows);
        audit_log('exam_schedule_bulk_create', "Created {$created} exam schedule(s) for {$data['exam_name']}");

        return redirect()->back()->with('success', "Created {$created} exam schedule(s) for {$data['exam_name']}.");
    }

    public function update(ExamSchedule $examSchedule)
    {
        if (! $this->canSchedule()) {
            abort(403, 'Unauthorized');
        }

        $this->ensureClassInHodScope($examSchedule->class_id !== null ? (int) $examSchedule->class_id : null);

        $data = request()->validate([
            'exam_name' => ['required', 'string', 'max:120'],
            'exam_date' => ['required', 'date'],
            'session' => ['required', 'in:FN,AN'],
            'start_time' => ['nullable', 'string', 'max:8'],
            'end_time' => ['nullable', 'string', 'max:8'],
            'semester' => ['nullable', 'string', 'max:10'],
            'class_id' => ['nullable', 'integer', 'exists:classes,id'],
            'subject_id' => ['nullable', 'integer', 'exists:subjects,id'],
            'room_no' => ['nullable', 'string', 'max:40'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $this->ensureClassInHodScope(isset($data['class_id']) ? (int) $data['class_id'] : null);

        $examSchedule->update([
            ...$data,
            'semester' => $data['semester'] ?? $examSchedule->semester ?? setting('academic_semester', 'Odd'),
        ]);

        audit_log('exam_schedule_update', "Updated exam schedule #{$examSchedule->id}: {$examSchedule->exam_name}");

        return redirect()->back()->with('success', 'Exam schedule updated.');
    }

    public function destroy(ExamSchedule $examSchedule)
    {
        if (! $this->canSchedule()) {
            abort(403, 'Unauthorized');
        }

        $this->ensureClassInHodScope($examSchedule->class_id !== null ? (int) $examSchedule->class_id : null);

        $name = $examSchedule->exam_name;
        $examSchedule->delete();
        audit_log('exam_schedule_delete', "Deleted exam schedule #{$examSchedule->id}: {$name}");

        return redirect()->back()->with('success', 'Exam schedule deleted.');
    }

    public function assignInvigilator(ExamSchedule $examSchedule)
    {
        if (! $this->canManage()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'room_no' => ['nullable', 'string', 'max:40'],
            'duty_role' => ['required', 'in:chief,invigilator,reliever'],
        ]);

        // Prevent double-booking same date + session
        $clash = ExamInvigilation::where('employee_id', (int) $data['employee_id'])
            ->whereHas('schedule', fn ($q) => $q
                ->whereDate('exam_date', $examSchedule->exam_date)
                ->where('session', $examSchedule->session)
                ->where('id', '!=', $examSchedule->id))
            ->exists();

        if ($clash) {
            return redirect()->back()->with('error', 'This staff member is already assigned to another exam in the same date & session.');
        }

        ExamInvigilation::updateOrCreate(
            [
                'exam_schedule_id' => $examSchedule->id,
                'employee_id' => (int) $data['employee_id'],
            ],
            [
                'room_no' => $data['room_no'] ?: $examSchedule->room_no,
                'duty_role' => $data['duty_role'],
                'status' => 'assigned',
            ]
        );

        NotificationService::notify(
            (int) $data['employee_id'],
            'Exam Invigilation Duty',
            "Assigned {$data['duty_role']} duty for {$examSchedule->exam_name} on {$examSchedule->exam_date->toDateString()} ({$examSchedule->session}).",
            'info',
            '/exams'
        );

        audit_log('exam_invigilation_assign', "Assigned employee #{$data['employee_id']} to exam #{$examSchedule->id}");

        return redirect()->back()->with('success', 'Invigilator assigned and notified.');
    }

    public function autoAssign(ExamSchedule $examSchedule)
    {
        if (! $this->canManage()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'count' => ['required', 'integer', 'min:1', 'max:20'],
            'duty_role' => ['nullable', 'in:chief,invigilator,reliever'],
        ]);

        $needed = (int) $data['count'];
        $role = $data['duty_role'] ?? 'invigilator';
        $dateStr = $examSchedule->exam_date->toDateString();

        // Busy in same date + session
        $busyIds = ExamInvigilation::whereHas('schedule', fn ($q) => $q
            ->whereDate('exam_date', $dateStr)
            ->where('session', $examSchedule->session))
            ->pluck('employee_id')
            ->all();

        // On approved leave that date
        $onLeaveIds = LeaveRequest::where('status', 'approved')
            ->whereNotIn('nature', ['early_permission', 'late_permission'])
            ->whereDate('leave_date', '<=', $dateStr)
            ->where(fn ($q) => $q->whereDate('due_date', '>=', $dateStr)
                ->orWhere(fn ($q2) => $q2->whereNull('due_date')->whereDate('leave_date', '=', $dateStr)))
            ->pluck('employee_id')
            ->all();

        $excludeIds = array_unique(array_merge($busyIds, $onLeaveIds));

        $totalCounts = ExamInvigilation::selectRaw('employee_id, COUNT(*) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id');

        $candidates = Employee::query()
            ->where('is_active', true)
            ->whereNotIn('role', ['admin', 'office_admin', 'principal', 'vice_principal'])
            ->when($excludeIds !== [], fn ($q) => $q->whereNotIn('id', $excludeIds))
            ->get(['id', 'name'])
            ->sortBy(fn ($e) => [(int) ($totalCounts[$e->id] ?? 0), strtolower($e->name)])
            ->take($needed)
            ->values();

        if ($candidates->isEmpty()) {
            return redirect()->back()->with('error', 'No free eligible staff available for this exam slot.');
        }

        $now = now();
        $rows = [];
        $ids = [];
        foreach ($candidates as $emp) {
            $ids[] = (int) $emp->id;
            $rows[] = [
                'exam_schedule_id' => $examSchedule->id,
                'employee_id' => (int) $emp->id,
                'room_no' => $examSchedule->room_no,
                'duty_role' => $role,
                'status' => 'assigned',
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        ExamInvigilation::insert($rows);

        NotificationService::notifyMany(
            $ids,
            'Exam Invigilation Duty',
            "Auto-assigned {$role} duty for {$examSchedule->exam_name} on {$dateStr} ({$examSchedule->session}).",
            'info',
            '/exams'
        );

        audit_log('exam_invigilation_auto', "Auto-assigned " . count($rows) . " invigilator(s) to exam #{$examSchedule->id}");

        return redirect()->back()->with('success', 'Auto-assigned ' . count($rows) . ' balanced invigilator(s).');
    }

    public function autoAssignAll()
    {
        if (! $this->canManage()) {
            abort(403, 'Unauthorized');
        }

        $perExam = max(1, min(10, (int) request('count', 1)));
        $role = in_array(request('duty_role'), ['chief', 'invigilator', 'reliever'], true)
            ? request('duty_role')
            : 'invigilator';
        $scope = request('scope') === 'upcoming' ? 'upcoming' : 'all';
        $replace = filter_var(request('replace', false), FILTER_VALIDATE_BOOLEAN);

        $schedulesQuery = ExamSchedule::withCount('invigilations')
            ->orderBy('exam_date')
            ->orderBy('session');

        if ($scope === 'upcoming') {
            $schedulesQuery->whereDate('exam_date', '>=', now()->toDateString());
        }

        $allScoped = $schedulesQuery->get();
        if ($allScoped->isEmpty()) {
            $totalExams = ExamSchedule::count();

            return redirect()->back()->with(
                'error',
                $scope === 'upcoming' && $totalExams > 0
                    ? "No upcoming exam schedules found ({$totalExams} past exam(s) exist). Change Exam Scope to \"All exams\" to assign them."
                    : 'No exam schedules found. Please add or import exam slots first.'
            );
        }

        $schedules = $replace
            ? $allScoped->values()
            : $allScoped->filter(fn ($s) => (int) $s->invigilations_count < $perExam)->values();

        if ($schedules->isEmpty()) {
            return redirect()->back()->with(
                'error',
                'All selected exams already have at least ' . $perExam . ' invigilator(s). Increase the count or enable "Replace & rebalance all".'
            );
        }

        $staffList = Employee::query()
            ->where('is_active', true)
            ->whereNotIn('role', ['admin', 'office_admin', 'principal', 'vice_principal'])
            ->get(['id', 'name']);

        if ($staffList->isEmpty()) {
            return redirect()->back()->with('error', 'No eligible faculty found for exam duty.');
        }

        $replaceIds = $replace ? $schedules->pluck('id')->all() : [];

        $totalCounts = ExamInvigilation::query()
            ->when($replaceIds !== [], fn ($q) => $q->whereNotIn('exam_schedule_id', $replaceIds))
            ->selectRaw('employee_id, COUNT(*) as cnt')
            ->groupBy('employee_id')
            ->pluck('cnt', 'employee_id')
            ->map(fn ($v) => (int) $v)
            ->all();

        $existingBySlot = ExamInvigilation::query()
            ->join('exam_schedules as es', 'es.id', '=', 'exam_invigilations.exam_schedule_id')
            ->when($replaceIds !== [], fn ($q) => $q->whereNotIn('exam_invigilations.exam_schedule_id', $replaceIds))
            ->get(['exam_invigilations.employee_id', 'es.exam_date', 'es.session', 'exam_invigilations.exam_schedule_id']);

        $busyByDateSession = [];
        $assignedByExam = [];
        foreach ($existingBySlot as $row) {
            $ds = substr((string) $row->exam_date, 0, 10) . '|' . $row->session;
            $busyByDateSession[$ds][(int) $row->employee_id] = true;
            $assignedByExam[(int) $row->exam_schedule_id][(int) $row->employee_id] = true;
        }

        $minDate = $schedules->first()->exam_date->toDateString();
        $maxDate = $schedules->last()->exam_date->toDateString();
        $leaves = LeaveRequest::where('status', 'approved')
            ->whereNotIn('nature', ['early_permission', 'late_permission'])
            ->whereDate('leave_date', '<=', $maxDate)
            ->where(fn ($q) => $q->whereDate('due_date', '>=', $minDate)
                ->orWhere(fn ($q2) => $q2->whereNull('due_date')->whereDate('leave_date', '>=', $minDate)))
            ->get(['employee_id', 'leave_date', 'due_date']);

        $now = now();
        $insertRows = [];
        $notifiedCounts = [];
        $filledExams = 0;

        foreach ($schedules as $exam) {
            $dateStr = $exam->exam_date->toDateString();
            $ds = $dateStr . '|' . $exam->session;
            $currentCount = $replace ? 0 : (int) $exam->invigilations_count;
            $need = $perExam - $currentCount;
            if ($need <= 0) {
                continue;
            }

            $onLeave = [];
            foreach ($leaves as $lv) {
                $from = substr((string) $lv->leave_date, 0, 10);
                $to = $lv->due_date ? substr((string) $lv->due_date, 0, 10) : $from;
                if ($from <= $dateStr && $to >= $dateStr) {
                    $onLeave[(int) $lv->employee_id] = true;
                }
            }

            $candidates = $staffList
                ->reject(fn ($e) => isset($busyByDateSession[$ds][(int) $e->id])
                    || isset($assignedByExam[(int) $exam->id][(int) $e->id])
                    || isset($onLeave[(int) $e->id]))
                ->sortBy(fn ($e) => [($totalCounts[(int) $e->id] ?? 0), strtolower($e->name)])
                ->take($need)
                ->values();

            if ($candidates->isEmpty()) {
                continue;
            }

            $filledExams++;
            foreach ($candidates as $emp) {
                $empId = (int) $emp->id;
                $insertRows[] = [
                    'exam_schedule_id' => $exam->id,
                    'employee_id' => $empId,
                    'room_no' => $exam->room_no,
                    'duty_role' => $role,
                    'status' => 'assigned',
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
                $busyByDateSession[$ds][$empId] = true;
                $assignedByExam[(int) $exam->id][$empId] = true;
                $totalCounts[$empId] = ($totalCounts[$empId] ?? 0) + 1;
                $notifiedCounts[$empId] = ($notifiedCounts[$empId] ?? 0) + 1;
            }
        }

        if ($insertRows === []) {
            return redirect()->back()->with('error', 'No free eligible staff available to assign.');
        }

        DB::transaction(function () use ($replaceIds, $insertRows) {
            if ($replaceIds !== []) {
                ExamInvigilation::whereIn('exam_schedule_id', $replaceIds)->delete();
            }
            foreach (array_chunk($insertRows, 200) as $chunk) {
                ExamInvigilation::insert($chunk);
            }
        });

        foreach ($notifiedCounts as $empId => $cnt) {
            NotificationService::notify(
                (int) $empId,
                'Exam Invigilation Duties Assigned',
                "You have been auto-assigned {$cnt} exam invigilation duty(ies). Check Exams & Invigilation for details.",
                'info',
                '/exams'
            );
        }

        audit_log('exam_invigilation_auto_all', 'Auto-assigned ' . count($insertRows) . " invigilation(s) across {$filledExams} exam(s) [scope={$scope}, replace=" . ($replace ? '1' : '0') . ']');

        return redirect()->back()->with('success', 'Auto-assigned ' . count($insertRows) . " balanced duty(ies) across {$filledExams} exam(s).");
    }

    public function removeInvigilator(ExamInvigilation $invigilation)
    {
        if (! $this->canManage()) {
            abort(403, 'Unauthorized');
        }

        $invigilation->delete();
        audit_log('exam_invigilation_remove', "Removed invigilation #{$invigilation->id}");

        return redirect()->back()->with('success', 'Invigilator removed.');
    }

    public function sampleCsv()
    {
        if (! $this->canManage()) {
            abort(403, 'Unauthorized');
        }

        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="exam_schedule_sample.csv"',
            'X-Content-Type-Options' => 'nosniff',
        ];

        return response()->stream(function () {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['exam_name', 'exam_date', 'session', 'start_time', 'end_time', 'semester', 'class_name', 'subject_code', 'room_no', 'notes']);
            fputcsv($out, ['Internal Test I', now()->addDays(7)->toDateString(), 'FN', '09:30', '12:30', setting('academic_semester', 'Odd'), 'B.Sc CS', 'CS101', 'Hall A', '']);
            fclose($out);
        }, 200, $headers);
    }

    public function importCsv()
    {
        if (! $this->canManage()) {
            abort(403, 'Unauthorized');
        }

        request()->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:2048'],
        ]);

        $file = request()->file('file');
        $handle = fopen($file->getPathname(), 'r');
        if (! $handle) {
            return redirect()->back()->with('error', 'Unable to read CSV file.');
        }

        $header = fgetcsv($handle);
        if (! $header) {
            fclose($handle);
            return redirect()->back()->with('error', 'CSV file is empty.');
        }

        $cols = array_map(fn ($h) => strtolower(trim((string) preg_replace('/^\xEF\xBB\xBF/', '', $h))), $header);
        $idx = array_flip($cols);
        if (! isset($idx['exam_name'], $idx['exam_date'])) {
            fclose($handle);
            return redirect()->back()->with('error', 'CSV must include at least "exam_name" and "exam_date" columns.');
        }

        $classMap = SchoolClass::all(['id', 'name'])
            ->mapWithKeys(fn ($c) => [strtolower(trim($c->name)) => (int) $c->id])
            ->all();
        $subjectMap = Subject::all(['id', 'code', 'name'])
            ->reduce(function ($carry, $s) {
                if ($s->code) {
                    $carry[strtolower(trim($s->code))] = (int) $s->id;
                }
                $carry[strtolower(trim($s->name))] = (int) $s->id;
                return $carry;
            }, []);

        $defaultSem = (string) setting('academic_semester', 'Odd');
        $createdBy = (int) Auth::id();
        $now = now();
        $rows = [];
        $skipped = 0;
        $maxRows = 1000;

        while (($line = fgetcsv($handle)) !== false) {
            if (count($rows) >= $maxRows) {
                break;
            }
            $name = trim((string) ($line[$idx['exam_name']] ?? ''));
            $dateRaw = trim((string) ($line[$idx['exam_date']] ?? ''));
            if ($name === '' || $dateRaw === '') {
                $skipped++;
                continue;
            }
            try {
                $dateStr = Carbon::parse($dateRaw)->toDateString();
            } catch (\Throwable) {
                $skipped++;
                continue;
            }

            $session = strtoupper(trim((string) (isset($idx['session']) ? ($line[$idx['session']] ?? 'FN') : 'FN')));
            if (! in_array($session, ['FN', 'AN'], true)) {
                $session = 'FN';
            }

            $clsName = strtolower(trim((string) (isset($idx['class_name']) ? ($line[$idx['class_name']] ?? '') : '')));
            $subKey = strtolower(trim((string) (isset($idx['subject_code']) ? ($line[$idx['subject_code']] ?? '') : '')));

            $rows[] = [
                'exam_name' => mb_substr($name, 0, 120),
                'exam_date' => $dateStr,
                'session' => $session,
                'start_time' => isset($idx['start_time']) && trim((string) ($line[$idx['start_time']] ?? '')) !== '' ? mb_substr(trim((string) $line[$idx['start_time']]), 0, 8) : null,
                'end_time' => isset($idx['end_time']) && trim((string) ($line[$idx['end_time']] ?? '')) !== '' ? mb_substr(trim((string) $line[$idx['end_time']]), 0, 8) : null,
                'semester' => isset($idx['semester']) && trim((string) ($line[$idx['semester']] ?? '')) !== '' ? mb_substr(trim((string) $line[$idx['semester']]), 0, 10) : $defaultSem,
                'class_id' => $clsName !== '' ? ($classMap[$clsName] ?? null) : null,
                'subject_id' => $subKey !== '' ? ($subjectMap[$subKey] ?? null) : null,
                'room_no' => isset($idx['room_no']) && trim((string) ($line[$idx['room_no']] ?? '')) !== '' ? mb_substr(trim((string) $line[$idx['room_no']]), 0, 40) : null,
                'notes' => isset($idx['notes']) && trim((string) ($line[$idx['notes']] ?? '')) !== '' ? mb_substr(trim((string) $line[$idx['notes']]), 0, 300) : null,
                'created_by' => $createdBy,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        fclose($handle);

        if ($rows === []) {
            return redirect()->back()->with('error', 'No valid exam rows found in the CSV file.');
        }

        DB::transaction(function () use ($rows) {
            foreach (array_chunk($rows, 150) as $chunk) {
                ExamSchedule::insert($chunk);
            }
        });

        audit_log('exam_schedule_import', 'Imported ' . count($rows) . ' exam schedule(s) via CSV');

        return redirect()->back()->with('success', 'Imported ' . count($rows) . ' exam schedule(s)' . ($skipped > 0 ? " ({$skipped} skipped)." : '.'));
    }
}
