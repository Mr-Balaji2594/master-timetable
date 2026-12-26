<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private function addIndex(string $table, array $columns, string $name): void
    {
        if (! Schema::hasTable($table) || Schema::hasIndex($table, $name)) {
            return;
        }

        try {
            Schema::table($table, function (Blueprint $t) use ($columns, $name) {
                $t->index($columns, $name);
            });
        } catch (\Throwable) {
            // Skip if index already exists under another name or column is missing
        }
    }

    public function up(): void
    {
        $this->addIndex('leave_requests', ['employee_id', 'nature', 'status'], 'lr_emp_nature_status_idx');
        $this->addIndex('leave_requests', ['employee_id', 'leave_date', 'due_date'], 'lr_emp_dates_idx');
        $this->addIndex('substitution_duties', ['substitute_employee_id', 'status'], 'sd_sub_emp_status_idx');
        $this->addIndex('substitution_duties', ['original_employee_id', 'leave_date'], 'sd_orig_emp_date_idx');
        $this->addIndex('compensation', ['original_employee_id', 'leave_date'], 'comp_orig_emp_date_idx');
        $this->addIndex('compensation', ['substitute_employee_id', 'leave_date'], 'comp_sub_emp_date_idx');
        $this->addIndex('timetable', ['semester', 'status'], 'tt_semester_status_idx');
        $this->addIndex('lesson_plans', ['semester', 'employee_id', 'plan_date'], 'lp_sem_emp_date_idx');
        $this->addIndex('lesson_plan_classes', ['class_id'], 'lpc_class_id_idx');
        $this->addIndex('booking_requests', ['status', 'requested_at'], 'br_status_req_at_idx');
        $this->addIndex('audit_logs', ['action', 'created_at'], 'al_action_created_idx');
        $this->addIndex('employees', ['email'], 'emp_email_idx');
    }

    public function down(): void
    {
        $drops = [
            'leave_requests' => ['lr_emp_nature_status_idx', 'lr_emp_dates_idx'],
            'substitution_duties' => ['sd_sub_emp_status_idx', 'sd_orig_emp_date_idx'],
            'compensation' => ['comp_orig_emp_date_idx', 'comp_sub_emp_date_idx'],
            'timetable' => ['tt_semester_status_idx'],
            'lesson_plans' => ['lp_sem_emp_date_idx'],
            'lesson_plan_classes' => ['lpc_class_id_idx'],
            'booking_requests' => ['br_status_req_at_idx'],
            'audit_logs' => ['al_action_created_idx'],
            'employees' => ['emp_email_idx'],
        ];

        foreach ($drops as $table => $names) {
            if (! Schema::hasTable($table)) {
                continue;
            }
            foreach ($names as $name) {
                if (Schema::hasIndex($table, $name)) {
                    Schema::table($table, fn (Blueprint $t) => $t->dropIndex($name));
                }
            }
        }
    }
};
