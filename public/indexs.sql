-- =============================================================================
-- Master Timetable — Performance Indexes (phpMyAdmin / MySQL & MariaDB Safe)
-- Generated: 2026-12-20
--
-- HOW TO USE (Shared Hosting / No Terminal):
--   1. Open cPanel -> phpMyAdmin -> select your timetable database.
--   2. Go to the "Import" tab, choose this file (indexs.sql), and click "Go".
--      (Or copy/paste into the "SQL" tab and click "Go".)
--   3. Safe to re-run: checks whether each table, column, and index exists
--      before creating it, so duplicate-key errors will not occur.
--
-- IMPORTANT SECURITY NOTE:
--   Delete public/indexs.sql from the server immediately after importing it
--   so your database index/schema layout is not publicly accessible.
-- =============================================================================

DROP PROCEDURE IF EXISTS `add_index_if_missing`;

DELIMITER $$

CREATE PROCEDURE `add_index_if_missing`(
    IN p_table VARCHAR(64),
    IN p_index VARCHAR(64),
    IN p_columns VARCHAR(255)
)
BEGIN
    DECLARE v_table_exists INT DEFAULT 0;
    DECLARE v_index_exists INT DEFAULT 0;

    SELECT COUNT(*) INTO v_table_exists
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table;

    IF v_table_exists > 0 THEN
        SELECT COUNT(*) INTO v_index_exists
        FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = p_table
          AND INDEX_NAME = p_index;

        IF v_index_exists = 0 THEN
            SET @ddl = CONCAT('CREATE INDEX `', p_index, '` ON `', p_table, '` (', p_columns, ')');
            PREPARE stmt FROM @ddl;
            EXECUTE stmt;
            DEALLOCATE PREPARE stmt;
        END IF;
    END IF;
END$$

DELIMITER ;

-- 1. Common paper allocations (had no secondary indexes)
CALL add_index_if_missing('common_paper_allocations', 'idx_cpa_subject_class', '`subject_id`, `class_id`');
CALL add_index_if_missing('common_paper_allocations', 'idx_cpa_class_id', '`class_id`');

-- 2. Classes & Departments
CALL add_index_if_missing('classes', 'idx_classes_dept_year', '`department_id`, `year`');
CALL add_index_if_missing('classes', 'idx_classes_year', '`year`');
CALL add_index_if_missing('departments', 'idx_departments_hod_id', '`hod_id`');

-- 3. Employees & Staff Subjects
CALL add_index_if_missing('employees', 'idx_emp_active_name', '`is_active`, `name`');
CALL add_index_if_missing('employees', 'idx_emp_active_role_dept', '`is_active`, `role`, `department_id`');
CALL add_index_if_missing('employee_subjects', 'idx_es_emp_sem', '`employee_id`, `semester`');
CALL add_index_if_missing('employee_subjects', 'idx_es_sub_sem', '`subject_id`, `semester`');

-- 4. Subjects
CALL add_index_if_missing('subjects', 'idx_subjects_dept_sem_year', '`department_id`, `sem_mode`, `year`');

-- 5. Timetable & Simulator
CALL add_index_if_missing('timetable', 'idx_tt_sem_class_day', '`semester`, `class_id`, `day_of_week`');
CALL add_index_if_missing('timetable', 'idx_tt_status_day_period', '`status`, `day_of_week`, `period_no`');
CALL add_index_if_missing('timetable_drafts', 'idx_td_dept_sem_status', '`department_id`, `semester`, `status`');

-- 6. Substitution & Leave Requests
CALL add_index_if_missing('substitution_duties', 'idx_sd_date_period_status', '`leave_date`, `period_no`, `status`');
CALL add_index_if_missing('substitution_duties', 'idx_sd_sub_emp_date', '`substitute_employee_id`, `leave_date`');
CALL add_index_if_missing('substitution_duties', 'idx_sd_status_date', '`status`, `leave_date`');
CALL add_index_if_missing('leave_requests', 'idx_lr_dates_status', '`leave_date`, `due_date`, `status`');

-- 7. Lesson Plans
CALL add_index_if_missing('lesson_plans', 'idx_lp_class_sub_sem', '`class_id`, `subject_id`, `semester`');
CALL add_index_if_missing('lesson_plans', 'idx_lp_sub_date', '`subject_id`, `plan_date`');
CALL add_index_if_missing('lesson_plans', 'idx_lp_sem_class_date', '`semester`, `class_id`, `plan_date`');

-- 8. Resource Booking & Auto-Expiry
CALL add_index_if_missing('booking_requests', 'idx_br_uuid', '`uuid`');
CALL add_index_if_missing('booking_requests', 'idx_br_emp_status_req', '`employee_id`, `status`, `requested_at`');
CALL add_index_if_missing('booking_requests', 'idx_br_status_expires', '`status`, `expires_at`');
CALL add_index_if_missing('booking_request_items', 'idx_bri_status_end', '`status`, `booking_end`');
CALL add_index_if_missing('booking_request_items', 'idx_bri_unit_status_end', '`resource_unit_id`, `status`, `booking_end`');

-- 9. Circulars, Notices & Read Receipts
CALL add_index_if_missing('notices', 'idx_notices_target_exp', '`target_role`, `target_department_id`, `expires_at`');
CALL add_index_if_missing('notice_reads', 'idx_notice_reads_notice_read_at', '`notice_id`, `read_at`');

-- 10. Exams & Invigilation
CALL add_index_if_missing('exam_schedules', 'idx_exam_sem_date', '`semester`, `exam_date`');
CALL add_index_if_missing('exam_schedules', 'idx_exam_cls_date', '`class_id`, `exam_date`');
CALL add_index_if_missing('exam_invigilations', 'idx_exam_invig_emp_status', '`employee_id`, `status`');

-- 11. Student Feedback, Helpdesk & Documents
CALL add_index_if_missing('feedback_campaigns', 'idx_fc_active_exp', '`is_active`, `expires_at`');
CALL add_index_if_missing('feedback_campaigns', 'idx_fc_emp_active', '`employee_id`, `is_active`');
CALL add_index_if_missing('helpdesk_tickets', 'idx_hd_emp_status_created', '`employee_id`, `status`, `created_at`');
CALL add_index_if_missing('helpdesk_tickets', 'idx_hd_status_created', '`status`, `created_at`');
CALL add_index_if_missing('issued_documents', 'idx_id_type_issued', '`doc_type`, `issued_at`');

-- 12. Payroll
CALL add_index_if_missing('payroll_items', 'idx_pi_emp_status', '`employee_id`, `status`');
CALL add_index_if_missing('payroll_runs', 'idx_pr_status_month', '`status`, `month`');

-- 13. Notifications, Sessions, Audit & Settings
CALL add_index_if_missing('user_notifications', 'idx_un_emp_read_created', '`employee_id`, `read_at`, `created_at`');
CALL add_index_if_missing('user_sessions', 'idx_us_user_active_last', '`user_id`, `is_active`, `last_activity_at`');
CALL add_index_if_missing('audit_logs', 'idx_al_user_created', '`user_id`, `created_at`');
CALL add_index_if_missing('settings', 'idx_settings_group', '`group`');

DROP PROCEDURE IF EXISTS `add_index_if_missing`;
