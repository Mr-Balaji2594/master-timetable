<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\TimetableDraft;
use App\Models\TimetableDraftSlot;
use App\Models\TimetableSlot;
use App\Services\ReferenceCache;
use App\Services\TimetableCacheService;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class TimetableSimulatorController extends Controller
{
    private function canManageAll(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal());
    }

    private function canAccessDraft(TimetableDraft $draft): bool
    {
        $user = Auth::user();
        if (! $user) {
            return false;
        }
        if ($this->canManageAll()) {
            return true;
        }

        return $user->actsAsHOD() && $draft->department_id !== null && $user->managesDepartment((int) $draft->department_id);
    }

    private function detectClashes($slots): array
    {
        $clashes = [];
        $byEmp = [];
        $byClass = [];
        $byRoom = [];

        foreach ($slots as $s) {
            $d = (int) $s->day_of_week;
            $p = (int) $s->period_no;
            $ek = "{$d}|{$p}|{$s->employee_id}";
            if (isset($byEmp[$ek])) {
                $clashes[] = ['type' => 'Faculty', 'day' => $d, 'period' => $p, 'detail' => ($s->employee?->name ?? 'Faculty') . ' double-booked'];
            }
            $byEmp[$ek] = true;

            $ck = "{$d}|{$p}|{$s->class_id}";
            if (isset($byClass[$ck])) {
                $clashes[] = ['type' => 'Class', 'day' => $d, 'period' => $p, 'detail' => ($s->schoolClass?->name ?? 'Class') . ' double-booked'];
            }
            $byClass[$ck] = true;

            $room = strtolower(trim((string) ($s->room_no ?? '')));
            if ($room !== '') {
                $rk = "{$d}|{$p}|{$room}";
                if (isset($byRoom[$rk])) {
                    $clashes[] = ['type' => 'Room', 'day' => $d, 'period' => $p, 'detail' => "Room {$s->room_no} double-booked"];
                }
                $byRoom[$rk] = true;
            }
        }

        return $clashes;
    }

    public function index()
    {
        $user = Auth::user();
        $canManageAll = $this->canManageAll();
        $drafts = TimetableDraft::with(['department:id,name', 'creator:id,name'])
            ->withCount('slots')
            ->when(! $canManageAll, fn ($q) => $q->whereIn('department_id', $user->managedDepartmentIds()))
            ->orderByDesc('created_at')
            ->get()
            ->map(fn ($d) => [
                'id' => (int) $d->id,
                'name' => $d->name,
                'semester' => $d->semester,
                'department_id' => $d->department_id,
                'department_name' => $d->department?->name ?? 'All Departments',
                'status' => $d->status,
                'notes' => $d->notes ?? '',
                'slots_count' => (int) $d->slots_count,
                'creator_name' => $d->creator?->name ?? 'System',
                'published_at' => $d->published_at?->format('d/m/Y h:i A'),
                'created_at' => $d->created_at?->format('d/m/Y h:i A'),
            ]);

        $selectedId = request('draft_id');
        $selected = null;
        if ($selectedId && ctype_digit((string) $selectedId)) {
            $candidate = TimetableDraft::find((int) $selectedId);
            if ($candidate && $this->canAccessDraft($candidate)) {
                $selected = $candidate;
            }
        }

        $slots = [];
        $clashes = [];
        $whatIfResult = null;
        $whatIfEmpId = request('what_if_employee_id');

        if ($selected) {
            $slotModels = $selected->slots()
                ->with(['schoolClass:id,name,year', 'subject:id,code,name', 'employee:id,emp_id,name'])
                ->orderBy('day_of_week')
                ->orderBy('period_no')
                ->get();

            $clashes = $this->detectClashes($slotModels);
            $slots = $slotModels->map(fn ($s) => [
                'id' => (int) $s->id,
                'class_id' => (int) $s->class_id,
                'class_name' => trim(($s->schoolClass?->name ?? '—') . ' ' . ($s->schoolClass?->year ?? '')),
                'subject_id' => (int) $s->subject_id,
                'subject_code' => $s->subject?->code ?? '',
                'subject_name' => $s->subject?->name ?? '—',
                'employee_id' => (int) $s->employee_id,
                'employee_name' => $s->employee?->name ?? '—',
                'day_of_week' => (int) $s->day_of_week,
                'period_no' => (int) $s->period_no,
                'room_no' => $s->room_no ?? '',
            ])->values()->all();

            if ($whatIfEmpId && ctype_digit((string) $whatIfEmpId)) {
                $targetId = (int) $whatIfEmpId;
                $impacted = array_values(array_filter($slots, fn ($s) => $s['employee_id'] === $targetId));
                $whatIfResult = [
                    'employee_id' => $targetId,
                    'employee_name' => Employee::where('id', $targetId)->value('name') ?? 'Selected Faculty',
                    'impacted_count' => count($impacted),
                    'impacted_slots' => $impacted,
                ];
            }
        }

        $deptIds = $canManageAll ? null : $user->managedDepartmentIds();
        $departments = collect(ReferenceCache::departments())
            ->when($deptIds !== null, fn ($c) => $c->filter(fn ($d) => in_array((int) $d['id'], $deptIds, true)))
            ->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])
            ->values();
        $employees = Employee::where('is_active', true)->where('role', '!=', 'admin')
            ->when($deptIds !== null, fn ($q) => $q->whereIn('department_id', $deptIds))
            ->orderBy('name')->get(['id', 'emp_id', 'name']);
        $classes = SchoolClass::where('year', '!=', 'Passed Out')
            ->when($deptIds !== null, fn ($q) => $q->whereIn('department_id', $deptIds))
            ->orderBy('name')->get(['id', 'name', 'year']);
        $subjects = Subject::when($deptIds !== null, fn ($q) => $q->whereIn('department_id', $deptIds))
            ->orderBy('code')->get(['id', 'code', 'name']);

        return Inertia::render('TimetableSimulator/Index', [
            'drafts' => $drafts,
            'selectedDraft' => $selected ? [
                'id' => (int) $selected->id,
                'name' => $selected->name,
                'semester' => $selected->semester,
                'status' => $selected->status,
                'department_id' => $selected->department_id,
            ] : null,
            'slots' => $slots,
            'clashes' => $clashes,
            'whatIfResult' => $whatIfResult,
            'departments' => $departments,
            'employees' => $employees,
            'classes' => $classes,
            'subjects' => $subjects,
            'canManageAll' => $canManageAll,
            'defaultSemester' => (string) setting('academic_semester', 'Odd'),
        ]);
    }

    public function storeDraft()
    {
        $user = Auth::user();
        $data = request()->validate([
            'name' => ['required', 'string', 'max:160'],
            'semester' => ['required', 'in:Odd,Even'],
            'department_id' => ['nullable', 'integer', 'exists:departments,id'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $deptId = ! empty($data['department_id']) ? (int) $data['department_id'] : null;
        if (! $this->canManageAll() && ($deptId === null || ! $user->managesDepartment($deptId))) {
            abort(403, 'Select a department you manage.');
        }

        $draft = DB::transaction(function () use ($data, $deptId, $user) {
            $draft = TimetableDraft::create([
                'name' => trim($data['name']),
                'semester' => $data['semester'],
                'department_id' => $deptId,
                'status' => 'draft',
                'notes' => $data['notes'] ?? null,
                'created_by' => (int) $user->id,
            ]);

            // Clone current live slots for this semester & optional department.
            $live = TimetableSlot::query()
                ->forActiveSemester($data['semester'])
                ->when($deptId !== null, fn ($q) => $q->whereHas('schoolClass', fn ($c) => $c->where('department_id', $deptId)))
                ->get(['class_id', 'subject_id', 'employee_id', 'day_of_week', 'period_no', 'room_no']);

            $now = now();
            $rows = [];
            foreach ($live as $s) {
                $rows[] = [
                    'draft_id' => $draft->id,
                    'class_id' => $s->class_id,
                    'subject_id' => $s->subject_id,
                    'employee_id' => $s->employee_id,
                    'day_of_week' => $s->day_of_week,
                    'period_no' => $s->period_no,
                    'room_no' => $s->room_no,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
            foreach (array_chunk($rows, 150) as $chunk) {
                TimetableDraftSlot::insert($chunk);
            }

            return $draft;
        });

        audit_log('timetable_draft_create', "Created timetable sandbox draft #{$draft->id}: {$draft->name}");

        return redirect()->to("/timetable-simulator?draft_id={$draft->id}")
            ->with('success', 'Sandbox draft created and cloned from live timetable.');
    }

    public function reassignSlot(TimetableDraftSlot $slot)
    {
        $slot->loadMissing('draft');
        if (! $slot->draft || ! $this->canAccessDraft($slot->draft) || $slot->draft->status !== 'draft') {
            abort(403, 'Unauthorized or draft already published.');
        }

        $data = request()->validate([
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'day_of_week' => ['required', 'integer', 'between:1,6'],
            'period_no' => ['required', 'integer', 'between:1,12'],
            'room_no' => ['nullable', 'string', 'max:50'],
        ]);

        $slot->update([
            'employee_id' => (int) $data['employee_id'],
            'day_of_week' => (int) $data['day_of_week'],
            'period_no' => (int) $data['period_no'],
            'room_no' => $data['room_no'] ?? null,
        ]);

        return redirect()->back()->with('success', 'Draft slot updated (live timetable untouched).');
    }

    public function publish(TimetableDraft $draft)
    {
        if (! $this->canAccessDraft($draft) || $draft->status !== 'draft') {
            abort(403, 'Unauthorized or draft already published.');
        }

        $slotModels = $draft->slots()->with(['employee:id,name', 'schoolClass:id,name'])->get();
        $clashes = $this->detectClashes($slotModels);
        if ($clashes !== []) {
            return redirect()->back()->with('error', 'Cannot publish draft: resolve ' . count($clashes) . ' clash(es) first.');
        }

        DB::transaction(function () use ($draft, $slotModels) {
            TimetableSlot::query()
                ->forActiveSemester($draft->semester)
                ->when($draft->department_id !== null, fn ($q) => $q->whereHas('schoolClass', fn ($c) => $c->where('department_id', $draft->department_id)))
                ->delete();

            foreach ($slotModels as $s) {
                TimetableSlot::create([
                    'class_id' => $s->class_id,
                    'subject_id' => $s->subject_id,
                    'employee_id' => $s->employee_id,
                    'day_of_week' => $s->day_of_week,
                    'period_no' => $s->period_no,
                    'semester' => $draft->semester,
                    'room_no' => $s->room_no,
                    'status' => 'approved',
                ]);
            }

            $draft->update([
                'status' => 'published',
                'published_by' => (int) Auth::id(),
                'published_at' => now(),
            ]);
        });

        TimetableCacheService::invalidate();
        audit_log('timetable_draft_publish', "Published sandbox draft #{$draft->id} atomically to live timetable");

        return redirect()->back()->with('success', 'Draft published atomically to the live timetable!');
    }

    public function autoGenerate(TimetableDraft $draft)
    {
        if (! $this->canAccessDraft($draft)) {
            abort(403, 'Unauthorized');
        }
        if ($draft->status === 'published') {
            return redirect()->back()->with('error', 'Published drafts cannot be regenerated.');
        }

        $slots = TimetableDraftSlot::where('draft_id', $draft->id)->orderBy('id')->get();
        if ($slots->isEmpty()) {
            return redirect()->back()->with('error', 'Draft has no slots to optimize.');
        }

        $maxPeriod = max(6, (int) $slots->max('period_no'));
        $days = [1, 2, 3, 4, 5, 6];
        $periods = range(1, $maxPeriod);

        // Hard-constraint occupancy maps
        $empBusy = [];
        $classBusy = [];
        $roomBusy = [];
        // Soft-constraint counters
        $empDayLoad = [];
        $classSubjDay = [];

        $moved = 0;
        $unplaced = 0;
        $assignments = [];

        // Place busier faculty/classes first for better packing
        $empTotals = $slots->countBy('employee_id')->all();
        $ordered = $slots->sortByDesc(fn ($s) => $empTotals[$s->employee_id] ?? 0)->values();

        foreach ($ordered as $slot) {
            $empId = (int) $slot->employee_id;
            $classId = (int) $slot->class_id;
            $subjId = (int) $slot->subject_id;
            $room = strtolower(trim((string) ($slot->room_no ?? '')));

            $bestScore = PHP_INT_MAX;
            $bestDay = null;
            $bestPeriod = null;

            foreach ($days as $d) {
                foreach ($periods as $p) {
                    if (isset($empBusy["{$d}|{$p}|{$empId}"])) {
                        continue;
                    }
                    if (isset($classBusy["{$d}|{$p}|{$classId}"])) {
                        continue;
                    }
                    if ($room !== '' && isset($roomBusy["{$d}|{$p}|{$room}"])) {
                        continue;
                    }

                    // Soft penalty: daily faculty load, consecutive run (>2), repeated subject on same day
                    $dayLoad = $empDayLoad["{$d}|{$empId}"] ?? 0;
                    $consec = (isset($empBusy["{$d}|" . ($p - 1) . "|{$empId}"]) ? 1 : 0)
                        + (isset($empBusy["{$d}|" . ($p - 2) . "|{$empId}"]) ? 1 : 0)
                        + (isset($empBusy["{$d}|" . ($p + 1) . "|{$empId}"]) ? 1 : 0);
                    $sameSubjToday = $classSubjDay["{$d}|{$classId}|{$subjId}"] ?? 0;
                    $stayBonus = ($d === (int) $slot->day_of_week && $p === (int) $slot->period_no) ? -1 : 0;

                    $score = ($dayLoad * 4) + ($consec >= 2 ? 12 : $consec * 2) + ($sameSubjToday * 8) + $stayBonus;
                    if ($score < $bestScore) {
                        $bestScore = $score;
                        $bestDay = $d;
                        $bestPeriod = $p;
                    }
                }
            }

            if ($bestDay === null) {
                $unplaced++;
                continue;
            }

            $empBusy["{$bestDay}|{$bestPeriod}|{$empId}"] = true;
            $classBusy["{$bestDay}|{$bestPeriod}|{$classId}"] = true;
            if ($room !== '') {
                $roomBusy["{$bestDay}|{$bestPeriod}|{$room}"] = true;
            }
            $empDayLoad["{$bestDay}|{$empId}"] = ($empDayLoad["{$bestDay}|{$empId}"] ?? 0) + 1;
            $classSubjDay["{$bestDay}|{$classId}|{$subjId}"] = ($classSubjDay["{$bestDay}|{$classId}|{$subjId}"] ?? 0) + 1;

            if ($bestDay !== (int) $slot->day_of_week || $bestPeriod !== (int) $slot->period_no) {
                $moved++;
            }
            $assignments[$slot->id] = [$bestDay, $bestPeriod];
        }

        DB::transaction(function () use ($assignments) {
            foreach ($assignments as $slotId => [$d, $p]) {
                TimetableDraftSlot::where('id', $slotId)->update([
                    'day_of_week' => $d,
                    'period_no' => $p,
                ]);
            }
        });

        audit_log('timetable_draft_auto_generate', "Auto-optimized draft #{$draft->id}: moved {$moved} slot(s), unplaced {$unplaced}");

        $msg = "Auto-generated schedule: {$moved} slot(s) repositioned.";
        if ($unplaced > 0) {
            $msg .= " {$unplaced} slot(s) could not be placed without a clash.";

            return redirect()->back()->with('error', $msg);
        }

        return redirect()->back()->with('success', $msg);
    }

    public function destroy(TimetableDraft $draft)
    {
        if (! $this->canAccessDraft($draft)) {
            abort(403, 'Unauthorized');
        }

        $name = $draft->name;
        $draft->delete();
        audit_log('timetable_draft_delete', "Deleted timetable draft #{$draft->id}: {$name}");

        return redirect()->to('/timetable-simulator')->with('success', 'Draft deleted.');
    }
}
