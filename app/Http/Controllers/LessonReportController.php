<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;

class LessonReportController extends Controller
{
    public function index()
    {
        $user = Auth::user();
        $deptEmployeeIds = $user->isHOD()
            ? Employee::where('department_id', $user->department_id)->pluck('id')
            : null;

        $reports = LessonPlan::select([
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
            ->when($user->isHOD(), fn($q) => $q->whereIn('employee_id', $deptEmployeeIds))
            ->when($user->isStaff(), fn($q) => $q->where('employee_id', $user->id))
            ->where('status', 'approved')
            ->forActiveSemester()
            ->when(request('employee_id'), fn($q, $v) => $q->where('employee_id', $v))
            ->when(request('class_id'), fn($q, $v) => $q->where('class_id', $v))
            ->when(request('subject_id'), fn($q, $v) => $q->where('subject_id', $v))
            ->when(request('status'), fn($q, $v) => $q->where('status', $v))
            ->when(request('from_date'), fn($q, $v) => $q->whereDate('plan_date', '>=', $v))
            ->when(request('to_date'), fn($q, $v) => $q->whereDate('plan_date', '<=', $v))
            ->orderByDesc('plan_date')
            ->get()
            ->map(fn($p) => [
                'id' => $p->id,
                'employee_id' => $p->employee_id,
                'class_id' => $p->class_id,
                'subject_id' => $p->subject_id,
                'day' => $p->day,
                'period' => $p->period,
                'semester' => $p->semester,
                'topic' => $p->topic,
                'description' => $p->description,
                'unit' => $p->unit,
                'plan_date' => $p->plan_date?->format('Y-m-d'),
                'status' => $p->status,
                'hod_approved_at' => $p->hod_approved_at?->format('d/m/Y H:i:s'),
                'principal_approved_at' => $p->principal_approved_at?->format('d/m/Y H:i:s'),
                'employee' => $p->employee ? ['id' => $p->employee->id, 'emp_id' => $p->employee->emp_id, 'name' => $p->employee->name, 'designation' => $p->employee->designation, 'department' => $p->employee->department ? ['name' => $p->employee->department->name] : null] : null,
                'class' => $p->class ? ['id' => $p->class->id, 'name' => $p->class->name, 'department' => $p->class->department ? ['name' => $p->class->department->name] : null, 'year' => $p->class->year] : null,
                'subject' => $p->subject ? ['id' => $p->subject->id, 'name' => $p->subject->name, 'code' => $p->subject->code] : null,
                'combined_classes' => $p->combinedClasses->map(fn($c) => [
                    'id' => $c->id,
                    'name' => $c->name,
                    'department' => $c->department ? ['name' => $c->department->name] : null,
                    'year' => $c->year,
                ])->values(),
                'hod_approver' => $p->hodApprover ? ['name' => $p->hodApprover->name] : null,
                'principal_approver' => $p->principalApprover ? ['name' => $p->principalApprover->name] : null,
            ]);

        $isScoped = ($user->isHOD() || $user->isStaff());
        $deptScope = fn($q) => $q->where('department_id', $user->department_id);

        $employees = Employee::where('is_active', true)
            ->when($isScoped, $deptScope)
            ->when($user->isStaff(), fn($q) => $q->where('id', $user->id))
            ->orderBy('name')
            ->get(['id', 'emp_id', 'name']);

        $classes = SchoolClass::when($isScoped, $deptScope)
            ->orderBy('name')
            ->get(['id', 'name']);

        $subjects = Subject::when($isScoped, $deptScope)
            ->orderBy('name')
            ->get(['id', 'name']);

        $leaves = LeaveRequest::where('status', 'approved')
            ->when($user->isStaff(), fn($q) => $q->where('employee_id', $user->id))
            ->when($deptEmployeeIds !== null, fn($q) => $q->whereIn('employee_id', $deptEmployeeIds))
            ->get(['employee_id', 'leave_date', 'due_date', 'nature', 'days']);

        $substitutions = SubstitutionDuty::whereIn('status', ['pending', 'completed'])
            ->when($user->isStaff(), fn($q) => $q->where('substitute_employee_id', $user->id))
            ->when($deptEmployeeIds !== null, fn($q) => $q->whereIn('substitute_employee_id', $deptEmployeeIds))
            ->get([
                'original_employee_id', 'substitute_employee_id', 'leave_date',
                'status', 'compensated', 'compensation_hours',
            ]);

        $lopByEmployee = Employee::when($user->isStaff(), fn($q) => $q->where('id', $user->id))
            ->when($user->isHOD(), $deptScope)
            ->get(['id', 'loss_of_pay_availed'])
            ->mapWithKeys(fn($e) => [$e->id => (float) ($e->loss_of_pay_availed ?? 0)]);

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
