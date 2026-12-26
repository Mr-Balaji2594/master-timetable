<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * @var list<array{0: string, 1: string, 2: list<string>}>
     */
    private array $indexes = [
        ['common_paper_allocations', 'idx_cpa_subject_class', ['subject_id', 'class_id']],
        ['common_paper_allocations', 'idx_cpa_class_id', ['class_id']],
        ['classes', 'idx_classes_dept_year', ['department_id', 'year']],
        ['classes', 'idx_classes_year', ['year']],
        ['departments', 'idx_departments_hod_id', ['hod_id']],
        ['employees', 'idx_emp_active_name', ['is_active', 'name']],
        ['employees', 'idx_emp_active_role_dept', ['is_active', 'role', 'department_id']],
        ['employee_subjects', 'idx_es_emp_sem', ['employee_id', 'semester']],
        ['employee_subjects', 'idx_es_sub_sem', ['subject_id', 'semester']],
        ['subjects', 'idx_subjects_dept_sem_year', ['department_id', 'sem_mode', 'year']],
        ['timetable', 'idx_tt_sem_class_day', ['semester', 'class_id', 'day_of_week']],
        ['timetable', 'idx_tt_status_day_period', ['status', 'day_of_week', 'period_no']],
        ['timetable_drafts', 'idx_td_dept_sem_status', ['department_id', 'semester', 'status']],
        ['substitution_duties', 'idx_sd_date_period_status', ['leave_date', 'period_no', 'status']],
        ['substitution_duties', 'idx_sd_sub_emp_date', ['substitute_employee_id', 'leave_date']],
        ['substitution_duties', 'idx_sd_status_date', ['status', 'leave_date']],
        ['leave_requests', 'idx_lr_dates_status', ['leave_date', 'due_date', 'status']],
        ['lesson_plans', 'idx_lp_class_sub_sem', ['class_id', 'subject_id', 'semester']],
        ['lesson_plans', 'idx_lp_sub_date', ['subject_id', 'plan_date']],
        ['lesson_plans', 'idx_lp_sem_class_date', ['semester', 'class_id', 'plan_date']],
        ['booking_requests', 'idx_br_uuid', ['uuid']],
        ['booking_requests', 'idx_br_emp_status_req', ['employee_id', 'status', 'requested_at']],
        ['booking_requests', 'idx_br_status_expires', ['status', 'expires_at']],
        ['booking_request_items', 'idx_bri_status_end', ['status', 'booking_end']],
        ['booking_request_items', 'idx_bri_unit_status_end', ['resource_unit_id', 'status', 'booking_end']],
        ['notices', 'idx_notices_target_exp', ['target_role', 'target_department_id', 'expires_at']],
        ['notice_reads', 'idx_notice_reads_notice_read_at', ['notice_id', 'read_at']],
        ['exam_schedules', 'idx_exam_sem_date', ['semester', 'exam_date']],
        ['exam_schedules', 'idx_exam_cls_date', ['class_id', 'exam_date']],
        ['exam_invigilations', 'idx_exam_invig_emp_status', ['employee_id', 'status']],
        ['feedback_campaigns', 'idx_fc_active_exp', ['is_active', 'expires_at']],
        ['feedback_campaigns', 'idx_fc_emp_active', ['employee_id', 'is_active']],
        ['helpdesk_tickets', 'idx_hd_emp_status_created', ['employee_id', 'status', 'created_at']],
        ['helpdesk_tickets', 'idx_hd_status_created', ['status', 'created_at']],
        ['issued_documents', 'idx_id_type_issued', ['doc_type', 'issued_at']],
        ['payroll_items', 'idx_pi_emp_status', ['employee_id', 'status']],
        ['payroll_runs', 'idx_pr_status_month', ['status', 'month']],
        ['user_notifications', 'idx_un_emp_read_created', ['employee_id', 'read_at', 'created_at']],
        ['user_sessions', 'idx_us_user_active_last', ['user_id', 'is_active', 'last_activity_at']],
        ['audit_logs', 'idx_al_user_created', ['user_id', 'created_at']],
        ['settings', 'idx_settings_group', ['group']],
    ];

    public function up(): void
    {
        foreach ($this->indexes as [$table, $name, $columns]) {
            if (! Schema::hasTable($table)) {
                continue;
            }
            foreach ($columns as $col) {
                if (! Schema::hasColumn($table, $col)) {
                    continue 2;
                }
            }
            if (! Schema::hasIndex($table, $name)) {
                Schema::table($table, fn (Blueprint $t) => $t->index($columns, $name));
            }
        }
    }

    public function down(): void
    {
        foreach ($this->indexes as [$table, $name]) {
            if (Schema::hasTable($table) && Schema::hasIndex($table, $name)) {
                Schema::table($table, fn (Blueprint $t) => $t->dropIndex($name));
            }
        }
    }
};
