<?php

namespace App\Console\Commands;

use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\TimetableSlot;
use App\Services\DashboardCacheService;
use App\Services\NotificationService;
use App\Services\TimetableCacheService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Schema;

class CheckApprovalDeadlines extends Command
{
    protected $signature = 'approvals:check-deadlines {--escalate : Auto-escalate expired pending_hod items to pending_principal}';

    protected $description = 'Remind HODs about pending approvals expiring tomorrow and optionally escalate overdue items to Principal.';

    public function handle(): int
    {
        if (! setting('hod_forward_window_enabled', true)) {
            $this->info('HOD forward window is disabled; skipping.');

            return self::SUCCESS;
        }

        $windowDays = max(1, (int) setting('hod_forward_window_days', 3));
        $cutoff = now()->startOfDay()->subDays($windowDays - 1)->toDateString();
        $expiringTomorrowDate = $cutoff;
        $shouldEscalate = (bool) $this->option('escalate');

        $hods = Employee::where('role', 'hod')->where('is_active', true)->get();
        $principalIds = Employee::whereIn('role', ['principal', 'admin'])->where('is_active', true)->pluck('id')->all();

        $totalReminded = 0;
        $totalEscalated = 0;

        $sources = [
            [
                'label' => 'Leave Request(s)',
                'href' => '/leave',
                'model' => LeaveRequest::class,
                'table' => 'leave_requests',
                'date_col' => Schema::hasColumn('leave_requests', 'created_at') ? 'created_at' : 'leave_date',
            ],
            [
                'label' => 'Lesson Plan(s)',
                'href' => '/lesson-plans',
                'model' => LessonPlan::class,
                'table' => 'lesson_plans',
                'date_col' => Schema::hasColumn('lesson_plans', 'created_at') ? 'created_at' : 'plan_date',
            ],
            [
                'label' => 'Timetable Slot(s)',
                'href' => '/timetable',
                'model' => TimetableSlot::class,
                'table' => 'timetable',
                'date_col' => Schema::hasColumn('timetable', 'created_at') ? 'created_at' : null,
            ],
        ];

        foreach ($sources as $src) {
            if ($src['date_col'] === null) {
                continue;
            }

            $modelClass = $src['model'];
            $dateCol = $src['date_col'];

            // 1. Remind HODs about items on the last day of their approval window.
            $expiring = $modelClass::query()
                ->with('employee:id,department_id')
                ->where('status', 'pending_hod')
                ->whereDate($dateCol, '=', $expiringTomorrowDate)
                ->get();

            if ($expiring->isNotEmpty()) {
                $byDept = $expiring->groupBy(fn ($r) => (int) ($r->employee?->department_id ?? 0));
                foreach ($byDept as $deptId => $items) {
                    if ($deptId <= 0) {
                        continue;
                    }
                    $targetHodIds = $hods
                        ->filter(fn ($hod) => $hod->managesDepartment($deptId))
                        ->pluck('id')
                        ->all();

                    if ($targetHodIds !== []) {
                        $cnt = $items->count();
                        NotificationService::notifyMany(
                            $targetHodIds,
                            "HOD Deadline Today: {$cnt} {$src['label']}",
                            "{$cnt} pending {$src['label']} will expire after today's {$windowDays}-day HOD window. Please review and forward.",
                            'warning',
                            $src['href']
                        );
                        $totalReminded += $cnt;
                    }
                }
            }

            // 2. Optional auto-escalation of expired pending_hod items to pending_principal.
            if ($shouldEscalate) {
                $expiredQuery = $modelClass::query()
                    ->where('status', 'pending_hod')
                    ->whereDate($dateCol, '<', $cutoff);

                $expiredCount = (clone $expiredQuery)->count();
                if ($expiredCount > 0) {
                    $expiredQuery->update(['status' => 'pending_principal']);
                    $totalEscalated += $expiredCount;

                    if ($src['table'] === 'timetable') {
                        TimetableCacheService::invalidate();
                    }

                    audit_log(
                        'hod_window_auto_escalate',
                        "Auto-escalated {$expiredCount} overdue {$src['label']} from pending_hod to pending_principal"
                    );

                    NotificationService::notifyMany(
                        $principalIds,
                        "Auto-Escalated: {$expiredCount} {$src['label']}",
                        "{$expiredCount} {$src['label']} exceeded the {$windowDays}-day HOD window and were escalated to Principal.",
                        'danger',
                        $src['href']
                    );
                }
            }
        }

        if ($totalEscalated > 0) {
            DashboardCacheService::invalidate();
        }

        $this->info("Reminders sent for {$totalReminded} item(s). Auto-escalated {$totalEscalated} item(s).");

        return self::SUCCESS;
    }
}
