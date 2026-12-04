<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class LessonReportController extends Controller
{
    public function index()
    {
        $user = Auth::user();
        $deptEmployeeIds = $user->isHOD()
            ? Employee::where('department_id', $user->department_id)->pluck('id')->all()
            : null;

        $rows = LessonPlan::query()
            ->when($user->isHOD(), fn ($q) => $q->whereIn('lesson_plans.employee_id', $deptEmployeeIds))
            ->when($user->isStaff(), fn ($q) => $q->where('lesson_plans.employee_id', $user->id))
            ->where('lesson_plans.status', 'approved')
            ->forActiveSemester()
            ->when(request('employee_id'), fn ($q, $v) => $q->where('lesson_plans.employee_id', $v))
            ->when(request('class_id'), fn ($q, $v) => $q->where('lesson_plans.class_id', $v))
            ->when(request('subject_id'), fn ($q, $v) => $q->where('lesson_plans.subject_id', $v))
            ->when(request('status'), fn ($q, $v) => $q->where('lesson_plans.status', $v))
            ->when(request('from_date'), fn ($q, $v) => $q->where('lesson_plans.plan_date', '>=', $v))
            ->when(request('to_date'), fn ($q, $v) => $q->where('lesson_plans.plan_date', '<=', $v))
            ->leftJoin('employees as emp', 'emp.id', '=', 'lesson_plans.employee_id')
            ->leftJoin('departments as emp_dept', 'emp_dept.id', '=', 'emp.department_id')
            ->leftJoin('classes as cls', 'cls.id', '=', 'lesson_plans.class_id')
            ->leftJoin('departments as cls_dept', 'cls_dept.id', '=', 'cls.department_id')
            ->leftJoin('subjects as sub', 'sub.id', '=', 'lesson_plans.subject_id')
            ->leftJoin('employees as hod_emp', 'hod_emp.id', '=', 'lesson_plans.hod_approved_by')
            ->leftJoin('employees as pri_emp', 'pri_emp.id', '=', 'lesson_plans.principal_approved_by')
            ->orderByDesc('lesson_plans.plan_date')
            ->toBase()
            ->get([
                'lesson_plans.id',
                'lesson_plans.employee_id',
                'lesson_plans.class_id',
                'lesson_plans.subject_id',
                'lesson_plans.day',
                'lesson_plans.period',
                'lesson_plans.semester',
                'lesson_plans.topic',
                'lesson_plans.description',
                'lesson_plans.unit',
                'lesson_plans.plan_date',
                'lesson_plans.status',
                'lesson_plans.hod_approved_at',
                'lesson_plans.principal_approved_at',
                'emp.emp_id as emp_code',
                'emp.name as emp_name',
                'emp.designation as emp_designation',
                'emp_dept.name as emp_dept_name',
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

        $reports = $rows->map(fn ($p) => [
            'id' => (int) $p->id,
            'employee_id' => (int) $p->employee_id,
            'class_id' => $p->class_id !== null ? (int) $p->class_id : null,
            'subject_id' => $p->subject_id !== null ? (int) $p->subject_id : null,
            'day' => $p->day !== null ? (int) $p->day : null,
            'period' => $p->period !== null ? (int) $p->period : null,
            'semester' => $p->semester,
            'topic' => $p->topic,
            'description' => $p->description,
            'unit' => $p->unit,
            'plan_date' => $p->plan_date ? substr((string) $p->plan_date, 0, 10) : null,
            'status' => $p->status,
            'hod_approved_at' => $p->hod_approved_at ? date('d/m/Y H:i:s', strtotime((string) $p->hod_approved_at)) : null,
            'principal_approved_at' => $p->principal_approved_at ? date('d/m/Y H:i:s', strtotime((string) $p->principal_approved_at)) : null,
            'employee' => $p->emp_name !== null ? [
                'id' => (int) $p->employee_id,
                'emp_id' => $p->emp_code,
                'name' => $p->emp_name,
                'designation' => $p->emp_designation,
                'department' => $p->emp_dept_name !== null ? ['name' => $p->emp_dept_name] : null,
            ] : null,
            'class' => $p->class_name !== null ? [
                'id' => (int) $p->class_id,
                'name' => $p->class_name,
                'department' => $p->class_dept_name !== null ? ['name' => $p->class_dept_name] : null,
                'year' => $p->class_year,
            ] : null,
            'subject' => $p->subject_name !== null ? ['id' => (int) $p->subject_id, 'name' => $p->subject_name, 'code' => $p->subject_code] : null,
            'combined_classes' => $combinedByPlan[$p->id] ?? [],
            'hod_approver' => $p->hod_name !== null ? ['name' => $p->hod_name] : null,
            'principal_approver' => $p->pri_name !== null ? ['name' => $p->pri_name] : null,
        ])->all();

        $isScoped = ($user->isHOD() || $user->isStaff());
        $deptId = (int) $user->department_id;

        $employees = collect(ReferenceCache::activeEmployees())
            ->when($isScoped, fn ($c) => $c->where('department_id', $deptId))
            ->when($user->isStaff(), fn ($c) => $c->where('id', (int) $user->id))
            ->map(fn ($e) => ['id' => $e['id'], 'emp_id' => $e['emp_id'], 'name' => $e['name']])
            ->values();

        $classes = collect(ReferenceCache::classes())
            ->when($isScoped, fn ($c) => $c->where('department_id', $deptId))
            ->map(fn ($c) => ['id' => $c['id'], 'name' => $c['name']])
            ->values();

        $subjects = collect(ReferenceCache::subjects())
            ->when($isScoped, fn ($c) => $c->where('department_id', $deptId))
            ->map(fn ($s) => ['id' => $s['id'], 'name' => $s['name']])
            ->values();

        $leaves = LeaveRequest::query()
            ->where('status', 'approved')
            ->when($user->isStaff(), fn ($q) => $q->where('employee_id', $user->id))
            ->when($deptEmployeeIds !== null, fn ($q) => $q->whereIn('employee_id', $deptEmployeeIds))
            ->toBase()
            ->get(['employee_id', 'leave_date', 'due_date', 'nature', 'days']);

        $substitutions = SubstitutionDuty::query()
            ->whereIn('status', ['pending', 'completed'])
            ->when($user->isStaff(), fn ($q) => $q->where('substitute_employee_id', $user->id))
            ->when($deptEmployeeIds !== null, fn ($q) => $q->whereIn('substitute_employee_id', $deptEmployeeIds))
            ->toBase()
            ->get([
                'original_employee_id', 'substitute_employee_id', 'leave_date',
                'status', 'compensated', 'compensation_hours',
            ]);

        $lopByEmployee = Employee::query()
            ->when($user->isStaff(), fn ($q) => $q->where('id', $user->id))
            ->when($user->isHOD(), fn ($q) => $q->where('department_id', $deptId))
            ->toBase()
            ->get(['id', 'loss_of_pay_availed'])
            ->mapWithKeys(fn ($e) => [$e->id => (float) ($e->loss_of_pay_availed ?? 0)]);

        $fromDate = request('from_date');
        $toDate = request('to_date');
        $calendarStats = Cache::remember(
            "lesson_report_working_days_v2:{$fromDate}:{$toDate}",
            600,
            function () use ($fromDate, $toDate) {
                $row = AcademicCalendar::where('is_working_day', true)
                    ->when($fromDate, fn($q, $v) => $q->where('calendar_date', '>=', $v))
                    ->when($toDate, fn($q, $v) => $q->where('calendar_date', '<=', $v))
                    ->toBase()
                    ->selectRaw("COUNT(*) as total, SUM(CASE WHEN session = 'June-November' THEN 1 ELSE 0 END) as odd_days")
                    ->first();

                return [
                    'total' => (int) ($row->total ?? 0),
                    'odd_days' => (int) ($row->odd_days ?? 0),
                ];
            }
        );
        $workingDays = $calendarStats['total'];
        $oddCollegeDays = $calendarStats['odd_days'];

        $timetableSlots = TimetableSlot::when($user->isStaff(), fn($q) => $q->where('employee_id', $user->id))
            ->when($deptEmployeeIds !== null, fn($q) => $q->whereIn('employee_id', $deptEmployeeIds))
            ->forActiveSemester()
            ->get(['id', 'employee_id', 'class_id', 'subject_id', 'day_of_week', 'period_no', 'combined_group_id']);

        return Inertia::render('LessonReport/Index', [
            'reports' => $reports,
            'employees' => $employees,
            'classes' => $classes,
            'subjects' => $subjects,
            'leaves' => $leaves,
            'substitutions' => $substitutions,
            'lopByEmployee' => $lopByEmployee,
            'academicWorkingDays' => $workingDays,
            'academicOddCollegeDays' => $oddCollegeDays,
            'timetableSlots' => $timetableSlots,
            'filters' => request()->only(['employee_id', 'class_id', 'subject_id', 'status', 'from_date', 'to_date']),
        ]);
    }

    public function export()
    {
        $user = Auth::user();

        $deptEmployeeIds = $user->isHOD()
            ? Employee::where('department_id', $user->department_id)->pluck('id')
            : null;

        $plans = LessonPlan::select([
                'id', 'employee_id', 'class_id', 'subject_id',
                'day', 'period', 'semester', 'topic', 'description',
                'unit', 'plan_date', 'status',
                'hod_approved_by', 'hod_approved_at',
                'principal_approved_by', 'principal_approved_at',
            ])
            ->with([
                'employee:id,emp_id,name,designation,department_id',
                'employee.department:id,name',
                'class:id,name,department_id,year',
                'class.department:id,name',
                'subject:id,name,code',
                'combinedClasses:id,name,department_id,year',
                'combinedClasses.department:id,name',
                'hodApprover:id,name',
                'principalApprover:id,name',
            ])
            ->when($deptEmployeeIds !== null, fn($q) => $q->whereIn('employee_id', $deptEmployeeIds))
            ->when($user->isStaff(), fn($q) => $q->where('employee_id', $user->id))
            ->where('status', 'approved')
            ->forActiveSemester()
            ->when(request('employee_id'), fn($q, $v) => $q->where('employee_id', $v))
            ->when(request('class_id'), fn($q, $v) => $q->where('class_id', $v))
            ->when(request('subject_id'), fn($q, $v) => $q->where('subject_id', $v))
            ->when(request('status'), fn($q, $v) => $q->where('status', $v))
            ->when(request('from_date'), fn($q, $v) => $q->whereDate('plan_date', '>=', $v))
            ->when(request('to_date'), fn($q, $v) => $q->whereDate('plan_date', '<=', $v))
            ->get()
            ->sortBy(fn($p) => [
                strtolower($p->employee?->name ?? ''),
                strtolower($p->class?->name ?? ''),
                $p->plan_date ?? '',
            ])
            ->values();

        $filename = 'lesson_reports_' . now()->format('Ymd_His') . '.csv';

        $headers = [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ];

        $dayLabels = [1 => 'I', 2 => 'II', 3 => 'III', 4 => 'IV', 5 => 'V', 6 => 'VI'];

        $callback = function () use ($plans, $dayLabels) {
            $handle = fopen('php://output', 'w');
            fwrite($handle, "\xEF\xBB\xBF");

            fputcsv($handle, [
                'Employee Name', 'Emp ID', 'Designation', 'Employee Department',
                'Class', 'Class Department', 'Combined Classes',
                'Subject', 'Subject Code', 'Day', 'Period', 'Semester',
                'Topic', 'Unit', 'Description', 'Plan Date',
                'Status', 'HOD Approved By', 'HOD Approved At', 'Principal Approved By', 'Principal Approved At',
            ]);

            foreach ($plans as $p) {
                $combined = $p->combinedClasses->map(fn($c) => $c->name)->implode('; ');
                $day = $p->day ? ($dayLabels[$p->day] ?? $p->day) : '';

                fputcsv($handle, array_map(self::csvCell(...), [
                    $p->employee?->name ?? '',
                    $p->employee?->emp_id ?? '',
                    $p->employee?->designation ?? '',
                    $p->employee?->department?->name ?? '',
                    $p->class?->name ?? '',
                    $p->class?->department?->name ?? '',
                    $combined,
                    $p->subject?->name ?? '',
                    $p->subject?->code ?? '',
                    $day,
                    $p->period ?? '',
                    $p->semester ?? '',
                    $p->topic,
                    $p->unit ?? '',
                    $p->description ?? '',
                    $p->plan_date?->toDateString() ?? '',
                    $p->status,
                    $p->hodApprover?->name ?? '',
                    $p->hod_approved_at?->toDateTimeString() ?? '',
                    $p->principalApprover?->name ?? '',
                    $p->principal_approved_at?->toDateTimeString() ?? '',
                ]));
            }

            fclose($handle);
        };

        audit_log('lesson_report_export', "Exported lesson reports to CSV: {$filename}");

        return response()->stream($callback, 200, $headers);
    }

    /**
     * Neutralise spreadsheet formula injection. Cells beginning with
     * =, +, -, @, TAB or CR would otherwise be executed by Excel/LibreOffice
     * when the exported file is opened. Lesson plan topic/description are
     * authored by ordinary staff, so this is attacker-controlled input.
     */
    private static function csvCell(mixed $value): string
    {
        $value = (string) ($value ?? '');

        if ($value !== '' && preg_match('/\A[=+\-@\t\r]/', $value) === 1) {
            $value = "'" . $value;
        }

        return $value;
    }
}
