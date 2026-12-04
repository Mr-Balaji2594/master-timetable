<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('login_attempts') && ! Schema::hasIndex('login_attempts', 'login_attempts_emp_success_at_idx')) {
            Schema::table('login_attempts', fn (Blueprint $t) => $t->index(['emp_id', 'success', 'attempted_at'], 'login_attempts_emp_success_at_idx'));
        }

        if (Schema::hasTable('lesson_plans')) {
            if (! Schema::hasIndex('lesson_plans', 'lesson_plans_semester_date_idx')) {
                Schema::table('lesson_plans', fn (Blueprint $t) => $t->index(['semester', 'plan_date'], 'lesson_plans_semester_date_idx'));
            }
            if (! Schema::hasIndex('lesson_plans', 'lesson_plans_semester_status_date_idx')) {
                Schema::table('lesson_plans', fn (Blueprint $t) => $t->index(['semester', 'status', 'plan_date'], 'lesson_plans_semester_status_date_idx'));
            }
        }

        if (Schema::hasTable('timetable')) {
            if (! Schema::hasIndex('timetable', 'timetable_semester_day_period_idx')) {
                Schema::table('timetable', fn (Blueprint $t) => $t->index(['semester', 'day_of_week', 'period_no'], 'timetable_semester_day_period_idx'));
            }
            if (! Schema::hasIndex('timetable', 'timetable_semester_emp_day_idx')) {
                Schema::table('timetable', fn (Blueprint $t) => $t->index(['semester', 'employee_id', 'day_of_week'], 'timetable_semester_emp_day_idx'));
            }
        }

        if (Schema::hasTable('subjects') && ! Schema::hasIndex('subjects', 'subjects_sem_mode_idx')) {
            Schema::table('subjects', fn (Blueprint $t) => $t->index(['sem_mode'], 'subjects_sem_mode_idx'));
        }

        if (Schema::hasTable('workload') && ! Schema::hasIndex('workload', 'workload_sem_mode_dept_idx')) {
            Schema::table('workload', fn (Blueprint $t) => $t->index(['sem_mode', 'department_id'], 'workload_sem_mode_dept_idx'));
        }
    }

    public function down(): void
    {
        $drop = function (string $table, array $names): void {
            if (! Schema::hasTable($table)) {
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

        $drop('login_attempts', ['login_attempts_emp_success_at_idx']);
        $drop('lesson_plans', ['lesson_plans_semester_date_idx', 'lesson_plans_semester_status_date_idx']);
        $drop('timetable', ['timetable_semester_day_period_idx', 'timetable_semester_emp_day_idx']);
        $drop('subjects', ['subjects_sem_mode_idx']);
        $drop('workload', ['workload_sem_mode_dept_idx']);
    }
};
