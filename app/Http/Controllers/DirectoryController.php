<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\TimetableSlot;
use App\Services\ReferenceCache;
use App\Services\ReportCache;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class DirectoryController extends Controller
{
    private function currentPeriodIndex(): ?int
    {
        $tz = (string) setting('timezone', config('app.timezone', 'Asia/Kolkata'));
        $now = Carbon::now($tz)->format('H:i');
        $raw = (string) setting('period_timings', '09:00-10:00, 10:00-11:00, 11:00-12:00, 12:00-13:00, 13:00-14:00');
        $slots = array_values(array_filter(array_map('trim', explode(',', $raw))));

        foreach ($slots as $idx => $slot) {
            if (preg_match('/^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/', $slot, $m)) {
                if ($now >= $m[1] && $now <= $m[2]) {
                    return $idx + 1;
                }
            }
        }

        return null;
    }

    public function index()
    {
        $user = Auth::user();
        $isAdmin = $user && $user->isAdmin();
        $today = now()->toDateString();
        $periodNo = $this->currentPeriodIndex();
        $dayOrder = AcademicCalendar::workingDayMap()[$today] ?? null;

        $rows = ReportCache::remember(
            'directory.' . ($isAdmin ? 'admin' : 'public') . ".{$today}.p" . ($periodNo ?? 'off'),
            60,
            function () use ($isAdmin, $today, $periodNo, $dayOrder) {
                $query = Employee::query()
            ->with('department:id,name')
            ->where('role', '!=', 'admin')
            ->orderBy('name');

        if (! $isAdmin) {
            $query->where('is_active', true);
        }

        $employees = $query->get([
            'id', 'emp_id', 'name', 'designation', 'role', 'mode',
            'email', 'phone', 'photo_path', 'department_id', 'is_active',
        ]);

        $empIds = $employees->pluck('id')->all();

        $onLeaveIds = $empIds === [] ? [] : LeaveRequest::whereIn('employee_id', $empIds)
            ->where('status', 'approved')
            ->whereNotIn('nature', ['early_permission', 'late_permission'])
            ->where('leave_date', '<=', $today)
            ->where(fn ($q) => $q->where('due_date', '>=', $today)
                ->orWhere(fn ($q2) => $q2->whereNull('due_date')->where('leave_date', '=', $today)))
            ->pluck('employee_id')
            ->all();
        $onLeaveMap = array_flip($onLeaveIds);

        $inClassMap = [];
        if ($periodNo !== null && $dayOrder !== null && $empIds !== []) {
            $slots = TimetableSlot::with(['schoolClass:id,name', 'subject:id,name'])
                ->whereIn('employee_id', $empIds)
                ->where('day_of_week', $dayOrder)
                ->where('period_no', $periodNo)
                ->where('status', 'approved')
                ->forActiveSemester()
                ->get();

            foreach ($slots as $s) {
                $inClassMap[(int) $s->employee_id] = [
                    'room_no' => $s->room_no ?: '—',
                    'class_name' => $s->schoolClass?->name ?? '',
                    'subject_name' => $s->subject?->name ?? '',
                ];
            }
        }

        $rows = $employees->map(function ($e) use ($onLeaveMap, $inClassMap) {
            $status = 'available';
            $statusLabel = 'Available / Free';
            if (! $e->is_active) {
                $status = 'inactive';
                $statusLabel = 'Inactive';
            } elseif (isset($onLeaveMap[$e->id])) {
                $status = 'on_leave';
                $statusLabel = 'On Leave';
            } elseif (isset($inClassMap[$e->id])) {
                $c = $inClassMap[$e->id];
                $status = 'in_class';
                $statusLabel = 'In Class' . ($c['room_no'] && $c['room_no'] !== '—' ? " — {$c['room_no']}" : '');
            }

            return [
                'id' => (int) $e->id,
                'emp_id' => $e->emp_id,
                'name' => $e->name,
                'designation' => $e->designation ?? '',
                'role' => $e->role,
                'mode' => $e->mode ?? '',
                'email' => $e->email ?? '',
                'phone' => $e->phone ?? '',
                'photo_url' => $e->photo_path ? '/profile-photo/' . basename($e->photo_path) : null,
                'department_id' => $e->department_id,
                'department_name' => $e->department?->name ?? '—',
                'is_active' => (bool) $e->is_active,
                'status' => $status,
                'status_label' => $statusLabel,
                'class_info' => $inClassMap[$e->id] ?? null,
            ];
        })->values();

                return $rows->all();
            }
        );

        $departments = collect(ReferenceCache::departments())->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])->values();

        return Inertia::render('Directory/Index', [
            'staff' => $rows,
            'departments' => $departments,
            'currentPeriod' => $periodNo,
            'dayOrder' => $dayOrder,
            'institution' => (string) setting('institution_name', config('app.name', 'Master Timetable')),
            'isAdmin' => $isAdmin,
        ]);
    }
}
