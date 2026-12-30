<?php

namespace App\Http\Controllers;

use App\Models\CommonPaperAllocation;
use App\Models\Employee;
use App\Models\EmployeeSubject;
use App\Models\TimetableSlot;
use App\Services\DashboardCacheService;
use App\Services\ReferenceCache;
use App\Services\TimetableCacheService;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class TimetableController extends Controller
{
    public function index()
    {
        $user = Auth::user();

        $isScoped = !$user->isAdmin() && !$user->isPrincipal() && !$user->isVicePrincipal() && !$user->isOfficeAdmin();
        $isHodScoped = $isScoped || $user->isHOD();
        $managedDeptIds = $isHodScoped ? $user->managedDepartmentIds() : [];

        $filters = request()->only(['employee_id', 'class_id', 'day_of_week']);
        $slots = TimetableCacheService::getSlotsForUser($user, $filters);

        return Inertia::render('Timetable/Index', [
            'slots' => $slots,
            'employees' => fn () => collect(ReferenceCache::activeEmployees())
                ->reject(fn ($e) => in_array($e['role'] ?? null, ['admin', 'office_admin', 'vice_principal', 'principal'], true))
                ->when($isHodScoped, fn ($c) => $c->filter(fn ($e) => in_array((int) $e['department_id'], $managedDeptIds, true))->values())
                ->values()
                ->map(fn ($e) => [
                    'id' => $e['id'],
                    'emp_id' => $e['emp_id'],
                    'name' => $e['name'],
                    'designation' => $e['designation'],
                    'department_id' => $e['department_id'],
                    'department' => $e['department'],
                ]),
            'classes' => fn () => ($isHodScoped
                ? collect(ReferenceCache::classes())->filter(fn ($c) => in_array((int) $c['department_id'], $managedDeptIds, true))->values()
                : collect(ReferenceCache::classes())
            )->map(fn ($c) => [
                'id' => $c['id'],
                'label' => "{$c['name']} - " . ($c['department']['name'] ?? '') . " - {$c['year']}",
            ]),
            'allClasses' => fn () => collect(ReferenceCache::classes())->map(fn ($c) => [
                'id' => $c['id'],
                'label' => "{$c['name']} - " . ($c['department']['name'] ?? '') . " - {$c['year']}",
                'department_id' => $c['department_id'],
                'department' => $c['department']['name'] ?? null,
                'dept_code' => $c['department']['code'] ?? null,
            ]),
            'subjects' => fn () => collect(ReferenceCache::subjects())->map(fn ($s) => [
                'id' => $s['id'],
                'name' => $s['name'],
                'code' => $s['code'],
                'department_id' => $s['department_id'],
                'is_common' => $s['is_common'],
                'department' => $s['department'],
            ]),
            'staffSubjectMap' => fn () => EmployeeSubject::query()
                ->forActiveSemester()
                ->toBase()
                ->get(['employee_id', 'subject_id'])
                ->groupBy('employee_id')
                ->map(fn ($rows) => $rows->pluck('subject_id')->map(fn ($id) => (int) $id)->unique()->values()->all())
                ->all(),
            'commonPaperClasses' => fn () => CommonPaperAllocation::query()
                ->toBase()
                ->get(['subject_id', 'class_id'])
                ->groupBy('subject_id')
                ->map(fn ($rows) => $rows->pluck('class_id')->map(fn ($id) => (int) $id)->unique()->values()->all())
                ->all(),
            'filters' => $filters,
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
                'entries.*.employee_id' => 'required|integer|exists:employees,id',
                'entries.*.day_of_week' => 'required|integer|between:1,6',
                'entries.*.period_no' => 'required|integer|min:1|max:12',
                'entries.*.period_to' => 'nullable|integer|min:1|max:12',
                'entries.*.semester' => 'nullable|string|max:10',
                'entries.*.room_no' => 'nullable|string|max:20',
                'entries.*.is_split' => 'nullable|boolean',
                'entries.*.combined_classes' => 'nullable|array|max:10',
                'entries.*.combined_classes.*.class_id' => 'required|integer|exists:classes,id',
                'entries.*.combined_classes.*.subject_id' => 'required|integer|exists:subjects,id',
            ]);

            $defaultSemester = setting('academic_semester', 'Odd');
            $entries = $payload['entries'];
            $seenEmp = [];
            $seenClass = [];
            $expanded = [];

            foreach ($entries as $idx => $entry) {
                if ($user->isStaff()) {
                    $entry['employee_id'] = $user->id;
                    $entry['status'] = 'pending_hod';
                } else {
                    $this->ensureEmployeeInScope($user, (int) $entry['employee_id']);
                    $entry['status'] = 'approved';
                }

                $entry['semester'] = ! empty($entry['semester']) ? $entry['semester'] : $defaultSemester;

                $pFrom = (int) $entry['period_no'];
                $pTo = ! empty($entry['period_to']) ? (int) $entry['period_to'] : $pFrom;
                if ($pTo < $pFrom) {
                    throw ValidationException::withMessages([
                        "entries.{$idx}.period_to" => 'Period To must be greater than or equal to Period',
                    ]);
                }

                $combined = $entry['combined_classes'] ?? [];
                $allClassIds = array_merge(
                    [(int) $entry['class_id']],
                    array_map(fn ($c) => (int) $c['class_id'], $combined)
                );
                if (count($allClassIds) !== count(array_unique($allClassIds))) {
                    throw ValidationException::withMessages([
                        "entries.{$idx}.combined_classes" => 'A class cannot be combined with itself',
                    ]);
                }

                foreach (range($pFrom, $pTo) as $p) {
                    $empKey = "{$entry['employee_id']}|{$entry['day_of_week']}|{$p}|{$entry['semester']}";
                    if (isset($seenEmp[$empKey])) {
                        throw ValidationException::withMessages([
                            "entries.{$idx}.employee_id" => "Duplicate employee schedule for Day {$entry['day_of_week']}, Period {$p} in this batch",
                        ]);
                    }
                    $seenEmp[$empKey] = true;

                    $isEntrySplit = ! empty($entry['is_split']);
                    foreach ($allClassIds as $cid) {
                        $clsKey = $isEntrySplit
                            ? "{$cid}|{$entry['subject_id']}|{$entry['day_of_week']}|{$p}|{$entry['semester']}"
                            : "{$cid}|{$entry['day_of_week']}|{$p}|{$entry['semester']}";
                        if (isset($seenClass[$clsKey])) {
                            throw ValidationException::withMessages([
                                "entries.{$idx}.class_id" => $isEntrySplit
                                    ? "Duplicate class & subject schedule for Day {$entry['day_of_week']}, Period {$p} in this batch"
                                    : "Duplicate class schedule for Day {$entry['day_of_week']}, Period {$p} in this batch",
                            ]);
                        }
                        $seenClass[$clsKey] = true;
                    }

                    $classSubjectPairs = array_merge(
                        [['class_id' => (int) $entry['class_id'], 'subject_id' => (int) $entry['subject_id']]],
                        array_map(fn ($c) => ['class_id' => (int) $c['class_id'], 'subject_id' => (int) $c['subject_id']], $combined)
                    );

                    $roomNo = isset($entry['room_no']) ? trim((string) $entry['room_no']) : '';
                    if ($roomNo !== '') {
                        $roomKey = $entry['day_of_week'] . '|' . $p . '|' . strtolower($roomNo) . '|' . $entry['semester'];
                        if (isset($seenRoom[$roomKey])) {
                            throw ValidationException::withMessages([
                                "entries.{$idx}.room_no" => "Room '{$roomNo}' is already assigned for Day {$entry['day_of_week']}, Period {$p} in this batch",
                            ]);
                        }
                        $seenRoom[$roomKey] = true;
                    }

                    $conflict = $this->findConflicts(
                        $allClassIds,
                        (int) $entry['employee_id'],
                        (int) $entry['day_of_week'],
                        $p,
                        null,
                        $entry['semester'],
                        $isEntrySplit,
                        (int) $entry['subject_id'],
                        $classSubjectPairs,
                        $roomNo !== '' ? $roomNo : null
                    );
                    if ($conflict) {
                        $field = array_key_first($conflict);
                        throw ValidationException::withMessages([
                            "entries.{$idx}.{$field}" => $conflict[$field] . " (Period {$p})",
                        ]);
                    }

                    $expanded[] = [
                        'class_id' => (int) $entry['class_id'],
                        'subject_id' => (int) $entry['subject_id'],
                        'employee_id' => (int) $entry['employee_id'],
                        'day_of_week' => (int) $entry['day_of_week'],
                        'period_no' => $p,
                        'semester' => $entry['semester'],
                        'room_no' => $entry['room_no'] ?? null,
                        'is_split' => $isEntrySplit,
                        'status' => $entry['status'],
                        'combined_classes' => $combined,
                    ];
                }
            }

            try {
                DB::transaction(function () use ($expanded) {
                    foreach ($expanded as $slotData) {
                        $primary = TimetableSlot::create([
                            'class_id' => $slotData['class_id'],
                            'subject_id' => $slotData['subject_id'],
                            'employee_id' => $slotData['employee_id'],
                            'day_of_week' => $slotData['day_of_week'],
                            'period_no' => $slotData['period_no'],
                            'semester' => $slotData['semester'],
                            'room_no' => $slotData['room_no'],
                            'combined_group_id' => null,
                            'is_split' => $slotData['is_split'],
                            'status' => $slotData['status'],
                        ]);

                        foreach ($slotData['combined_classes'] as $comb) {
                            TimetableSlot::create([
                                'class_id' => (int) $comb['class_id'],
                                'subject_id' => (int) $comb['subject_id'],
                                'employee_id' => $slotData['employee_id'],
                                'day_of_week' => $slotData['day_of_week'],
                                'period_no' => $slotData['period_no'],
                                'semester' => $slotData['semester'],
                                'room_no' => $slotData['room_no'],
                                'combined_group_id' => $primary->id,
                                'is_split' => $slotData['is_split'],
                                'status' => $slotData['status'],
                            ]);
                        }
                    }
                });
            } catch (QueryException $e) {
                if (($e->errorInfo[1] ?? null) === 1062) {
                    return redirect()->back()->withErrors([
                        'entries' => 'One of the selected classes is already scheduled for that day and period',
                    ])->withInput();
                }
                throw $e;
            }

            $count = count($expanded);
            audit_log('timetable_bulk_create', "Created {$count} timetable slots in bulk");

            return redirect()->back()->with('success', "{$count} timetable slot(s) created successfully");
        }

        $data = $this->validateRequest();

        if ($user->isStaff()) {
            $data['employee_id'] = $user->id;
            $data['status'] = 'pending_hod';
        } else {
            $this->ensureEmployeeInScope($user, $data['employee_id']);
            $data['status'] = 'approved';
        }

        $pFrom = (int) $data['period_no'];
        $pTo = ! empty($data['period_to']) ? (int) $data['period_to'] : $pFrom;
        if ($pTo < $pFrom) {
            return redirect()->back()->withErrors([
                'period_to' => 'Period To must be after Period',
            ])->withInput();
        }

        $splitEntries = $data['split_entries'] ?? [];
        $isSplit = ! empty($data['is_split']) || ! empty($splitEntries);

        if ($pTo > $pFrom || ! empty($splitEntries)) {
            $classIds = array_merge([$data['class_id']], array_column($data['combined_classes'] ?? [], 'class_id'));
            if (count($classIds) !== count(array_unique($classIds))) {
                return redirect()->back()->withErrors([
                    'combined_classes' => 'A class cannot be combined with itself',
                ])->withInput();
            }

            $seenEmpIds = [(int) $data['employee_id']];
            $seenSubjIds = [(int) $data['subject_id']];
            foreach ($splitEntries as $sIdx => $sp) {
                $spEmp = (int) $sp['employee_id'];
                $spSubj = (int) $sp['subject_id'];
                if (! $user->isStaff()) {
                    $this->ensureEmployeeInScope($user, $spEmp);
                }
                if (in_array($spEmp, $seenEmpIds, true)) {
                    return redirect()->back()->withErrors([
                        "split_entries.{$sIdx}.employee_id" => 'Each split elective batch must have a different staff member.',
                    ])->withInput();
                }
                if (in_array($spSubj, $seenSubjIds, true)) {
                    return redirect()->back()->withErrors([
                        "split_entries.{$sIdx}.subject_id" => 'Each split elective batch must have a different subject.',
                    ])->withInput();
                }
                $seenEmpIds[] = $spEmp;
                $seenSubjIds[] = $spSubj;
            }

            $classSubjectPairs = array_merge(
                [['class_id' => (int) $data['class_id'], 'subject_id' => (int) $data['subject_id']]],
                array_map(fn ($c) => ['class_id' => (int) $c['class_id'], 'subject_id' => (int) $c['subject_id']], $data['combined_classes'] ?? [])
            );

            $semester = ! empty($data['semester']) ? $data['semester'] : setting('academic_semester', 'Odd');
            $roomNo = isset($data['room_no']) ? trim((string) $data['room_no']) : '';
            foreach (range($pFrom, $pTo) as $p) {
                $conflict = $this->findConflicts($classIds, $data['employee_id'], $data['day_of_week'], $p, null, $semester, $isSplit, (int) $data['subject_id'], $classSubjectPairs, $roomNo !== '' ? $roomNo : null);
                if ($conflict) {
                    $field = array_key_first($conflict);
                    return redirect()->back()->withErrors([
                        $field => $conflict[$field] . " (Period {$p})",
                    ])->withInput();
                }

                foreach ($splitEntries as $sIdx => $sp) {
                    $spConflict = $this->findConflicts([$data['class_id']], (int) $sp['employee_id'], $data['day_of_week'], $p, null, $semester, true, (int) $sp['subject_id']);
                    if ($spConflict) {
                        $field = array_key_first($spConflict);
                        return redirect()->back()->withErrors([
                            "split_entries.{$sIdx}.{$field}" => $spConflict[$field] . " (Period {$p})",
                        ])->withInput();
                    }
                }
            }

            try {
                DB::transaction(function () use ($data, $semester, $pFrom, $pTo, $isSplit, $splitEntries) {
                    foreach (range($pFrom, $pTo) as $p) {
                        $primary = TimetableSlot::create([
                            'class_id' => $data['class_id'],
                            'subject_id' => $data['subject_id'],
                            'employee_id' => $data['employee_id'],
                            'day_of_week' => $data['day_of_week'],
                            'period_no' => $p,
                            'semester' => $semester,
                            'room_no' => $data['room_no'] ?? null,
                            'combined_group_id' => null,
                            'is_split' => $isSplit,
                            'status' => $data['status'] ?? 'approved',
                        ]);

                        foreach (($data['combined_classes'] ?? []) as $combined) {
                            TimetableSlot::create([
                                'class_id' => $combined['class_id'],
                                'subject_id' => $combined['subject_id'],
                                'employee_id' => $data['employee_id'],
                                'day_of_week' => $data['day_of_week'],
                                'period_no' => $p,
                                'semester' => $semester,
                                'room_no' => $data['room_no'] ?? null,
                                'combined_group_id' => $primary->id,
                                'is_split' => $isSplit,
                                'status' => $data['status'] ?? 'approved',
                            ]);
                        }

                        foreach ($splitEntries as $sp) {
                            TimetableSlot::create([
                                'class_id' => $data['class_id'],
                                'subject_id' => $sp['subject_id'],
                                'employee_id' => $sp['employee_id'],
                                'day_of_week' => $data['day_of_week'],
                                'period_no' => $p,
                                'semester' => $semester,
                                'room_no' => $sp['room_no'] ?? ($data['room_no'] ?? null),
                                'combined_group_id' => null,
                                'is_split' => true,
                                'status' => $data['status'] ?? 'approved',
                            ]);
                        }
                    }
                });
            } catch (QueryException $e) {
                if (($e->errorInfo[1] ?? null) === 1062) {
                    return redirect()->back()->withErrors([
                        'class_id' => 'One of the selected classes is already scheduled with this subject for this day and period',
                    ])->withInput();
                }
                throw $e;
            }

            TimetableCacheService::invalidate();
            DashboardCacheService::invalidate();
            audit_log('timetable_create', "Created timetable slots: Class #{$data['class_id']}, Day {$data['day_of_week']}, Periods {$pFrom}-{$pTo}");

            $msg = ! empty($splitEntries)
                ? 'Split elective timetable slots created successfully'
                : "Timetable slots (Periods {$pFrom}–{$pTo}) created successfully";

            return redirect()->back()->with('success', $msg);
        }

        return $this->saveSlots($data, $user, 'created successfully');
    }

    public function update(TimetableSlot $slot)
    {
        $user = Auth::user();

        $this->authorizeEdit($slot, $user);
        $this->assertSlotWithinEntryWindow($slot, $user);

        $data = $this->validateRequest();

        if ($user->isStaff()) {
            $data['employee_id'] = $user->id;
            $data['status'] = $slot->status === 'rejected' ? 'pending_hod' : $slot->status;
        } else {
            $this->ensureEmployeeInScope($user, $data['employee_id']);
            $data['status'] = $slot->status ?: 'approved';
        }

        $groupId = $slot->combined_group_id ?? $slot->id;

        return $this->saveSlots($data, $user, 'updated successfully', $groupId);
    }

    public function destroy(TimetableSlot $slot)
    {
        $user = Auth::user();

        $this->authorizeDelete($slot, $user);
        $this->assertSlotWithinEntryWindow($slot, $user);

        $groupId = $slot->combined_group_id ?? $slot->id;
        $count = TimetableSlot::where('combined_group_id', $groupId)->orWhere('id', $groupId)->delete();
        TimetableCacheService::invalidate();
        DashboardCacheService::invalidate();

        audit_log('timetable_delete', "Deleted timetable slot #{$slot->id}" . ($count > 1 ? " (combined group of {$count})" : ''));

        return redirect()->back()->with('success', 'Timetable slot deleted successfully');
    }

    private function assertSlotWithinEntryWindow(TimetableSlot $slot, $user): void
    {
        if ($user->isAdmin() || ! setting('timetable_entry_window_enabled', true)) {
            return;
        }

        $windowDays = max(1, (int) setting('timetable_entry_window_days', 3));
        $cutoff = now()->startOfDay()->subDays($windowDays - 1);

        if ($slot->created_at && \Illuminate\Support\Carbon::parse($slot->created_at)->startOfDay()->lt($cutoff)) {
            throw ValidationException::withMessages([
                'day_of_week' => "Timetable slot can only be modified within {$windowDays} days of creation. Older entries require admin.",
            ]);
        }
    }

    public function approveHod(TimetableSlot $slot)
    {
        $user = Auth::user();
        if (!$user->actsAsHOD() && !$user->isAdmin() && !$user->isPrincipal()) {
            abort(403, 'Unauthorized');
        }

        if ($slot->status !== 'pending_hod') {
            return redirect()->back()->with('error', 'Slot is already ' . $slot->status);
        }

        if ($slot->employee_id === $user->id) {
            return redirect()->back()->with('error', 'You cannot approve your own timetable slot');
        }

        if ($user->actsAsHOD() && ! $user->managesDepartment($slot->employee?->department_id !== null ? (int) $slot->employee->department_id : null)) {
            return redirect()->back()->with('error', 'You can only approve slots from your department');
        }

        if ($user->actsAsHOD() && setting('hod_forward_window_enabled', true)) {
            $windowDays = max(1, (int) setting('hod_forward_window_days', 3));
            $cutoff = now()->startOfDay()->subDays($windowDays - 1);
            if ($slot->created_at && \Illuminate\Support\Carbon::parse($slot->created_at)->startOfDay()->lt($cutoff)) {
                return redirect()->back()->with('error', "HOD forward/approval window ({$windowDays} days) has expired for this timetable slot. Please contact Principal/Admin.");
            }
        }

        $this->updateGroupStatus($slot, 'pending_principal', [
            'hod_approved_by' => $user->id,
            'hod_approved_at' => now(),
        ]);

        audit_log('timetable_hod_approve', "HOD forwarded timetable slot #{$slot->id} to principal");
        \App\Services\NotificationService::notify(
            (int) $slot->employee_id,
            'Timetable Slot Forwarded',
            "Your timetable slot (Day {$slot->day_of_week}, Period {$slot->period_no}) was forwarded to the Principal by HOD.",
            'info',
            '/timetable'
        );
        $principalIds = Employee::whereIn('role', ['principal', 'admin'])->where('is_active', true)->pluck('id');
        \App\Services\NotificationService::notifyMany(
            $principalIds,
            'Timetable Slot Pending Approval',
            "A timetable slot (Day {$slot->day_of_week}, Period {$slot->period_no}) was forwarded by HOD and needs your approval.",
            'warning',
            '/timetable'
        );

        return redirect()->back()->with('success', 'Timetable slot forwarded to Principal');
    }

    public function approvePrincipal(TimetableSlot $slot)
    {
        $user = Auth::user();
        if (!$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if (!in_array($slot->status, ['pending_hod', 'pending_principal'])) {
            return redirect()->back()->with('error', 'Slot cannot be approved at this stage');
        }

        if ((int) $slot->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot approve your own timetable slot');
        }

        $this->updateGroupStatus($slot, 'approved', [
            'principal_approved_by' => $user->id,
            'principal_approved_at' => now(),
        ]);

        audit_log('timetable_principal_approve', "Principal approved timetable slot #{$slot->id}");
        \App\Services\NotificationService::notify(
            (int) $slot->employee_id,
            'Timetable Slot Approved',
            "Your timetable slot (Day {$slot->day_of_week}, Period {$slot->period_no}) has been approved by the Principal.",
            'success',
            '/timetable'
        );

        return redirect()->back()->with('success', 'Timetable slot approved by Principal');
    }

    public function reject(TimetableSlot $slot)
    {
        $user = Auth::user();

        if ($user->actsAsHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            if ($slot->employee_id === $user->id) {
                return redirect()->back()->with('error', 'You cannot reject your own timetable slot');
            }
            if (! $user->managesDepartment($slot->employee?->department_id !== null ? (int) $slot->employee->department_id : null)) {
                return redirect()->back()->with('error', 'You can only reject slots from your department');
            }
        } elseif (!$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        if ((int) $slot->employee_id === (int) $user->id) {
            return redirect()->back()->with('error', 'You cannot reject your own timetable slot');
        }

        if (in_array($slot->status, ['approved', 'rejected'])) {
            return redirect()->back()->with('error', 'Slot cannot be rejected at this stage');
        }

        $reason = trim((string) request()->input('rejection_reason', ''));
        $reason = $reason !== '' ? mb_substr($reason, 0, 500) : null;
        $extra = [];
        if ($reason !== null && \Illuminate\Support\Facades\Schema::hasColumn('timetable', 'rejection_reason')) {
            $extra['rejection_reason'] = $reason;
        }
        $this->updateGroupStatus($slot, 'rejected', $extra);

        audit_log('timetable_reject', "Rejected timetable slot #{$slot->id}" . ($reason ? " (reason: {$reason})" : ''));
        \App\Services\NotificationService::notify(
            (int) $slot->employee_id,
            'Timetable Slot Rejected',
            "Your timetable slot (Day {$slot->day_of_week}, Period {$slot->period_no}) was rejected." . ($reason ? " Reason: {$reason}" : ''),
            'danger',
            '/timetable'
        );

        return redirect()->back()->with('success', 'Timetable slot rejected');
    }

    private function eligibleBulkQuery(array $ids)
    {
        $user = Auth::user();

        $groupIds = TimetableSlot::whereIn('id', $ids)
            ->whereNotNull('combined_group_id')
            ->pluck('combined_group_id')
            ->unique()
            ->all();

        $query = TimetableSlot::query()->where(function ($q) use ($ids, $groupIds) {
            $q->whereIn('id', $ids);
            if ($groupIds !== []) {
                $q->orWhereIn('combined_group_id', $groupIds);
            }
        });

        $query->where('employee_id', '!=', $user->id);

        if ($user->isHOD() && !$user->isAdmin() && !$user->isPrincipal()) {
            $deptIds = $user->managedDepartmentIds();
            $query->whereHas('employee', fn ($q) => $q->whereIn('department_id', $deptIds));
        }

        return $query;
    }

    public function bulkApproveHod()
    {
        $user = Auth::user();
        if (!$user->actsAsHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $ids = request()->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer']])['ids'];

        $query = $this->eligibleBulkQuery($ids)
            ->where('status', 'pending_hod');

        if ($user->actsAsHOD() && setting('hod_forward_window_enabled', true)) {
            $windowDays = max(1, (int) setting('hod_forward_window_days', 3));
            $cutoff = now()->startOfDay()->subDays($windowDays - 1);
            $query->where(fn($q) => $q->whereNull('created_at')->orWhereDate('created_at', '>=', $cutoff->toDateString()));
        }

        $count = $query
            ->update([
                'status' => 'pending_principal',
                'hod_approved_by' => $user->id,
                'hod_approved_at' => now(),
            ]);

        if ($count === 0) {
            return redirect()->back()->with('error', 'No pending timetable slots found to forward');
        }

        TimetableCacheService::invalidate();
        DashboardCacheService::invalidate();
        audit_log('timetable_bulk_hod_approve', "Bulk forwarded {$count} timetable slot(s) to principal");

        return redirect()->back()->with('success', "Forwarded {$count} timetable slot(s) to Principal");
    }

    public function bulkApprovePrincipal()
    {
        $user = Auth::user();
        if (!$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $ids = request()->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer']])['ids'];

        $count = $this->eligibleBulkQuery($ids)
            ->whereIn('status', ['pending_hod', 'pending_principal'])
            ->update([
                'status' => 'approved',
                'principal_approved_by' => $user->id,
                'principal_approved_at' => now(),
            ]);

        if ($count === 0) {
            return redirect()->back()->with('error', 'No pending timetable slots found to approve');
        }

        TimetableCacheService::invalidate();
        DashboardCacheService::invalidate();
        audit_log('timetable_bulk_principal_approve', "Bulk approved {$count} timetable slot(s)");

        return redirect()->back()->with('success', "Approved {$count} timetable slot(s)");
    }

    public function bulkReject()
    {
        $user = Auth::user();
        if (!$user->actsAsHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $ids = request()->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer']])['ids'];

        $count = $this->eligibleBulkQuery($ids)
            ->whereIn('status', ['pending_hod', 'pending_principal'])
            ->update(['status' => 'rejected']);

        if ($count === 0) {
            return redirect()->back()->with('error', 'No pending timetable slots found to reject');
        }

        TimetableCacheService::invalidate();
        DashboardCacheService::invalidate();
        audit_log('timetable_bulk_reject', "Bulk rejected {$count} timetable slot(s)");

        return redirect()->back()->with('success', "Rejected {$count} timetable slot(s)");
    }

    private function authorizeEdit(TimetableSlot $slot, $user): void
    {
        if ($user->isStaff()) {
            if ($slot->employee_id !== $user->id) {
                abort(403, 'You can only edit your own timetable slots');
            }
            if ($slot->status === 'approved') {
                abort(403, 'Approved slots cannot be edited');
            }
            return;
        }

        if (!$user->isAdmin() && !$user->isHOD() && !$user->isPrincipal() && !$user->isVicePrincipal()) {
            abort(403, 'Unauthorized');
        }

        if ($user->actsAsHOD() && ! $user->managesDepartment($slot->employee?->department_id !== null ? (int) $slot->employee->department_id : null)) {
            abort(403, 'You can only manage slots from your department');
        }
    }

    private function authorizeDelete(TimetableSlot $slot, $user): void
    {
        if ($user->isStaff()) {
            if ($slot->employee_id !== $user->id) {
                abort(403, 'You can only delete your own timetable slots');
            }
            if ($slot->status === 'approved') {
                abort(403, 'Approved slots cannot be deleted');
            }
            return;
        }

        if (!$user->isAdmin() && !$user->isHOD() && !$user->isPrincipal() && !$user->isVicePrincipal()) {
            abort(403, 'Unauthorized');
        }

        if ($user->actsAsHOD() && ! $user->managesDepartment($slot->employee?->department_id !== null ? (int) $slot->employee->department_id : null)) {
            abort(403, 'You can only manage slots from your department');
        }
    }

    private function updateGroupStatus(TimetableSlot $slot, string $status, array $extra = []): void
    {
        $groupId = $slot->combined_group_id ?? $slot->id;
        TimetableSlot::where('combined_group_id', $groupId)->orWhere('id', $groupId)
            ->update(array_merge(['status' => $status], $extra));
        TimetableCacheService::invalidate();
        DashboardCacheService::invalidate();
    }

    /**
     * A HOD may only assign work to staff inside their own department.
     */
    private function ensureEmployeeInScope($user, int $employeeId): void
    {
        if (! $user->isHOD()) {
            return;
        }

        $employee = Employee::find($employeeId);

        if ($employee === null || ! $user->managesDepartment($employee->department_id !== null ? (int) $employee->department_id : null)) {
            abort(403, 'You can only assign slots to staff in your department');
        }
    }

    private function validateRequest(): array
    {
        return request()->validate([
            'class_id' => 'required|integer|exists:classes,id',
            'subject_id' => 'required|integer|exists:subjects,id',
            'employee_id' => 'required|integer|exists:employees,id',
            'day_of_week' => 'required|integer|between:1,6',
            'period_no' => 'required|integer|min:1|max:12',
            'period_to' => 'nullable|integer|min:1|max:12',
            'semester' => 'nullable|string|max:10',
            'room_no' => 'nullable|string|max:20',
            'is_split' => 'nullable|boolean',
            'split_entries' => 'nullable|array|max:10',
            'split_entries.*.subject_id' => 'required|integer|exists:subjects,id',
            'split_entries.*.employee_id' => 'required|integer|exists:employees,id',
            'split_entries.*.room_no' => 'nullable|string|max:20',
            'combined_classes' => 'nullable|array|max:10',
            'combined_classes.*.class_id' => 'required|integer|exists:classes,id',
            'combined_classes.*.subject_id' => 'required|integer|exists:subjects,id',
        ]);
    }

    private function saveSlots(array $data, $user, string $verb, ?int $replaceGroupId = null)
    {
        $classIds = array_merge([$data['class_id']], array_column($data['combined_classes'] ?? [], 'class_id'));

        if (count($classIds) !== count(array_unique($classIds))) {
            return redirect()->back()->withErrors([
                'combined_classes' => 'A class cannot be combined with itself',
            ])->withInput();
        }

        $semester = ! empty($data['semester']) ? $data['semester'] : setting('academic_semester', 'Odd');
        $isSplit = ! empty($data['is_split']);
        $classSubjectPairs = array_merge(
            [['class_id' => (int) $data['class_id'], 'subject_id' => (int) $data['subject_id']]],
            array_map(fn ($c) => ['class_id' => (int) $c['class_id'], 'subject_id' => (int) $c['subject_id']], $data['combined_classes'] ?? [])
        );

        $roomNo = isset($data['room_no']) ? trim((string) $data['room_no']) : '';
        $conflict = $this->findConflicts($classIds, $data['employee_id'], $data['day_of_week'], $data['period_no'], $replaceGroupId, $semester, $isSplit, (int) $data['subject_id'], $classSubjectPairs, $roomNo !== '' ? $roomNo : null);
        if ($conflict) {
            return redirect()->back()->withErrors($conflict)->withInput();
        }

        $roomNo = $roomNo !== '' ? $roomNo : null;
        $status = $data['status'] ?? 'approved';
        $combinedCount = count($data['combined_classes'] ?? []);

        try {
            DB::transaction(function () use ($data, $semester, $roomNo, $status, $replaceGroupId, $isSplit) {
                if ($replaceGroupId !== null) {
                    TimetableSlot::where('combined_group_id', $replaceGroupId)
                        ->orWhere('id', $replaceGroupId)
                        ->delete();
                }

                $primary = TimetableSlot::create([
                    'class_id' => $data['class_id'],
                    'subject_id' => $data['subject_id'],
                    'employee_id' => $data['employee_id'],
                    'day_of_week' => $data['day_of_week'],
                    'period_no' => $data['period_no'],
                    'semester' => $semester,
                    'room_no' => $roomNo,
                    'combined_group_id' => null,
                    'is_split' => $isSplit,
                    'status' => $status,
                ]);

                foreach (($data['combined_classes'] ?? []) as $combined) {
                    TimetableSlot::create([
                        'class_id' => $combined['class_id'],
                        'subject_id' => $combined['subject_id'],
                        'employee_id' => $data['employee_id'],
                        'day_of_week' => $data['day_of_week'],
                        'period_no' => $data['period_no'],
                        'semester' => $semester,
                        'room_no' => $roomNo,
                        'combined_group_id' => $primary->id,
                        'is_split' => $isSplit,
                        'status' => $status,
                    ]);
                }
            });
        } catch (QueryException $e) {
            if (($e->errorInfo[1] ?? null) === 1062) {
                return redirect()->back()->withErrors([
                    'class_id' => 'One of the selected classes is already scheduled for this day and period',
                ])->withInput();
            }
            throw $e;
        }

        $detail = "Class #{$data['class_id']}, Day {$data['day_of_week']}, Period {$data['period_no']}";
        if ($combinedCount > 0) {
            $detail .= " + {$combinedCount} combined class(es)";
        }
        audit_log('timetable_create', "{$verb} timetable slot: {$detail}");

        $message = $combinedCount > 0
            ? "Timetable slot (combined with {$combinedCount} class(es)) {$verb}"
            : "Timetable slot {$verb}";

        return redirect()->back()->with('success', $message);
    }

    private function findConflicts(array $classIds, int $employeeId, int $day, int $period, ?int $excludeSlotId = null, ?string $semester = null, bool $isSplit = false, ?int $subjectId = null, ?array $classSubjectPairs = null, ?string $roomNo = null): ?array
    {
        $excludeScope = function ($query) use ($excludeSlotId) {
            if ($excludeSlotId) {
                $query->where(function ($q) use ($excludeSlotId) {
                    $q->where('id', '!=', $excludeSlotId)
                        ->where(function ($inner) use ($excludeSlotId) {
                            $inner->whereNull('combined_group_id')
                                ->orWhere('combined_group_id', '!=', $excludeSlotId);
                        });
                });
            }
        };

        $employeeConflict = TimetableSlot::where('day_of_week', $day)
            ->where('period_no', $period)
            ->forActiveSemester($semester)
            ->where('employee_id', $employeeId)
            ->tap($excludeScope)
            ->exists();

        if ($employeeConflict) {
            return ['employee_id' => 'This employee is already scheduled for this day and period'];
        }

        // unique_slot_v2 is (class_id, subject_id, day_of_week, period_no, semester).
        // When $isSplit is true, allow multiple parallel elective subjects in the same class+day+period.
        $classConflictQuery = TimetableSlot::where('day_of_week', $day)
            ->where('period_no', $period)
            ->forActiveSemester($semester)
            ->tap($excludeScope);

        if ($isSplit && ! empty($classSubjectPairs)) {
            $classConflictQuery->where(function ($q) use ($classSubjectPairs) {
                foreach ($classSubjectPairs as $pair) {
                    $q->orWhere(function ($inner) use ($pair) {
                        $inner->where('class_id', $pair['class_id'])
                            ->where('subject_id', $pair['subject_id']);
                    });
                }
            });
        } elseif ($isSplit && $subjectId !== null) {
            $classConflictQuery->whereIn('class_id', $classIds)->where('subject_id', $subjectId);
        } else {
            $classConflictQuery->whereIn('class_id', $classIds);
        }

        if ($classConflictQuery->exists()) {
            return [
                'class_id' => $isSplit
                    ? 'One of the selected classes is already scheduled with this subject for this day and period'
                    : 'One of the selected classes is already scheduled for this day and period',
            ];
        }

        if ($roomNo !== null && trim($roomNo) !== '') {
            $normalizedRoom = strtolower(trim($roomNo));
            $roomConflict = TimetableSlot::where('day_of_week', $day)
                ->where('period_no', $period)
                ->forActiveSemester($semester)
                ->whereNotNull('room_no')
                ->whereRaw('LOWER(TRIM(room_no)) = ?', [$normalizedRoom])
                ->tap($excludeScope)
                ->with(['schoolClass:id,name', 'employee:id,name'])
                ->first();

            if ($roomConflict) {
                $clsLabel = $roomConflict->schoolClass?->name ?: 'another class';
                $empLabel = $roomConflict->employee?->name ?: 'another staff';

                return [
                    'room_no' => "Room '{$roomNo}' is already occupied by {$clsLabel} ({$empLabel}) on this day and period",
                ];
            }
        }

        return null;
    }

    public function suggestSlots()
    {
        $user = Auth::user();
        if (! $user->isAdmin() && ! $user->isPrincipal() && ! $user->isVicePrincipal() && ! $user->isHOD()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'class_id' => ['required', 'integer', 'exists:classes,id'],
            'room_no' => ['nullable', 'string', 'max:20'],
        ]);

        $semester = (string) setting('academic_semester', 'Odd');
        $periodsPerDay = max(1, min(12, (int) setting('periods_per_day', 6)));
        $empId = (int) $data['employee_id'];
        $classId = (int) $data['class_id'];
        $roomNo = isset($data['room_no']) ? strtolower(trim($data['room_no'])) : '';

        $allSlots = TimetableSlot::query()
            ->forActiveSemester($semester)
            ->toBase()
            ->get(['day_of_week', 'period_no', 'employee_id', 'class_id', 'room_no']);

        $empBusy = [];
        $classBusy = [];
        $roomBusy = [];
        $empHours = 0;

        foreach ($allSlots as $s) {
            $key = "{$s->day_of_week}-{$s->period_no}";
            if ((int) $s->employee_id === $empId) {
                $empBusy[$key] = true;
                $empHours++;
            }
            if ((int) $s->class_id === $classId) {
                $classBusy[$key] = true;
            }
            if ($roomNo !== '' && $s->room_no && strtolower(trim($s->room_no)) === $roomNo) {
                $roomBusy[$key] = true;
            }
        }

        $suggestions = [];
        for ($d = 1; $d <= 6; $d++) {
            for ($p = 1; $p <= $periodsPerDay; $p++) {
                $key = "{$d}-{$p}";
                if (isset($empBusy[$key]) || isset($classBusy[$key]) || ($roomNo !== '' && isset($roomBusy[$key]))) {
                    continue;
                }
                $suggestions[] = [
                    'day_of_week' => $d,
                    'period_no' => $p,
                ];
            }
        }

        return response()->json([
            'employee_hours' => $empHours,
            'suggestions' => $suggestions,
        ]);
    }

    public function swapSlots()
    {
        $user = Auth::user();
        if (! $user->isAdmin() && ! $user->isPrincipal() && ! $user->isVicePrincipal() && ! $user->isHOD()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'slot_a_id' => ['required', 'integer', 'exists:timetable,id'],
            'slot_b_id' => ['required', 'integer', 'exists:timetable,id', 'different:slot_a_id'],
        ]);

        $a = TimetableSlot::findOrFail((int) $data['slot_a_id']);
        $b = TimetableSlot::findOrFail((int) $data['slot_b_id']);

        if ($user->actsAsHOD() && !$user->isPrincipal() && !$user->isAdmin()) {
            $this->ensureEmployeeInScope($user, (int) $a->employee_id);
            $this->ensureEmployeeInScope($user, (int) $b->employee_id);
        }

        if ($a->semester !== $b->semester) {
            return redirect()->back()->with('error', 'Cannot swap slots from different semesters.');
        }

        if ($a->day_of_week === $b->day_of_week && $a->period_no === $b->period_no) {
            return redirect()->back()->with('error', 'Both slots are already on the same day and period.');
        }

        $aDay = (int) $a->day_of_week;
        $aPer = (int) $a->period_no;
        $bDay = (int) $b->day_of_week;
        $bPer = (int) $b->period_no;

        // Check employee clashes outside the two swapped slots
        $aEmpClash = TimetableSlot::where('employee_id', $a->employee_id)
            ->where('day_of_week', $bDay)->where('period_no', $bPer)
            ->forActiveSemester($a->semester)
            ->whereNotIn('id', [$a->id, $b->id])
            ->exists();
        if ($aEmpClash) {
            return redirect()->back()->with('error', 'First slot\'s faculty already has a class at the target time.');
        }

        $bEmpClash = TimetableSlot::where('employee_id', $b->employee_id)
            ->where('day_of_week', $aDay)->where('period_no', $aPer)
            ->forActiveSemester($b->semester)
            ->whereNotIn('id', [$a->id, $b->id])
            ->exists();
        if ($bEmpClash) {
            return redirect()->back()->with('error', 'Second slot\'s faculty already has a class at the target time.');
        }

        DB::transaction(function () use ($a, $b, $aDay, $aPer, $bDay, $bPer) {
            // Move A to temporary period 99 to avoid unique index collision.
            $a->update(['period_no' => 99]);
            $b->update(['day_of_week' => $aDay, 'period_no' => $aPer]);
            $a->update(['day_of_week' => $bDay, 'period_no' => $bPer]);
        });

        TimetableCacheService::invalidate();
        DashboardCacheService::invalidateAll();
        audit_log('timetable_swap', "Swapped timetable slot #{$a->id} (D{$aDay}P{$aPer}) with #{$b->id} (D{$bDay}P{$bPer})");

        return redirect()->back()->with('success', 'Timetable slots swapped successfully.');
    }

    public function exportIcs()
    {
        $user = Auth::user();
        $targetEmpId = (int) (request('employee_id') ?: $user->id);

        if ($targetEmpId !== (int) $user->id) {
            if ($user->isStaff()) {
                abort(403, 'You can only export your own timetable.');
            }
            if ($user->actsAsHOD() && ! $user->isAdmin() && ! $user->isPrincipal() && ! $user->isVicePrincipal()) {
                $targetDept = Employee::where('id', $targetEmpId)->value('department_id');
                if (! $user->managesDepartment($targetDept !== null ? (int) $targetDept : null)) {
                    abort(403, 'You can only export timetables from your department.');
                }
            }
        }

        $employee = Employee::find($targetEmpId);
        if (! $employee) {
            abort(404, 'Employee not found.');
        }

        $slots = TimetableSlot::query()
            ->with(['class:id,name', 'subject:id,name,code'])
            ->where('employee_id', $targetEmpId)
            ->whereIn('status', ['pending_hod', 'pending_principal', 'approved'])
            ->forActiveSemester()
            ->orderBy('day_of_week')
            ->orderBy('period_no')
            ->get();

        $rawTimings = (string) setting('period_timings', '09:00-10:00, 10:00-11:00, 11:00-12:00, 12:00-13:00, 13:00-14:00, 14:00-15:00');
        $timingParts = array_values(array_filter(array_map('trim', explode(',', $rawTimings))));
        $dayCodes = [1 => 'MO', 2 => 'TU', 3 => 'WE', 4 => 'TH', 5 => 'FR', 6 => 'SA'];
        $baseMonday = now()->startOfWeek(\Illuminate\Support\Carbon::MONDAY);
        $stamp = now()->utc()->format('Ymd\THis\Z');
        $escape = static fn (string $v): string => str_replace(["\\", ";", ",", "\r\n", "\n", "\r"], ["\\\\", "\\;", "\\,", "\\n", "\\n", "\\n"], $v);

        $lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Master Timetable//Timetable Export//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'X-WR-CALNAME:' . $escape($employee->name . ' Timetable'),
        ];

        foreach ($slots as $slot) {
            $dow = (int) $slot->day_of_week;
            $period = (int) $slot->period_no;
            if (! isset($dayCodes[$dow])) {
                continue;
            }
            $pair = $timingParts[$period - 1] ?? null;
            if ($pair && preg_match('/^(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})$/', $pair, $m)) {
                $startH = (int) $m[1];
                $startM = (int) $m[2];
                $endH = (int) $m[3];
                $endM = (int) $m[4];
            } else {
                $startH = 8 + $period;
                $startM = 0;
                $endH = $startH + 1;
                $endM = 0;
            }

            $eventDate = $baseMonday->copy()->addDays($dow - 1);
            $dtStart = $eventDate->copy()->setTime($startH, $startM)->format('Ymd\THis');
            $dtEnd = $eventDate->copy()->setTime($endH, $endM)->format('Ymd\THis');
            $subjectLabel = $slot->subject ? ($slot->subject->name . ($slot->subject->code ? " ({$slot->subject->code})" : '')) : 'Class';
            $classLabel = $slot->class?->name ?? '';
            $summary = $classLabel ? "{$subjectLabel} - {$classLabel}" : $subjectLabel;

            $lines[] = 'BEGIN:VEVENT';
            $lines[] = 'UID:timetable-slot-' . $slot->id . '@master-timetable';
            $lines[] = 'DTSTAMP:' . $stamp;
            $lines[] = 'DTSTART:' . $dtStart;
            $lines[] = 'DTEND:' . $dtEnd;
            $lines[] = 'RRULE:FREQ=WEEKLY;BYDAY=' . $dayCodes[$dow];
            $lines[] = 'SUMMARY:' . $escape($summary);
            if ($classLabel) {
                $lines[] = 'LOCATION:' . $escape($classLabel);
            }
            $lines[] = 'DESCRIPTION:' . $escape("Period {$period} ({$employee->name})");
            $lines[] = 'END:VEVENT';
        }

        $lines[] = 'END:VCALENDAR';
        $ics = implode("\r\n", $lines) . "\r\n";
        $filename = preg_replace('/[^A-Za-z0-9_-]+/', '_', $employee->name) . '_timetable.ics';

        return response($ics, 200, [
            'Content-Type' => 'text/calendar; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ]);
    }
}