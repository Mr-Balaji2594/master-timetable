<?php

namespace App\Services;

class RbacService
{
    /**
     * Default role-based access control matrix keyed by module.
     *
     * @return array<string, array{label: string, roles: list<string>, lock_admin?: bool}>
     */
    public static function moduleDefinitions(): array
    {
        return [
            'dashboard' => [
                'label' => 'Dashboard',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'departments' => [
                'label' => 'Departments',
                'roles' => ['admin', 'principal', 'vice_principal'],
            ],
            'employees' => [
                'label' => 'Staff / Employees',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod'],
            ],
            'classes' => [
                'label' => 'Classes',
                'roles' => ['admin', 'principal', 'vice_principal'],
            ],
            'subjects' => [
                'label' => 'Subjects',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod'],
            ],
            'staff_subjects' => [
                'label' => 'Staff Subjects',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'staff'],
            ],
            'bulk_upload' => [
                'label' => 'Bulk Upload',
                'roles' => ['admin'],
            ],
            'leave_balance' => [
                'label' => 'Leave Balance',
                'roles' => ['admin', 'office_admin'],
            ],
            'earned_leave' => [
                'label' => 'Earned Leave',
                'roles' => ['admin'],
            ],
            'timetable' => [
                'label' => 'Timetable',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'academic_calendar' => [
                'label' => 'Academic Calendar',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'attendance' => [
                'label' => 'Biometric Attendance',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'notices' => [
                'label' => 'Circulars & Notices',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'exams' => [
                'label' => 'Exams & Invigilation',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'delegations' => [
                'label' => 'Acting HOD Delegation',
                'roles' => ['admin', 'principal', 'vice_principal'],
            ],
            'appraisal' => [
                'label' => 'Faculty Appraisal',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'research_fdp' => [
                'label' => 'FDP & Research Repository',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'obe_mapping' => [
                'label' => 'OBE & CO-PO Mapping',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'staff'],
            ],
            'iqac_reports' => [
                'label' => 'IQAC / NAAC & AISHE Reports',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod'],
            ],
            'meetings' => [
                'label' => 'Meetings & Minutes (MoM)',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'student_feedback' => [
                'label' => 'Student Feedback & ATR',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'staff'],
            ],
            'command_center' => [
                'label' => 'Zero-Free-Class Command Center',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod'],
            ],
            'iqac_readiness' => [
                'label' => 'NAAC / IQAC Readiness Detector',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod'],
            ],
            'fairness_radar' => [
                'label' => 'Fairness & Burnout Radar',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod'],
            ],
            'live_pulse' => [
                'label' => 'Live Pulse Board',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'public_timetables' => [
                'label' => 'Public Timetable Boards',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'syllabus_drift' => [
                'label' => 'Syllabus Drift Predictor',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'syllabus_progress' => [
                'label' => 'Syllabus Progress Tracker',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'staff'],
            ],
            'monthly_report' => [
                'label' => 'Monthly HR Report',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'leave_calendar' => [
                'label' => 'Leave Calendar',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'ai_copilot' => [
                'label' => 'Pedagogical AI Copilot',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'timetable_simulator' => [
                'label' => 'What-If Timetable Simulator',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod'],
            ],
            'ask_campus' => [
                'label' => 'Ask Your Campus (Conversational ERP)',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'documents_studio' => [
                'label' => 'Digital Certificates & Orders',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'room_heatmap' => [
                'label' => 'Room & Lab Occupancy Heatmap',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'directory' => [
                'label' => 'Staff Directory',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'helpdesk' => [
                'label' => 'IT & Maintenance Helpdesk',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'resource_booking' => [
                'label' => 'Resource Booking',
                'roles' => ['hod', 'staff'],
            ],
            'booking_management' => [
                'label' => 'Booking Management',
                'roles' => ['admin', 'principal', 'office_admin'],
            ],
            'resources_manage' => [
                'label' => 'Resource Management',
                'roles' => ['admin'],
            ],
            'common_papers' => [
                'label' => 'Common Papers',
                'roles' => ['admin', 'principal', 'vice_principal'],
            ],
            'leave' => [
                'label' => 'Leave',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'substitution' => [
                'label' => 'Substitution',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'staff'],
            ],
            'compensations' => [
                'label' => 'Compensations',
                'roles' => ['admin', 'principal', 'vice_principal', 'office_admin', 'hod', 'staff'],
            ],
            'workload' => [
                'label' => 'Workload',
                'roles' => ['admin', 'principal', 'hod'],
            ],
            'lesson_plans' => [
                'label' => 'Lesson Plan',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'staff'],
            ],
            'lesson_reports' => [
                'label' => 'Lesson Report',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'staff'],
            ],
            'payroll' => [
                'label' => 'Payroll Management',
                'roles' => ['admin', 'office_admin', 'principal'],
            ],
            'my_payslips' => [
                'label' => 'My Payslips',
                'roles' => ['admin', 'principal', 'vice_principal', 'hod', 'office_admin', 'staff'],
            ],
            'semester_rollover' => [
                'label' => 'Semester Rollover Wizard',
                'roles' => ['admin'],
            ],
            'system_health' => [
                'label' => 'System Health & Backups',
                'roles' => ['admin'],
            ],
            'audit_log' => [
                'label' => 'Audit Log',
                'roles' => ['admin'],
            ],
            'login_attempts' => [
                'label' => 'Login Attempts',
                'roles' => ['admin'],
            ],
            'settings' => [
                'label' => 'Settings',
                'roles' => ['admin'],
                'lock_admin' => true,
            ],
        ];
    }

    /**
     * @return array<string, list<string>>
     */
    public static function defaults(): array
    {
        $out = [];
        foreach (self::moduleDefinitions() as $key => $def) {
            $out[$key] = $def['roles'];
        }

        return $out;
    }

    /**
     * Request-level memoized RBAC matrix to avoid decoding JSON on every check.
     *
     * @var array<string, list<string>>|null
     */
    private static ?array $cachedMatrix = null;

    private static ?string $cachedRaw = null;

    /**
     * @return array<string, list<string>>
     */
    public static function matrix(): array
    {
        $raw = app(SettingsService::class)->get('rbac_permissions');
        $rawKey = is_string($raw) ? $raw : (is_array($raw) ? json_encode($raw) : '');

        if (self::$cachedMatrix !== null && self::$cachedRaw === $rawKey) {
            return self::$cachedMatrix;
        }

        $defaults = self::defaults();
        $decoded = is_string($raw) ? json_decode($raw, true) : (is_array($raw) ? $raw : null);
        if (! is_array($decoded)) {
            self::$cachedRaw = $rawKey;

            return self::$cachedMatrix = $defaults;
        }

        $out = [];
        foreach (self::moduleDefinitions() as $key => $def) {
            $fallback = $def['roles'];
            if (
                in_array($key, ['iqac_readiness', 'fairness_radar'], true)
                && isset($decoded['intelligence_hub'])
                && is_array($decoded['intelligence_hub'])
            ) {
                $fallback = $decoded['intelligence_hub'];
            }
            $roles = $decoded[$key] ?? $fallback;
            if (! is_array($roles)) {
                $roles = $def['roles'];
            }
            $clean = array_values(array_unique(array_filter(array_map('strval', $roles))));
            if (! empty($def['lock_admin']) && ! in_array('admin', $clean, true)) {
                $clean[] = 'admin';
            }
            $out[$key] = $clean;
        }

        self::$cachedRaw = $rawKey;

        return self::$cachedMatrix = $out;
    }

    public static function flushCache(): void
    {
        self::$cachedMatrix = null;
        self::$cachedRaw = null;
    }

    public static function allows($user, string $module): bool
    {
        if (! $user) {
            return false;
        }

        $matrix = self::matrix();
        $allowed = $matrix[$module] ?? [];

        return in_array($user->role, $allowed, true);
    }
}
