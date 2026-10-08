<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // timetable — conflict checks / availability hot path / group edits
        if (Schema::hasTable('timetable')) {
            if (!Schema::hasIndex('timetable', 'timetable_day_period_idx')) {
                Schema::table('timetable', fn (Blueprint $t) => $t->index(['day_of_week', 'period_no'], 'timetable_day_period_idx'));
            }
            if (!Schema::hasIndex('timetable', 'timetable_combined_group_idx')) {
                Schema::table('timetable', fn (Blueprint $t) => $t->index(['combined_group_id'], 'timetable_combined_group_idx'));
            }
            if (!Schema::hasIndex('timetable', 'timetable_room_day_period_idx')) {
                Schema::table('timetable', fn (Blueprint $t) => $t->index(['room_no', 'day_of_week', 'period_no'], 'timetable_room_day_period_idx'));
            }
        }

        // lesson_plans — report/inbox filtering by status + plan_date
        if (Schema::hasTable('lesson_plans')) {
            if (!Schema::hasIndex('lesson_plans', 'lesson_plans_status_date_idx')) {
                Schema::table('lesson_plans', fn (Blueprint $t) => $t->index(['status', 'plan_date'], 'lesson_plans_status_date_idx'));
            }
            if (!Schema::hasIndex('lesson_plans', 'lesson_plans_employee_date_idx')) {
                Schema::table('lesson_plans', fn (Blueprint $t) => $t->index(['employee_id', 'plan_date'], 'lesson_plans_employee_date_idx'));
            }
        }

        // leave_requests — filters on status + leave_date
        if (Schema::hasTable('leave_requests')) {
            if (!Schema::hasIndex('leave_requests', 'leave_requests_employee_status_idx')) {
                Schema::table('leave_requests', fn (Blueprint $t) => $t->index(['employee_id', 'status'], 'leave_requests_employee_status_idx'));
            }
            if (!Schema::hasIndex('leave_requests', 'leave_requests_status_date_idx')) {
                Schema::table('leave_requests', fn (Blueprint $t) => $t->index(['status', 'leave_date'], 'leave_requests_status_date_idx'));
            }
        }

        // substitution_duties — inbox filter on compensated + leave_date sort
        if (Schema::hasTable('substitution_duties')) {
            if (!Schema::hasIndex('substitution_duties', 'substitution_compensated_date_idx')) {
                Schema::table('substitution_duties', fn (Blueprint $t) => $t->index(['compensated', 'leave_date'], 'substitution_compensated_date_idx'));
            }
        }

        // compensations — model points at singular 'compensation'; migration created 'compensations'.
        // Index whichever table is actually present.
        foreach (['compensation', 'compensations'] as $compTable) {
            if (Schema::hasTable($compTable)) {
                if (!Schema::hasIndex($compTable, 'compensation_status_date_idx')) {
                    Schema::table($compTable, fn (Blueprint $t) => $t->index(['status', 'leave_date'], 'compensation_status_date_idx'));
                }
            }
        }

        // login_attempts — admin view scans success=false over attempted_at
        if (Schema::hasTable('login_attempts')) {
            if (!Schema::hasIndex('login_attempts', 'login_attempts_success_at_idx')) {
                Schema::table('login_attempts', fn (Blueprint $t) => $t->index(['success', 'attempted_at'], 'login_attempts_success_at_idx'));
            }
        }

        // audit_logs — emp_id lookups
        if (Schema::hasTable('audit_logs')) {
            if (!Schema::hasIndex('audit_logs', 'audit_logs_emp_id_idx')) {
                Schema::table('audit_logs', fn (Blueprint $t) => $t->index(['emp_id'], 'audit_logs_emp_id_idx'));
            }
        }

        // employees — role/active and department/active filters
        if (Schema::hasTable('employees')) {
            if (!Schema::hasIndex('employees', 'employees_role_active_idx')) {
                Schema::table('employees', fn (Blueprint $t) => $t->index(['role', 'is_active'], 'employees_role_active_idx'));
            }
            if (!Schema::hasIndex('employees', 'employees_dept_active_idx')) {
                Schema::table('employees', fn (Blueprint $t) => $t->index(['department_id', 'is_active'], 'employees_dept_active_idx'));
            }
        }

        // subjects — common paper filtering
        if (Schema::hasTable('subjects')) {
            if (!Schema::hasIndex('subjects', 'subjects_is_common_idx')) {
                Schema::table('subjects', fn (Blueprint $t) => $t->index(['is_common'], 'subjects_is_common_idx'));
            }
        }

        // workload — department filter + year/subject sort
        if (Schema::hasTable('workload')) {
            if (!Schema::hasIndex('workload', 'workload_department_idx')) {
                Schema::table('workload', fn (Blueprint $t) => $t->index(['department_id'], 'workload_department_idx'));
            }
            if (!Schema::hasIndex('workload', 'workload_year_subject_idx')) {
                Schema::table('workload', fn (Blueprint $t) => $t->index(['year', 'subject_name'], 'workload_year_subject_idx'));
            }
        }

        // booking_requests — requested_at sort/range
        if (Schema::hasTable('booking_requests')) {
            if (!Schema::hasIndex('booking_requests', 'booking_requests_requested_at_idx')) {
                Schema::table('booking_requests', fn (Blueprint $t) => $t->index(['requested_at'], 'booking_requests_requested_at_idx'));
            }
        }

        // booking_request_items — resource overlap lookup hot path
        if (Schema::hasTable('booking_request_items')) {
            if (!Schema::hasIndex('booking_request_items', 'booking_items_unit_status_start_idx')) {
                Schema::table('booking_request_items', fn (Blueprint $t) => $t->index(['resource_unit_id', 'status', 'booking_start'], 'booking_items_unit_status_start_idx'));
            }
        }
    }

    public function down(): void
    {
        $drop = function (string $table, array $names) {
            if (!Schema::hasTable($table)) {
                return;
            }
            Schema::table($table, function (Blueprint $t) use ($names) {
                foreach ($names as $name) {
                    if (Schema::hasIndex($t->getTable(), $name)) {
                        $t->dropIndex($name);
                    }
                }
            });
        };

        $drop('timetable', ['timetable_day_period_idx', 'timetable_combined_group_idx', 'timetable_room_day_period_idx']);
        $drop('lesson_plans', ['lesson_plans_status_date_idx', 'lesson_plans_employee_date_idx']);
        $drop('leave_requests', ['leave_requests_employee_status_idx', 'leave_requests_status_date_idx']);
        $drop('substitution_duties', ['substitution_compensated_date_idx']);
        foreach (['compensation', 'compensations'] as $compTable) {
            $drop($compTable, ['compensation_status_date_idx']);
        }
        $drop('login_attempts', ['login_attempts_success_at_idx']);
        $drop('audit_logs', ['audit_logs_emp_id_idx']);
        $drop('employees', ['employees_role_active_idx', 'employees_dept_active_idx']);
        $drop('subjects', ['subjects_is_common_idx']);
        $drop('workload', ['workload_department_idx', 'workload_year_subject_idx']);
        $drop('booking_requests', ['booking_requests_requested_at_idx']);
        $drop('booking_request_items', ['booking_items_unit_status_start_idx']);
    }
};