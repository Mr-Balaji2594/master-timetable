<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Services\AttachmentService;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class LeaveController extends Controller
{
    private function hoursBetween(string $start, string $end): float
    {
        [$sh, $sm] = array_map('intval', explode(':', $start));
        [$eh, $em] = array_map('intval', explode(':', $end));
        $minutes = ($eh * 60 + $em) - ($sh * 60 + $sm);
        return $minutes > 0 ? round($minutes / 60, 1) : 0;
    }

    public function index()
    {
        $user = Auth::user();

        $hodDeptIds = $user->actsAsHOD() ? $user->managedDepartmentIds() : [];
        $deptEmployeeIds = $user->actsAsHOD()
            ? Employee::whereIn('department_id', $hodDeptIds)->pluck('id')->all()
            : null;

        $leaves = LeaveRequest::query()
            ->when($user->isStaff() && ! $user->hasActiveDelegation(), fn($q) => $q->where('leave_requests.employee_id', $user->id))
            ->when($user->actsAsHOD(), fn($q) => $q->where(function ($q) use ($user, $deptEmployeeIds) {
                $q->where('leave_requests.employee_id', $user->id)
                    ->orWhere(function ($w) use ($deptEmployeeIds) {
                        $w->whereIn('leave_requests.employee_id', $deptEmployeeIds)
                            ->where(fn($s) => $s->whereNull('leave_requests.status')->orWhere('leave_requests.status', 'pending_hod'));
                    });
            }))
            ->when($user->isPrincipal(), fn($q) => $q->where(function ($q) use ($user) {
                $q->where('leave_requests.employee_id', $user->id)
                    ->orWhere('leave_requests.status', 'pending_principal');
            }))
            ->leftJoin('employees as emp', 'emp.id', '=', 'leave_requests.employee_id')
            ->leftJoin('employees as hod_emp', 'hod_emp.id', '=', 'leave_requests.hod_approved_by')
            ->leftJoin('employees as pri_emp', 'pri_emp.id', '=', 'leave_requests.principal_approved_by')
            ->orderByDesc('leave_requests.leave_date')
            ->limit(500)
            ->toBase()
            ->get([
                'leave_requests.id',
                'leave_requests.employee_id',
                'leave_requests.leave_date',
                'leave_requests.due_date',
                'leave_requests.start_time',
                'leave_requests.due_time',
                'leave_requests.nature',
                'leave_requests.days',
                'leave_requests.reason',
                'leave_requests.attachment_path',
                'leave_requests.attachment_name',
                'leave_requests.status',
                'leave_requests.hod_approved_by',
                'leave_requests.hod_approved_at',
                'leave_requests.principal_approved_by',
                'leave_requests.principal_approved_at',
                'emp.emp_id as emp_code',
                'emp.name as emp_name',
                'emp.department_id as emp_dept_id',
                'hod_emp.name as hod_name',
                'pri_emp.name as pri_name',
            ])
            ->map(fn($l) => [
                'id' => (int) $l->id,
                'employee_id' => (int) $l->employee_id,
                'leave_date' => $l->leave_date ? substr((string) $l->leave_date, 0, 10) : null,
                'due_date' => $l->due_date ? substr((string) $l->due_date, 0, 10) : null,
                'start_time' => $l->start_time,
                'due_time' => $l->due_time,
                'nature' => $l->nature,
                'days' => $l->days,
                'reason' => $l->reason,
                'attachment_name' => $l->attachment_name,
                'has_attachment' => ! empty($l->attachment_path),
                'status' => $l->status,
                'hod_approved_by' => $l->hod_approved_by !== null ? (int) $l->hod_approved_by : null,
                'hod_approved_at' => $l->hod_approved_at ? date('d/m/Y H:i:s', strtotime((string) $l->hod_approved_at)) : null,
                'principal_approved_by' => $l->principal_approved_by !== null ? (int) $l->principal_approved_by : null,
                'principal_approved_at' => $l->principal_approved_at ? date('d/m/Y H:i:s', strtotime((string) $l->principal_approved_at)) : null,
                'employee' => $l->emp_name !== null ? [
                    'id' => (int) $l->employee_id,
                    'emp_id' => $l->emp_code,
                    'name' => $l->emp_name,
                    'department_id' => $l->emp_dept_id !== null ? (int) $l->emp_dept_id : null,
                ] : null,
                'hod_approver' => $l->hod_name !== null ? ['id' => (int) $l->hod_approved_by, 'name' => $l->hod_name] : null,
                'principal_approver' => $l->pri_name !== null ? ['id' => (int) $l->principal_approved_by, 'name' => $l->pri_name] : null,
            ]);

        $employees = collect(ReferenceCache::activeEmployees())
            ->when($user->isStaff(), fn($c) => $c->where('id', (int) $user->id))
            ->when($user->isHOD(), fn($c) => $c->filter(fn($e) => in_array((int) $e['department_id'], $hodDeptIds, true)))
            ->map(fn($e) => ['id' => $e['id'], 'emp_id' => $e['emp_id'], 'name' => $e['name']])
            ->values();

        $leaveBalance = $user->only([
            'casual_leave_limit', 'casual_leave_availed',
            'medical_leave_limit', 'medical_leave_availed',
            'onduty_leave_limit', 'onduty_leave_availed',
            'early_permission_limit', 'early_permission_availed',
            'late_permission_limit', 'late_permission_availed',
            'deputation_limit', 'deputation_availed',
            'earned_leave_limit', 'earned_leave_availed',
            'loss_of_pay_availed',
        ]);

        $monthlyPermissionCounts = LeaveRequest::query()
            ->where('employee_id', $user->id)
            ->whereIn('nature', ['early_permission', 'late_permission'])
            ->where(fn($q) => $q->whereNull('status')->orWhere('status', '!=', 'rejected'))
            ->get(['leave_date'])
            ->groupBy(fn($r) => $r->leave_date?->format('Y-m'))
            ->map->count();

        $impactContext = [];
        if ($user->actsAsHOD() || $user->isPrincipal() || $user->isAdmin()) {
            $activeLeaves = $leaves->filter(fn ($r) => ($r['status'] ?? 'pending_hod') !== 'rejected' && ! empty($r['leave_date']))->values();
            $empIds = $activeLeaves->pluck('employee_id')->unique()->all();

            $slotCounts = $empIds !== []
                ? \App\Models\TimetableSlot::query()
                    ->whereIn('employee_id', $empIds)
                    ->forActiveSemester()
                    ->toBase()
                    ->selectRaw('employee_id, day_of_week, COUNT(*) as cnt')
                    ->groupBy('employee_id', 'day_of_week')
                    ->get()
                    ->groupBy('employee_id')
                    ->map(fn ($rows) => $rows->mapWithKeys(fn ($r) => [(int) $r->day_of_week => (int) $r->cnt])->all())
                    ->all()
                : [];

            $dayMap = \App\Models\AcademicCalendar::workingDayMap();

            foreach ($activeLeaves as $row) {
                $from = $row['leave_date'];
                $to = $row['due_date'] ?: $from;
                $deptId = $row['employee']['department_id'] ?? null;

                $overlapping = $deptId === null ? 0 : $activeLeaves->filter(function ($other) use ($row, $from, $to, $deptId) {
                    if ($other['id'] === $row['id']) {
                        return false;
                    }
                    if (($other['employee']['department_id'] ?? null) !== $deptId) {
                        return false;
                    }
                    $oFrom = $other['leave_date'];
                    $oTo = $other['due_date'] ?: $oFrom;

                    return $oFrom <= $to && $oTo >= $from;
                })->count();

                $dow = $dayMap[$from] ?? null;
                $classesCount = $dow ? ($slotCounts[$row['employee_id']][$dow] ?? 0) : 0;

                $impactContext[$row['id']] = [
                    'overlapping_dept_leaves' => $overlapping,
                    'classes_on_start_date' => $classesCount,
                ];
            }
        }

        return Inertia::render('Leave/Index', [
            'leaves' => $leaves,
            'employees' => $employees,
            'leaveBalance' => $leaveBalance,
            'monthlyPermissionCounts' => $monthlyPermissionCounts,
            'impactContext' => $impactContext,
        ]);
    }

    public function store()
    {
        $user = Auth::user();

        $data = $this->validatedLeaveData();
        $this->assertLeaveDateWithinEntryWindow($data['leave_date'], $user);
        $data['employee_id'] = $user->id;
        [$data, $convertedToHalfDay] = $this->applyMonthlyPermissionRule($user->id, $data);

        if ($data['nature'] === 'loss_of_pay') {
            $data['status'] = 'approved';
            $data['principal_approved_by'] = $user->id;
            $data['principal_approved_at'] = now();
        } else {
            $data['status'] = ($user->isHOD() || $user->isPrincipal()) ? 'pending_principal' : 'pending_hod';
        }

        $this->ensureLeaveBalance($user->id, $data['nature'], (float) $data['days']);
        $this->ensureNoDuplicateLeave($user->id, $data['leave_date'], $data['due_date'] ?? $data['leave_date']);

        if (setting('field_leave_attachment_enabled', true) && request()->hasFile('attachment')) {
            $stored = AttachmentService::store(request()->file('attachment'), 'leave-attachments');
            $data['attachment_path'] = $stored['path'];
            $data['attachment_name'] = $stored['name'];
        }
        unset($data['attachment']);

        $leave = LeaveRequest::create($data);

        if ($data['nature'] === 'loss_of_pay') {
            $column = $this->availedColumn('loss_of_pay');
            if ($column !== null) {
                Employee::where('id', $user->id)->increment($column, $data['days']);
            }
            audit_log('leave_lp_auto', "Auto-approved LP leave #{$leave->id} for employee #{$user->id}");
        }
        $timeDetail = $data['start_time'] ? " from {$data['start_time']} to {$data['due_time']}" : '';
        audit_log('leave_apply', "Applied for leave: {$data['nature']} from {$data['leave_date']} to {$data['due_date']}{$timeDetail}");

        $message = $convertedToHalfDay
            ? 'Monthly permission limit reached — automatically converted to Half Day Leave.'
            : 'Leave applied successfully';

        return redirect()->back()->with('success', $message);
    }

    public function update(LeaveRequest $leave)
    {
        $user = Auth::user();

        if ($leave->employee_id !== $user->id && !$user->isAdmin()) {
            return redirect()->back()->with('error', 'You can only edit your own leave requests');
        }

        if (!$user->isAdmin() && in_array($leave->status, ['approved', 'rejected'])) {
            return redirect()->back()->with('error', 'Cannot edit a leave request that is already ' . $leave->status);
        }

        if ($user->isStaff() && ($leave->status ?: 'pending_hod') !== 'pending_hod') {
            return redirect()->back()->with('error', 'Leave can only be edited while pending HOD approval');
        }

        $data = $this->validatedLeaveData();
        $this->assertLeaveDateWithinEntryWindow($data['leave_date'], $user);
        [$data, $convertedToHalfDay] = $this->applyMonthlyPermissionRule($leave->employee_id, $data, $leave->id);

        $this->ensureLeaveBalance($leave->employee_id, $data['nature'], (float) $data['days'], $leave->id);
        $this->ensureNoDuplicateLeave($leave->employee_id, $data['leave_date'], $data['due_date'] ?? $data['leave_date'], $leave->id);

        if ($data['nature'] === 'loss_of_pay' && $leave->nature !== 'loss_of_pay') {
            $data['status'] = 'approved';
            $data['principal_approved_by'] = $user->id;
            $data['principal_approved_at'] = now();
        }

        $oldNature = $leave->nature;
        $oldDays = (float) $leave->days;
        $wasApproved = $leave->status === 'approved';

        if (setting('field_leave_attachment_enabled', true) && request()->hasFile('attachment')) {
            $stored = AttachmentService::store(request()->file('attachment'), 'leave-attachments');
            if ($leave->attachment_path) {
                AttachmentService::delete($leave->attachment_path);
            }
            $data['attachment_path'] = $stored['path'];
            $data['attachment_name'] = $stored['name'];
        }
        unset($data['attachment']);

        $leave->update($data);

        if ($wasApproved) {
            $oldCol = $this->availedColumn($oldNature);
            $newCol = $this->availedColumn($data['nature']);
            if ($oldCol !== null && ($oldCol !== $newCol || $oldDays !== (float) $data['days'])) {
                $emp = Employee::find($leave->employee_id);
                if ($emp) {
                    $emp->update([$oldCol => max(0, (float) $emp->{$oldCol} - $oldDays)]);
                }
            }
            if ($newCol !== null && ($oldCol !== $newCol || $oldDays !== (float) $data['days'])) {
                Employee::where('id', $leave->employee_id)->increment($newCol, (float) $data['days']);
            }
        } elseif ($data['nature'] === 'loss_of_pay' && $leave->wasChanged('status')) {
            $column = $this->availedColumn('loss_of_pay');
            if ($column !== null) {
                Employee::where('id', $leave->employee_id)->increment($column, (float) $data['days']);
            }
        }

        audit_log('leave_update', "Updated leave #{$leave->id} for employee #{$leave->employee_id}");

        $message = $convertedToHalfDay
            ? 'Monthly permission limit reached — automatically converted to Half Day Leave.'
            : 'Leave request updated successfully';

        return redirect()->back()->with('success', $message);
    }

    public function destroy(LeaveRequest $leave)
    {
        $user = Auth::user();

        if ($leave->employee_id !== $user->id && !$user->isAdmin()) {
            return redirect()->back()->with('error', 'You can only delete your own leave requests');
        }

        if (!$user->isAdmin() && in_array($leave->status, ['approved', 'rejected'])) {
            return redirect()->back()->with('error', 'Cannot delete a leave request that is already ' . $leave->status);
        }

        if ($user->isStaff() && ($leave->status ?: 'pending_hod') !== 'pending_hod') {
            return redirect()->back()->with('error', 'Leave can only be deleted while pending HOD approval');
        }

        if ($leave->status === 'approved') {
            $column = $this->availedColumn($leave->nature);
            if ($column !== null) {
                $emp = Employee::find($leave->employee_id);
                if ($emp) {
                    $emp->update([$column => max(0, (float) $emp->{$column} - (float) $leave->days)]);
                }
            }
        }

        if ($leave->attachment_path) {
            AttachmentService::delete($leave->attachment_path);
        }
        $leave->delete();
        audit_log('leave_delete', "Deleted leave #{$leave->id} for employee #{$leave->employee_id}");

        return redirect()->back()->with('success', 'Leave request deleted successfully');
    }

    public function attachment(LeaveRequest $leave)
    {
        $user = Auth::user();
        $isOwner = (int) $leave->employee_id === (int) $user->id;
        $isPrivileged = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin();
        $isDeptHod = $user->actsAsHOD() && $user->managesDepartment($leave->employee?->department_id !== null ? (int) $leave->employee->department_id : null);

        if (! $isOwner && ! $isPrivileged && ! $isDeptHod) {
            abort(403, 'You are not authorized to view this attachment.');
        }

        return AttachmentService::serve($leave->attachment_path, $leave->attachment_name);
    }

    private function validatedLeaveData(): array
    {
        $data = request()->validate([
            'leave_date' => 'required|date',
            'due_date' => 'nullable|date|after_or_equal:leave_date',
            'start_time' => 'nullable|date_format:H:i',
            'due_time' => 'nullable|date_format:H:i',
            'nature' => 'required|string|in:casual,medical,onduty,early_permission,late_permission,deputation,earned,loss_of_pay',
            'days' => 'required|numeric|min:0|max:30',
            'reason' => 'nullable|string',
            'attachment' => AttachmentService::validationRule(),
        ]);

        if (in_array($data['nature'], ['early_permission', 'late_permission'])) {
            if (empty($data['start_time']) || empty($data['due_time'])) {
                throw ValidationException::withMessages(['start_time' => 'Start time and due time are required for permission requests']);
            }
            if ($data['due_time'] <= $data['start_time']) {
                throw ValidationException::withMessages(['due_time' => 'Due time must be after start time']);
            }
            $data['days'] = $this->hoursBetween($data['start_time'], $data['due_time']);
            if ($data['days'] <= 0) {
                throw ValidationException::withMessages(['due_time' => 'Permission duration must be greater than 0']);
            }
            $data['due_date'] = $data['leave_date'];
        } else {
            if (empty($data['due_date'])) {
                throw ValidationException::withMessages(['due_date' => 'Due date is required']);
            }
            if ((float) $data['days'] < 0.5) {
                throw ValidationException::withMessages(['days' => 'Duration must be at least 0.5 day']);
            }
            $data['start_time'] = null;
            $data['due_time'] = null;
        }

        if ($data['nature'] !== 'loss_of_pay' && empty(trim((string) ($data['reason'] ?? '')))) {
            throw ValidationException::withMessages(['reason' => 'Reason is required']);
        }

        if ($data['nature'] === 'loss_of_pay' && empty(trim((string) ($data['reason'] ?? '')))) {
            $data['reason'] = 'Loss of Pay';
        }

        return $data;
    }

    /**
     * Enforce the per-month permission cap and optionally auto-convert excess permissions to half-day leave.
     *
     * @return array{0: array<string, mixed>, 1: bool}
     */
    private function applyMonthlyPermissionRule(int $employeeId, array $data, ?int $excludeLeaveId = null): array
    {
        if (! in_array($data['nature'], ['early_permission', 'late_permission'], true)) {
            return [$data, false];
        }

        $monthlyLimit = max(0, (int) setting('monthly_permission_limit', 2));
        $autoHalfDay = (bool) setting('permission_auto_half_day_enabled', true);

        $targetDate = \Illuminate\Support\Carbon::parse($data['leave_date']);
        $monthStart = $targetDate->copy()->startOfMonth()->toDateString();
        $monthEnd = $targetDate->copy()->endOfMonth()->toDateString();

        $usedThisMonth = LeaveRequest::where('employee_id', $employeeId)
            ->whereIn('nature', ['early_permission', 'late_permission'])
            ->where(fn($q) => $q->whereNull('status')->orWhere('status', '!=', 'rejected'))
            ->whereDate('leave_date', '>=', $monthStart)
            ->whereDate('leave_date', '<=', $monthEnd)
            ->when($excludeLeaveId !== null, fn($q) => $q->where('id', '!=', $excludeLeaveId))
            ->count();

        if ($usedThisMonth < $monthlyLimit) {
            return [$data, false];
        }

        if (! $autoHalfDay) {
            throw ValidationException::withMessages([
                'nature' => "Monthly permission limit ({$monthlyLimit}) reached for {$targetDate->format('F Y')}.",
            ]);
        }

        $data['nature'] = $this->resolveHalfDayNatureForEmployee($employeeId, $excludeLeaveId);
        $data['days'] = 0.5;
        $data['due_date'] = $data['leave_date'];
        $data['start_time'] = null;
        $data['due_time'] = null;

        return [$data, true];
    }

    private function resolveHalfDayNatureForEmployee(int $employeeId, ?int $excludeLeaveId = null): string
    {
        $employee = Employee::find($employeeId);
        if (! $employee) {
            return 'loss_of_pay';
        }

        $pendingByNature = LeaveRequest::where('employee_id', $employeeId)
            ->whereIn('nature', ['casual', 'medical', 'earned'])
            ->where(fn($q) => $q->whereNull('status')->orWhereIn('status', ['pending_hod', 'pending_principal']))
            ->when($excludeLeaveId !== null, fn($q) => $q->where('id', '!=', $excludeLeaveId))
            ->selectRaw('nature, COALESCE(SUM(days), 0) as total_days')
            ->groupBy('nature')
            ->pluck('total_days', 'nature');

        foreach (['casual', 'medical', 'earned'] as $candidate) {
            $limitCol = $this->limitColumn($candidate);
            $availedCol = $this->availedColumn($candidate);
            $remaining = (float) $employee->{$limitCol} - (float) $employee->{$availedCol} - (float) ($pendingByNature[$candidate] ?? 0);
            if ($remaining >= 0.5) {
                return $candidate;
            }
        }

        return 'loss_of_pay';
    }

    private function limitColumn(string $nature): ?string
    {
        return [
            'casual' => 'casual_leave_limit',
            'medical' => 'medical_leave_limit',
            'onduty' => 'onduty_leave_limit',
            'early_permission' => 'early_permission_limit',
            'late_permission' => 'late_permission_limit',
            'deputation' => 'deputation_limit',
            'earned' => 'earned_leave_limit',
        ][$nature] ?? null;
    }

    private function ensureLeaveBalance(int $employeeId, string $nature, float $requestedDays, ?int $excludeLeaveId = null): void
    {
        if (in_array($nature, ['early_permission', 'late_permission'], true)) {
            return;
        }

        $limitColumn = $this->limitColumn($nature);
        $availedColumn = $this->availedColumn($nature);

        if ($limitColumn === null || $availedColumn === null) {
            return;
        }

        $employee = Employee::find($employeeId);

        if (!$employee) {
            return;
        }

        $limit = (float) $employee->{$limitColumn};
        $availed = (float) $employee->{$availedColumn};

        $pendingQuery = LeaveRequest::where('employee_id', $employeeId)
            ->where('nature', $nature)
            ->where(fn($q) => $q->whereNull('status')->orWhereIn('status', ['pending_hod', 'pending_principal']));

        if ($excludeLeaveId !== null) {
            $pendingQuery->where('id', '!=', $excludeLeaveId);
        }

        $pendingDays = (float) $pendingQuery->sum('days');

        if ($availed + $pendingDays + $requestedDays > $limit) {
            $remaining = max(0, $limit - $availed - $pendingDays);
            throw ValidationException::withMessages([
                'days' => "Insufficient leave balance. Remaining: {$remaining}, requested: {$requestedDays}.",
            ]);
        }
    }

    private function assertLeaveDateWithinEntryWindow(string $leaveDate, $user): void
    {
        if ($user->isAdmin() || ! setting('leave_entry_window_enabled', true)) {
            return;
        }

        $windowDays = max(1, (int) setting('leave_entry_window_days', 3));
        $leaveDay = \Illuminate\Support\Carbon::parse($leaveDate)->startOfDay();
        $cutoff = now()->startOfDay()->subDays($windowDays - 1);

        if ($leaveDay->lt($cutoff)) {
            throw ValidationException::withMessages([
                'leave_date' => "Leave can only be applied within {$windowDays} days of the leave date. Older dates require admin.",
            ]);
        }
    }

    private function ensureNoDuplicateLeave(int $employeeId, string $leaveDate, string $dueDate, ?int $excludeLeaveId = null): void
    {
        $query = LeaveRequest::where('employee_id', $employeeId)
            ->where(fn($q) => $q->whereNull('status')->orWhereIn('status', ['pending_hod', 'pending_principal', 'approved']))
            ->whereDate('leave_date', '<=', $dueDate)
            ->whereDate('due_date', '>=', $leaveDate);

        if ($excludeLeaveId !== null) {
            $query->where('id', '!=', $excludeLeaveId);
        }

        if ($query->exists()) {
            throw ValidationException::withMessages([
                'leave_date' => 'A leave request already exists for this date range.',
            ]);
        }
    }

    private function availedColumn(string $nature): ?string
    {
        return [
            'casual' => 'casual_leave_availed',
            'medical' => 'medical_leave_availed',
            'onduty' => 'onduty_leave_availed',
            'early_permission' => 'early_permission_availed',
            'late_permission' => 'late_permission_availed',
            'deputation' => 'deputation_availed',
            'earned' => 'earned_leave_availed',
            'loss_of_pay' => 'loss_of_pay_availed',
        ][$nature] ?? null;
    }

    public function approveHod(LeaveRequest $leave)
    {
        $user = Auth::user();
        if (!$user->actsAsHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if ((int) $leave->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot approve your own leave request');
        }

        if ($user->actsAsHOD() && ! $user->managesDepartment($leave->employee?->department_id !== null ? (int) $leave->employee->department_id : null)) {
            return redirect()->back()->with('error', 'You can only approve leave requests from your department');
        }

        $status = $leave->status ?: 'pending_hod';

        if ($status !== 'pending_hod') {
            return redirect()->back()->with('error', 'Leave is already ' . $status);
        }

        if ($user->actsAsHOD() && setting('hod_forward_window_enabled', true)) {
            $windowDays = max(1, (int) setting('hod_forward_window_days', 3));
            $cutoff = now()->startOfDay()->subDays($windowDays - 1);
            $refDate = $leave->created_at ?? $leave->leave_date;
            if ($refDate && \Illuminate\Support\Carbon::parse($refDate)->startOfDay()->lt($cutoff)) {
                return redirect()->back()->with('error', "HOD forward/approval window ({$windowDays} days) has expired for this request. Please contact Principal/Admin.");
            }
        }

        $leave->update([
            'status' => 'pending_principal',
            'hod_approved_by' => $user->id,
            'hod_approved_at' => now(),
        ]);

        audit_log('leave_hod_approve', "HOD approved leave #{$leave->id} for employee #{$leave->employee_id}");
        \App\Services\NotificationService::notify(
            (int) $leave->employee_id,
            'Leave Forwarded to Principal',
            "Your leave request on {$leave->leave_date} was forwarded to the Principal by HOD.",
            'info',
            '/leave'
        );
        $principalIds = Employee::whereIn('role', ['principal', 'admin'])->where('is_active', true)->pluck('id');
        \App\Services\NotificationService::notifyMany(
            $principalIds,
            'Leave Pending Approval',
            "A leave request on {$leave->leave_date} was forwarded by HOD and needs your approval.",
            'warning',
            '/leave'
        );

        return redirect()->back()->with('success', 'Leave approved by HOD');
    }

    public function approvePrincipal(LeaveRequest $leave)
    {
        $user = Auth::user();
        if (!$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if ((int) $leave->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot approve your own leave request');
        }

        $status = $leave->status ?: 'pending_hod';

        if (!in_array($status, ['pending_hod', 'pending_principal'])) {
            return redirect()->back()->with('error', 'Leave cannot be approved at this stage. Current status: ' . $status);
        }

        $leave->update([
            'status' => 'approved',
            'principal_approved_by' => $user->id,
            'principal_approved_at' => now(),
        ]);

        $column = $this->availedColumn($leave->nature);

        if ($column !== null) {
            Employee::where('id', $leave->employee_id)->increment($column, $leave->days);
        }

        audit_log('leave_principal_approve', "Principal approved leave #{$leave->id} for employee #{$leave->employee_id}");
        \App\Services\NotificationService::notify(
            (int) $leave->employee_id,
            'Leave Approved',
            "Your leave request for {$leave->leave_date} has been approved.",
            'success',
            '/leave'
        );

        return redirect()->back()->with('success', 'Leave approved by Principal');
    }

    public function reject(LeaveRequest $leave)
    {
        $user = Auth::user();
        if (!$user->actsAsHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if ((int) $leave->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot reject your own leave request');
        }

        if ($user->actsAsHOD() && ! $user->managesDepartment($leave->employee?->department_id !== null ? (int) $leave->employee->department_id : null)) {
            return redirect()->back()->with('error', 'You can only reject leave requests from your department');
        }

        $status = $leave->status ?: 'pending_hod';

        if ($status === 'rejected' || $status === 'approved') {
            return redirect()->back()->with('error', 'Leave cannot be rejected at this stage');
        }

        $reason = trim((string) request()->input('rejection_reason', ''));
        $reason = $reason !== '' ? mb_substr($reason, 0, 500) : null;
        $updates = ['status' => 'rejected'];
        if ($reason !== null && \Illuminate\Support\Facades\Schema::hasColumn('leave_requests', 'rejection_reason')) {
            $updates['rejection_reason'] = $reason;
        }
        $leave->update($updates);
        audit_log('leave_reject', "Rejected leave #{$leave->id} for employee #{$leave->employee_id}" . ($reason ? " (reason: {$reason})" : ''));
        \App\Services\NotificationService::notify(
            (int) $leave->employee_id,
            'Leave Rejected',
            "Your leave request for {$leave->leave_date} was rejected." . ($reason ? " Reason: {$reason}" : ''),
            'danger',
            '/leave'
        );

        return redirect()->back()->with('success', 'Leave rejected');
    }

    private function eligibleBulkQuery(array $ids)
    {
        $user = Auth::user();
        $query = LeaveRequest::whereIn('id', $ids);

        // Nobody gets to approve or reject a request they raised themselves.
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
            $query->whereDate('leave_date', '>=', $cutoff->toDateString());
        }

        $count = (clone $query)->count();

        if ($count === 0) {
            return redirect()->back()->with('error', 'No pending requests found to forward');
        }

        $now = now();
        $query->update([
            'status' => 'pending_principal',
            'hod_approved_by' => $user->id,
            'hod_approved_at' => $now,
        ]);

        audit_log('leave_bulk_hod_approve', "Bulk forwarded {$count} leave requests to principal");

        return redirect()->back()->with('success', "Forwarded {$count} leave request(s) to Principal");
    }

    public function bulkApprovePrincipal()
    {
        $user = Auth::user();
        if (!$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $ids = request()->validate(['ids' => ['required', 'array'], 'ids.*' => ['integer']])['ids'];

        $leaves = $this->eligibleBulkQuery($ids)
            ->where(fn($q) => $q->whereNull('status')->orWhereIn('status', ['pending_hod', 'pending_principal']))
            ->get(['id', 'employee_id', 'nature', 'days']);

        if ($leaves->isEmpty()) {
            return redirect()->back()->with('error', 'No pending requests found to approve');
        }

        DB::transaction(function () use ($leaves, $user) {
            $now = now();
            LeaveRequest::whereIn('id', $leaves->pluck('id'))->update([
                'status' => 'approved',
                'principal_approved_by' => $user->id,
                'principal_approved_at' => $now,
            ]);

            // Group leave days by availed column + employee so each column is a single UPDATE.
            $grouped = [];
            foreach ($leaves as $leave) {
                $column = $this->availedColumn($leave->nature);
                if ($column === null) {
                    continue;
                }
                $grouped[$column][$leave->employee_id] = ($grouped[$column][$leave->employee_id] ?? 0) + (float) $leave->days;
            }

            foreach ($grouped as $column => $perEmployee) {
                $cases = '';
                $bindings = [];
                foreach ($perEmployee as $employeeId => $days) {
                    $cases .= ' WHEN ? THEN ?';
                    $bindings[] = $employeeId;
                    $bindings[] = $days;
                }
                $ids = array_keys($perEmployee);
                $placeholders = implode(',', array_fill(0, count($ids), '?'));

                DB::update(
                    "UPDATE employees SET `{$column}` = `{$column}` + CASE id{$cases} END WHERE id IN ({$placeholders})",
                    array_merge($bindings, $ids)
                );
            }
        });

        audit_log('leave_bulk_principal_approve', "Bulk approved {$leaves->count()} leave requests");

        return redirect()->back()->with('success', "Approved {$leaves->count()} leave request(s)");
    }

    public function bulkReject()
    {
        $user = Auth::user();
        if (!$user->actsAsHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $ids = request()->validate(['ids' => ['required', 'array'], 'ids.*' => ['integer']])['ids'];

        $query = $this->eligibleBulkQuery($ids)
            ->where(fn($q) => $q->whereNull('status')->orWhereNotIn('status', ['approved', 'rejected']));

        $count = (clone $query)->count();

        if ($count === 0) {
            return redirect()->back()->with('error', 'No pending requests found to reject');
        }

        $query->update(['status' => 'rejected']);

        audit_log('leave_bulk_reject', "Bulk rejected {$count} leave requests");

        return redirect()->back()->with('success', "Rejected {$count} leave request(s)");
    }
}
