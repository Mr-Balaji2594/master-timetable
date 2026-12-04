<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\LeaveRequest;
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

        $deptEmployeeIds = $user->isHOD()
            ? Employee::where('department_id', $user->department_id)->pluck('id')->all()
            : null;

        $leaves = LeaveRequest::query()
            ->when($user->isStaff(), fn($q) => $q->where('leave_requests.employee_id', $user->id))
            ->when($user->isHOD(), fn($q) => $q->where(function ($q) use ($user, $deptEmployeeIds) {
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
            ->when($user->isHOD(), fn($c) => $c->where('department_id', (int) $user->department_id))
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

        return Inertia::render('Leave/Index', [
            'leaves' => $leaves,
            'employees' => $employees,
            'leaveBalance' => $leaveBalance,
        ]);
    }

    public function store()
    {
        $user = Auth::user();

        $data = $this->validatedLeaveData();
        $data['employee_id'] = $user->id;

        if ($data['nature'] === 'loss_of_pay') {
            $data['status'] = 'approved';
            $data['principal_approved_by'] = $user->id;
            $data['principal_approved_at'] = now();
        } else {
            $data['status'] = ($user->isHOD() || $user->isPrincipal()) ? 'pending_principal' : 'pending_hod';
        }

        $this->ensureLeaveBalance($user->id, $data['nature'], (float) $data['days']);
        $this->ensureNoDuplicateLeave($user->id, $data['leave_date'], $data['due_date'] ?? $data['leave_date']);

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

        return redirect()->back()->with('success', 'Leave applied successfully');
    }

    public function update(LeaveRequest $leave)
    {
        $user = Auth::user();

        if ($leave->employee_id !== $user->id && !$user->isAdmin()) {
            return redirect()->back()->with('error', 'You can only edit your own leave requests');
        }

        if (in_array($leave->status, ['approved', 'rejected'])) {
            return redirect()->back()->with('error', 'Cannot edit a leave request that is already ' . $leave->status);
        }

        if ($user->isStaff() && ($leave->status ?: 'pending_hod') !== 'pending_hod') {
            return redirect()->back()->with('error', 'Leave can only be edited while pending HOD approval');
        }

        $data = $this->validatedLeaveData();

        $this->ensureLeaveBalance($leave->employee_id, $data['nature'], (float) $data['days'], $leave->id);
        $this->ensureNoDuplicateLeave($leave->employee_id, $data['leave_date'], $data['due_date'] ?? $data['leave_date'], $leave->id);

        if ($data['nature'] === 'loss_of_pay' && $leave->nature !== 'loss_of_pay') {
            $data['status'] = 'approved';
            $data['principal_approved_by'] = $user->id;
            $data['principal_approved_at'] = now();
        }

        $leave->update($data);

        if ($data['nature'] === 'loss_of_pay' && $leave->wasChanged('status')) {
            $column = $this->availedColumn('loss_of_pay');
            if ($column !== null) {
                Employee::where('id', $leave->employee_id)->increment($column, (float) $data['days']);
            }
        }

        audit_log('leave_update', "Updated leave #{$leave->id} for employee #{$leave->employee_id}");

        return redirect()->back()->with('success', 'Leave request updated successfully');
    }

    public function destroy(LeaveRequest $leave)
    {
        $user = Auth::user();

        if ($leave->employee_id !== $user->id && !$user->isAdmin()) {
            return redirect()->back()->with('error', 'You can only delete your own leave requests');
        }

        if (in_array($leave->status, ['approved', 'rejected'])) {
            return redirect()->back()->with('error', 'Cannot delete a leave request that is already ' . $leave->status);
        }

        if ($user->isStaff() && ($leave->status ?: 'pending_hod') !== 'pending_hod') {
            return redirect()->back()->with('error', 'Leave can only be deleted while pending HOD approval');
        }

        $leave->delete();
        audit_log('leave_delete', "Deleted leave #{$leave->id} for employee #{$leave->employee_id}");

        return redirect()->back()->with('success', 'Leave request deleted successfully');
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
        if (!$user->isHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if ((int) $leave->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot approve your own leave request');
        }

        if ($user->isHOD() && (int) $leave->employee?->department_id !== (int) $user->department_id) {
            return redirect()->back()->with('error', 'You can only approve leave requests from your department');
        }

        $status = $leave->status ?: 'pending_hod';

        if ($status !== 'pending_hod') {
            return redirect()->back()->with('error', 'Leave is already ' . $status);
        }

        $leave->update([
            'status' => 'pending_principal',
            'hod_approved_by' => $user->id,
            'hod_approved_at' => now(),
        ]);

        audit_log('leave_hod_approve', "HOD approved leave #{$leave->id} for employee #{$leave->employee_id}");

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

        return redirect()->back()->with('success', 'Leave approved by Principal');
    }

    public function reject(LeaveRequest $leave)
    {
        $user = Auth::user();
        if (!$user->isHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if ((int) $leave->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot reject your own leave request');
        }

        if ($user->isHOD() && (int) $leave->employee?->department_id !== (int) $user->department_id) {
            return redirect()->back()->with('error', 'You can only reject leave requests from your department');
        }

        $status = $leave->status ?: 'pending_hod';

        if ($status === 'rejected' || $status === 'approved') {
            return redirect()->back()->with('error', 'Leave cannot be rejected at this stage');
        }

        $leave->update(['status' => 'rejected']);
        audit_log('leave_reject', "Rejected leave #{$leave->id} for employee #{$leave->employee_id}");

        return redirect()->back()->with('success', 'Leave rejected');
    }

    private function eligibleBulkQuery(array $ids)
    {
        $user = Auth::user();
        $query = LeaveRequest::whereIn('id', $ids);

        // Nobody gets to approve or reject a request they raised themselves.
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
            ->where(fn($q) => $q->whereNull('status')->orWhere('status', 'pending_hod'));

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
        if (!$user->isHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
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
