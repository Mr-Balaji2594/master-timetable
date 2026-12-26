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

    public function index()
    {
        $user = Auth::user();
        $canManage = $this->canManage();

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

        if (! $canManage && $user->isStaff()) {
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

        $classes = collect(ReferenceCache::classes())->map(fn ($c) => [
            'id' => $c['id'],
            'label' => "{$c['name']} - " . ($c['department']['name'] ?? '') . " - {$c['year']}",
        ])->values();

        $subjects = collect(ReferenceCache::subjects())->map(fn ($s) => [
            'id' => $s['id'],
            'label' => "{$s['name']}" . ($s['code'] ? " ({$s['code']})" : ''),
        ])->values();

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
            'classes' => $classes,
            'subjects' => $subjects,
            'defaultSemester' => setting('academic_semester', 'Odd'),
            'canManage' => $canManage,
        ]);
    }

    public function store()
    {
        if (! $this->canManage()) {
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

        $schedule = ExamSchedule::create([
            ...$data,
            'semester' => $data['semester'] ?? setting('academic_semester', 'Odd'),
            'created_by' => (int) Auth::id(),
        ]);

        audit_log('exam_schedule_create', "Created exam schedule #{$schedule->id}: {$schedule->exam_name}");

        return redirect()->back()->with('success', 'Exam schedule added.');
    }

    public function update(ExamSchedule $examSchedule)
    {
        if (! $this->canManage()) {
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

        $examSchedule->update([
            ...$data,
            'semester' => $data['semester'] ?? $examSchedule->semester ?? setting('academic_semester', 'Odd'),
        ]);

        audit_log('exam_schedule_update', "Updated exam schedule #{$examSchedule->id}: {$examSchedule->exam_name}");

        return redirect()->back()->with('success', 'Exam schedule updated.');
    }

    public function destroy(ExamSchedule $examSchedule)
    {
        if (! $this->canManage()) {
            abort(403, 'Unauthorized');
        }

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
            ->whereNotIn('role', ['admin', 'office_admin', 'principal'])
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
