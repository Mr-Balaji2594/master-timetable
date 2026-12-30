<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Application settings
    |--------------------------------------------------------------------------
    |
    | The admin Settings page is generated from this file. Each field becomes
    | a validated form control and is stored in the `settings` table. Fields
    | marked as secret are encrypted at rest and never sent back to the
    | browser in plain text.
    |
    */

    'groups' => [

        'general' => [
            'label' => 'Institution',
            'icon' => 'building',
            'description' => 'Institution identity, academic year and timezone.',
            'fields' => [
                'institution_name' => [
                    'label' => 'Institution name',
                    'type' => 'text',
                    'default' => 'Master Timetable',
                    'rules' => ['required', 'string', 'max:150'],
                    'help' => 'Used in the browser title, PDF headers and alert messages.',
                ],
                'institution_short_name' => [
                    'label' => 'Short name',
                    'type' => 'text',
                    'default' => 'MT',
                    'rules' => ['required', 'string', 'max:30'],
                    'help' => 'Compact label for badges and document footers.',
                ],
                'institution_address' => [
                    'label' => 'Address',
                    'type' => 'textarea',
                    'default' => '',
                    'rules' => ['nullable', 'string', 'max:400'],
                    'help' => 'Optional address printed on exported documents.',
                ],
                'academic_year' => [
                    'label' => 'Current academic year',
                    'type' => 'text',
                    'default' => '2026-27',
                    'rules' => ['required', 'string', 'max:20'],
                    'help' => 'Shown on reports and used as the default year label.',
                ],
                'academic_semester' => [
                    'label' => 'Current academic semester',
                    'type' => 'select',
                    'default' => 'Odd',
                    'rules' => ['required', 'in:Odd,Even'],
                    'options' => [
                        'Odd' => 'Odd',
                        'Even' => 'Even',
                    ],
                    'help' => 'Active semester used as the default across lesson plans and reports.',
                ],
                'auto_promote_batches' => [
                    'label' => 'Automatic batch year promotion',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Automatically promote active class batches (I -> II -> III) and mark completed batches as Passed Out when a new academic year begins.',
                ],
                'table_tools_enabled' => [
                    'label' => 'Show table tools (Export, Copy, Columns, Reset)',
                    'type' => 'boolean',
                    'default' => false,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, displays Export, Copy, Columns, and Reset buttons on all data tables.',
                ],
                'maintenance_mode_enabled' => [
                    'label' => 'Maintenance mode (block logins)',
                    'type' => 'boolean',
                    'default' => false,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, no one except Admin can log in or stay logged in, and the custom alert message below is shown on the Login page.',
                ],
                'maintenance_mode_message' => [
                    'label' => 'Maintenance alert message',
                    'type' => 'textarea',
                    'default' => 'System is currently under maintenance. Please try again later.',
                    'rules' => ['nullable', 'string', 'max:500'],
                    'help' => 'Custom message displayed on the login page when Maintenance mode is enabled.',
                ],
                'academic_year_start_month' => [
                    'label' => 'Academic year start month',
                    'type' => 'select',
                    'default' => '6',
                    'rules' => ['required', 'integer', 'between:1,12'],
                    'options' => [
                        '1' => 'January',
                        '2' => 'February',
                        '3' => 'March',
                        '4' => 'April',
                        '5' => 'May',
                        '6' => 'June',
                        '7' => 'July',
                        '8' => 'August',
                        '9' => 'September',
                        '10' => 'October',
                        '11' => 'November',
                        '12' => 'December',
                    ],
                    'help' => 'Month when a new academic year begins for batch promotion (e.g. June: 2024-2027 becomes Passed Out in June 2027).',
                ],
                'timezone' => [
                    'label' => 'Application timezone',
                    'type' => 'select',
                    'default' => env('APP_TIMEZONE', 'Asia/Kolkata'),
                    'rules' => ['required', 'timezone'],
                    'options' => [
                        'UTC' => 'UTC',
                        'Asia/Kolkata' => 'India (Asia/Kolkata)',
                        'Asia/Dubai' => 'Dubai (Asia/Dubai)',
                        'Asia/Singapore' => 'Singapore (Asia/Singapore)',
                        'Europe/London' => 'London (Europe/London)',
                        'America/New_York' => 'New York (America/New_York)',
                    ],
                    'help' => 'Controls "today", timestamps and date boundaries across the app.',
                ],
            ],
        ],

        'timetable' => [
            'label' => 'College Time Management',
            'icon' => 'calendar-week',
            'description' => 'Period structure and individual period timings used by the timetable, availability checks and bookings.',
            'fields' => [
                'periods_per_day' => [
                    'label' => 'Periods per day',
                    'type' => 'number',
                    'default' => 6,
                    'rules' => ['required', 'integer', 'min:1', 'max:12'],
                    'help' => 'Number of teaching periods rendered in the timetable grid.',
                ],
                'period_start_time' => [
                    'label' => 'College start time (first period)',
                    'type' => 'time',
                    'default' => '09:00',
                    'rules' => ['required', 'date_format:H:i'],
                    'help' => 'Start of the college day (e.g. 09:00).',
                ],
                'college_end_time' => [
                    'label' => 'College end time',
                    'type' => 'time',
                    'default' => '14:00',
                    'rules' => ['required', 'date_format:H:i'],
                    'help' => 'End of the college day (e.g. 14:00 for 2:00 PM).',
                ],
                'period_duration_minutes' => [
                    'label' => 'Default period length (minutes)',
                    'type' => 'number',
                    'default' => 60,
                    'rules' => ['required', 'integer', 'min:15', 'max:180'],
                    'help' => 'Default length used when auto-filling period timings.',
                ],
                'period_timings' => [
                    'label' => 'Period timings (I Period, II Period, III Period...)',
                    'type' => 'period_timings',
                    'default' => '09:00-10:00, 10:00-11:00, 11:00-12:00, 12:00-13:00, 13:00-14:00, 14:00-15:00',
                    'rules' => ['nullable', 'string', 'max:500', 'regex:/^(\s*\d{2}:\d{2}\s*-\s*\d{2}:\d{2}\s*(,\s*\d{2}:\d{2}\s*-\s*\d{2}:\d{2}\s*)*)?$/'],
                    'help' => 'Set custom start and end times for each period (e.g. I Period 09:00 to 09:50, II Period 09:50 to 10:40, III Period 10:40 to 11:25).',
                ],
            ],
        ],

        'leave' => [
            'label' => 'Leave, Entry & Approval Windows',
            'icon' => 'calendar-check',
            'description' => 'Defaults for new staff accounts, staff entry date windows, and the HOD forward/approval window.',
            'fields' => [
                'hod_forward_window_enabled' => [
                    'label' => 'Enforce HOD forward/approval window',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, HODs can only forward or approve Leave, Lesson Plan, and Timetable requests within the configured number of days.',
                ],
                'hod_forward_window_days' => [
                    'label' => 'HOD forward/approval window (days)',
                    'type' => 'number',
                    'default' => 3,
                    'rules' => ['required', 'integer', 'min:1', 'max:30'],
                    'help' => 'Number of days within which an HOD can forward/approve requests to the Principal (e.g. 3 = today and the previous 2 days).',
                ],
                'lesson_plan_entry_window_enabled' => [
                    'label' => 'Restrict lesson-plan entry dates',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, non-admin staff can only enter lesson plans within the configured entry window.',
                ],
                'lesson_plan_entry_window_days' => [
                    'label' => 'Lesson-plan entry window (days)',
                    'type' => 'number',
                    'default' => 3,
                    'rules' => ['required', 'integer', 'min:1', 'max:30'],
                    'help' => 'Staff may enter a lesson plan up to this many days after its plan date.',
                ],
                'leave_entry_window_enabled' => [
                    'label' => 'Restrict leave entry dates',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, non-admin staff can only apply for leave within the configured entry window.',
                ],
                'leave_entry_window_days' => [
                    'label' => 'Leave entry window (days)',
                    'type' => 'number',
                    'default' => 3,
                    'rules' => ['required', 'integer', 'min:1', 'max:30'],
                    'help' => 'Staff may apply for leave up to this many days after its leave date.',
                ],
                'timetable_entry_window_enabled' => [
                    'label' => 'Restrict timetable edit/delete window',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, non-admin staff can only edit or delete timetable slots within the configured window.',
                ],
                'timetable_entry_window_days' => [
                    'label' => 'Timetable edit/delete window (days)',
                    'type' => 'number',
                    'default' => 3,
                    'rules' => ['required', 'integer', 'min:1', 'max:30'],
                    'help' => 'Non-admin users may edit or delete a timetable slot up to this many days after it was created.',
                ],
                'resource_booking_allow_today' => [
                    'label' => 'Allow current day (today) resource booking',
                    'type' => 'boolean',
                    'default' => false,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, staff and HODs can apply for resource bookings on today\'s date. When disabled, bookings are allowed for future dates (tomorrow or later) only.',
                ],
                'monthly_permission_limit' => [
                    'label' => 'Monthly permission limit',
                    'type' => 'number',
                    'default' => 2,
                    'rules' => ['required', 'integer', 'min:0', 'max:31'],
                    'help' => 'Maximum number of permissions (early or late) allowed per staff member in a month.',
                ],
                'permission_auto_half_day_enabled' => [
                    'label' => 'Auto-toggle half-day leave on permission limit',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, if a staff member already has the allowed monthly permissions in the same month, applying for another permission automatically toggles a half-day leave.',
                ],
                'default_casual_leave_limit' => [
                    'label' => 'Default casual leave',
                    'type' => 'number',
                    'default' => 12,
                    'rules' => ['required', 'integer', 'min:0', 'max:365'],
                ],
                'default_medical_leave_limit' => [
                    'label' => 'Default medical leave',
                    'type' => 'number',
                    'default' => 10,
                    'rules' => ['required', 'integer', 'min:0', 'max:365'],
                ],
                'default_onduty_leave_limit' => [
                    'label' => 'Default on-duty leave',
                    'type' => 'number',
                    'default' => 5,
                    'rules' => ['required', 'integer', 'min:0', 'max:365'],
                ],
                'default_early_permission_limit' => [
                    'label' => 'Default early permissions',
                    'type' => 'number',
                    'default' => 2,
                    'rules' => ['required', 'integer', 'min:0', 'max:365'],
                ],
                'default_late_permission_limit' => [
                    'label' => 'Default late permissions',
                    'type' => 'number',
                    'default' => 2,
                    'rules' => ['required', 'integer', 'min:0', 'max:365'],
                ],
                'default_deputation_limit' => [
                    'label' => 'Default deputation leave',
                    'type' => 'number',
                    'default' => 5,
                    'rules' => ['required', 'integer', 'min:0', 'max:365'],
                ],
                'default_earned_leave_limit' => [
                    'label' => 'Default earned leave',
                    'type' => 'number',
                    'default' => 0,
                    'rules' => ['required', 'integer', 'min:0', 'max:365'],
                ],
            ],
        ],

        'form_fields' => [
            'label' => 'Form Fields',
            'icon' => 'ui-checks-grid',
            'description' => 'Show or hide optional fields inside each module form. Turning a field off hides it and ignores new submissions without deleting existing saved data.',
            'fields' => [
                // Lesson Plan
                'field_lp_unit_enabled' => [
                    'label' => 'Lesson Plan — Unit',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows Unit selector in Add/Edit Lesson Plan and Multiple Entries.',
                ],
                'field_lp_co_code_enabled' => [
                    'label' => 'Lesson Plan — CO (optional)',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows Course Outcome (CO1–CO6) dropdown in Add/Edit Lesson Plan.',
                ],
                'field_lp_bloom_level_enabled' => [
                    'label' => 'Lesson Plan — Bloom Level',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows Bloom Taxonomy Level (L1–L6) dropdown in Add/Edit Lesson Plan.',
                ],
                'field_lp_description_enabled' => [
                    'label' => 'Lesson Plan — Description / Notes',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows Description / Notes in Add/Edit Lesson Plan and Multiple Entries.',
                ],
                'field_lp_resource_url_enabled' => [
                    'label' => 'Lesson Plan — Reference / Slides URL (optional)',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows Reference / Slides URL input in Add/Edit Lesson Plan.',
                ],
                'field_lp_attachment_enabled' => [
                    'label' => 'Lesson Plan — Handout / PPT Attachment (optional)',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows Handout / PPT file upload in Add/Edit Lesson Plan.',
                ],

                // Leave Requests
                'field_leave_attachment_enabled' => [
                    'label' => 'Leave — Supporting Document Attachment',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows optional Medical/OD/Deputation file upload in Leave Request modal.',
                ],

                // Circulars & Notices
                'field_notice_attachment_enabled' => [
                    'label' => 'Notices — Attachment Upload',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows optional PDF/Image/DOC/PPT file upload in Publish Notice modal.',
                ],

                // FDP & Research
                'field_fdp_financial_support_enabled' => [
                    'label' => 'FDP — Financial Support & Funding Source',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows Financial Support (₹) and Funding Source inputs in FDP form.',
                ],
                'field_fdp_certificate_enabled' => [
                    'label' => 'FDP — Certificate Upload',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows Certificate file upload in Add/Edit FDP form.',
                ],
                'field_research_doi_volume_enabled' => [
                    'label' => 'Research — ISSN / ISBN / DOI & Vol / Issue / Pages',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows ISSN/ISBN/DOI/Patent No. and Vol/Issue/Pages inputs in Research form.',
                ],
                'field_research_grant_amount_enabled' => [
                    'label' => 'Research — Grant / Amount (₹)',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows Grant / Amount (₹) input in Research form.',
                ],
                'field_research_url_enabled' => [
                    'label' => 'Research — External Link URL',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows External Link (https://...) input in Research form.',
                ],
                'field_research_document_enabled' => [
                    'label' => 'Research — Supporting Proof / Certificate Upload',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows Proof / Reprint / Patent Certificate upload in Research form.',
                ],

                // Timetable
                'field_timetable_room_no_enabled' => [
                    'label' => 'Timetable — Room Number',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows optional Room No input in Timetable bulk entry and slot suggestion modal.',
                ],
            ],
        ],

        'security' => [
            'label' => 'Security',
            'icon' => 'shield-lock',
            'description' => 'Login lockout and session inactivity controls.',
            'fields' => [
                'max_failed_login_attempts' => [
                    'label' => 'Failed attempts per IP before lockout',
                    'type' => 'number',
                    'default' => 5,
                    'rules' => ['required', 'integer', 'min:1', 'max:100'],
                ],
                'max_global_failed_login_attempts' => [
                    'label' => 'Failed attempts across all IPs before lockout',
                    'type' => 'number',
                    'default' => 50,
                    'rules' => ['required', 'integer', 'min:1', 'max:1000'],
                    'help' => 'Guards against distributed brute-force attempts.',
                ],
                'login_lockout_minutes' => [
                    'label' => 'Lockout window (minutes)',
                    'type' => 'number',
                    'default' => 15,
                    'rules' => ['required', 'integer', 'min:1', 'max:1440'],
                ],
                'idle_timeout_minutes' => [
                    'label' => 'Sign out idle users after (minutes)',
                    'type' => 'number',
                    'default' => 15,
                    'rules' => ['required', 'integer', 'min:1', 'max:480'],
                ],
                'idle_warning_minutes' => [
                    'label' => 'Show inactivity warning (minutes before)',
                    'type' => 'number',
                    'default' => 1,
                    'rules' => ['required', 'integer', 'min:1', 'max:60'],
                ],
                'totp_enabled' => [
                    'label' => 'Enable TOTP (Two-Factor Authentication) for all users',
                    'type' => 'boolean',
                    'default' => false,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, all users must set up and verify a 6-digit authenticator app code on login.',
                ],
            ],
        ],

        'notifications' => [
            'label' => 'Notifications',
            'icon' => 'bell',
            'description' => 'Telegram alerts for application errors and issues.',
            'fields' => [
                'telegram_enabled' => [
                    'label' => 'Send Telegram alerts',
                    'type' => 'boolean',
                    'default' => (bool) env('TELEGRAM_ENABLED', false),
                    'rules' => ['boolean'],
                ],
                'telegram_bot_token' => [
                    'label' => 'Bot token',
                    'type' => 'password',
                    'secret' => true,
                    'default' => (string) env('TELEGRAM_BOT_TOKEN', ''),
                    'rules' => ['nullable', 'string', 'max:255'],
                    'help' => 'Encrypted at rest. Leave blank to keep the current token.',
                ],
                'telegram_chat_id' => [
                    'label' => 'Chat ID',
                    'type' => 'text',
                    'default' => (string) env('TELEGRAM_CHAT_ID', ''),
                    'rules' => ['nullable', 'string', 'max:100'],
                    'help' => 'Can also be a channel username such as @my_channel.',
                ],
            ],
        ],

        'email' => [
            'label' => 'Email / SMTP',
            'icon' => 'envelope-at',
            'description' => 'SMTP configuration used for password reset emails.',
            'fields' => [
                'mail_mailer' => [
                    'label' => 'Mail driver',
                    'type' => 'select',
                    'default' => env('MAIL_MAILER', 'smtp'),
                    'rules' => ['nullable', 'in:smtp,log,sendmail,array'],
                    'options' => [
                        'smtp' => 'SMTP',
                        'sendmail' => 'Sendmail',
                        'log' => 'Log (Testing only)',
                    ],
                ],
                'mail_host' => [
                    'label' => 'SMTP host',
                    'type' => 'text',
                    'default' => (string) env('MAIL_HOST', ''),
                    'rules' => ['nullable', 'string', 'max:255'],
                    'help' => 'e.g. smtp.gmail.com or mail.yourdomain.com',
                ],
                'mail_port' => [
                    'label' => 'SMTP port',
                    'type' => 'number',
                    'default' => (int) env('MAIL_PORT', 587),
                    'rules' => ['nullable', 'integer', 'min:1', 'max:65535'],
                    'help' => 'Usually 587 (TLS) or 465 (SSL).',
                ],
                'mail_scheme' => [
                    'label' => 'Encryption',
                    'type' => 'select',
                    'default' => in_array(env('MAIL_SCHEME'), ['tls', 'ssl', 'none'], true) ? env('MAIL_SCHEME') : 'tls',
                    'rules' => ['nullable', 'in:tls,ssl,none'],
                    'options' => [
                        'tls' => 'TLS (STARTTLS)',
                        'ssl' => 'SSL / SMTPS',
                        'none' => 'None',
                    ],
                ],
                'mail_username' => [
                    'label' => 'SMTP username',
                    'type' => 'text',
                    'default' => (string) env('MAIL_USERNAME', ''),
                    'rules' => ['nullable', 'string', 'max:255'],
                ],
                'mail_password' => [
                    'label' => 'SMTP password',
                    'type' => 'password',
                    'secret' => true,
                    'default' => (string) env('MAIL_PASSWORD', ''),
                    'rules' => ['nullable', 'string', 'max:255'],
                    'help' => 'Encrypted at rest. Leave blank to keep the current password.',
                ],
                'mail_from_address' => [
                    'label' => 'From email address',
                    'type' => 'text',
                    'default' => (string) env('MAIL_FROM_ADDRESS', ''),
                    'rules' => ['nullable', 'email', 'max:150'],
                ],
                'mail_from_name' => [
                    'label' => 'From name',
                    'type' => 'text',
                    'default' => (string) env('MAIL_FROM_NAME', 'Master Timetable'),
                    'rules' => ['nullable', 'string', 'max:150'],
                ],
            ],
        ],

        'roles' => [
            'label' => 'Roles & Designations',
            'icon' => 'person-badge',
            'description' => 'Manage available employee roles, designations, and whether each option appears in Employee dropdowns.',
            'fields' => [
                'employee_roles' => [
                    'label' => 'Employee roles',
                    'type' => 'employee_roles',
                    'default' => json_encode([
                        ['key' => 'staff', 'label' => 'Staff', 'level' => 1, 'enabled' => true],
                        ['key' => 'office_admin', 'label' => 'Office Admin', 'level' => 2, 'enabled' => true],
                        ['key' => 'hod', 'label' => 'HOD', 'level' => 2, 'enabled' => true],
                        ['key' => 'vice_principal', 'label' => 'Vice Principal', 'level' => 3, 'enabled' => true],
                        ['key' => 'principal', 'label' => 'Principal', 'level' => 4, 'enabled' => true],
                        ['key' => 'admin', 'label' => 'Admin', 'level' => 5, 'enabled' => true],
                    ]),
                    'rules' => ['required', 'json'],
                ],
                'employee_designations' => [
                    'label' => 'Employee designations',
                    'type' => 'employee_designations',
                    'default' => json_encode([
                        ['name' => 'Assistant Professor', 'enabled' => true],
                        ['name' => 'Associate Professor', 'enabled' => true],
                        ['name' => 'Professor', 'enabled' => true],
                        ['name' => 'Head of Department', 'enabled' => true],
                        ['name' => 'Lab Assistant', 'enabled' => true],
                        ['name' => 'Office Admin', 'enabled' => true],
                    ]),
                    'rules' => ['required', 'json'],
                ],
            ],
        ],

        'rbac' => [
            'label' => 'Access Control (RBAC)',
            'icon' => 'shield-lock',
            'description' => 'Configure role-based module access across the application. Changes apply to navigation menus and route access.',
            'fields' => [
                'rbac_permissions' => [
                    'label' => 'Role-based access matrix',
                    'type' => 'rbac_permissions',
                    'default' => json_encode(\App\Services\RbacService::defaults()),
                    'rules' => ['required', 'json'],
                ],
            ],
        ],

        'abac' => [
            'label' => 'Attribute Access (ABAC)',
            'icon' => 'shield-check',
            'description' => 'Fine-grained Attribute-Based Access Control rules evaluated on top of RBAC using department, mode, designation, 2FA, and time window.',
            'fields' => [
                'abac_enabled' => [
                    'label' => 'Enable ABAC policy evaluation',
                    'type' => 'boolean',
                    'default' => false,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, active ABAC policies below can allow or deny module access based on user and time attributes (explicit Deny overrides Allow).',
                ],
                'abac_policies' => [
                    'label' => 'ABAC policies',
                    'type' => 'abac_policies',
                    'default' => '[]',
                    'rules' => ['required', 'json'],
                ],
            ],
        ],

        'payroll' => [
            'label' => 'Payroll & Payslips',
            'icon' => 'wallet2',
            'description' => 'Master switches and default calculation settings for Payroll Management and My Payslips. Use Access Control (RBAC) for per-role permissions.',
            'fields' => [
                'payroll_enabled' => [
                    'label' => 'Enable Payroll Management module',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Master switch for Payroll Management. When disabled, hides the Payroll menu and blocks access to salary structures, payroll runs, and exports.',
                ],
                'my_payslips_enabled' => [
                    'label' => 'Enable My Payslips module',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Master switch for My Payslips. When disabled, hides My Payslips from the menu and blocks staff from viewing or printing payslips.',
                ],
                'payroll_default_working_days' => [
                    'label' => 'Default monthly working days',
                    'type' => 'number',
                    'default' => 26,
                    'rules' => ['required', 'integer', 'min:1', 'max:31'],
                    'help' => 'Fallback working days used when generating payroll for a month with no Academic Calendar entries.',
                ],
                'payroll_default_pf_percent' => [
                    'label' => 'Default PF percentage (%)',
                    'type' => 'number',
                    'default' => 12,
                    'rules' => ['required', 'integer', 'min:0', 'max:100'],
                    'help' => 'Default Provident Fund (%) applied when an employee has no custom salary structure.',
                ],
                'payroll_default_esi_percent' => [
                    'label' => 'Default ESI percentage (%)',
                    'type' => 'number',
                    'default' => 0,
                    'rules' => ['required', 'integer', 'min:0', 'max:100'],
                    'help' => 'Default ESI (%) applied when an employee has no custom salary structure.',
                ],
                'payroll_default_sub_bonus' => [
                    'label' => 'Default substitution bonus (₹ per duty)',
                    'type' => 'number',
                    'default' => 0,
                    'rules' => ['required', 'integer', 'min:0', 'max:50000'],
                    'help' => 'Prefilled bonus per completed substitution duty in the Generate Payroll modal.',
                ],
                'payroll_auto_notify_paid' => [
                    'label' => 'Notify staff when payroll is marked Paid',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'When enabled, sends an in-app notification to each employee when a finalized payroll run is marked as Paid.',
                ],
            ],
        ],

        'modules' => [
            'label' => 'Modules & Digest',
            'icon' => 'toggles',
            'description' => 'Master switchboard to enable or hide campus modules globally, plus optional API integrations and daily digest settings. Payroll & My Payslips toggles live under the Payroll & Payslips tab.',
            'fields' => [
                // Overview & Alerts
                'module_command_center_enabled' => [
                    'label' => 'Zero-Free-Class Command Center & Handover Packs',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Live disruption board showing uncovered periods, fairness-ranked substitutes, Auto-Cover, and Proxy Handover Packs.',
                ],
                'module_ask_campus_enabled' => [
                    'label' => 'Ask Your Campus (Conversational ERP)',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_notices_enabled' => [
                    'label' => 'Circulars & Notices Board',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_live_pulse_enabled' => [
                    'label' => 'Live Pulse Hall Display Board',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Real-time corridor TV / browser display of ongoing classes at /public/live-pulse.',
                ],
                'module_public_timetable_enabled' => [
                    'label' => 'Public Read-Only Timetable & QR Boards',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Exposes read-only class timetable boards (no personal data) at /public/timetables for notice-board QR codes.',
                ],

                // Timetable & Teaching
                'module_timetable_enabled' => [
                    'label' => 'Timetable Management',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Class/staff timetables, slot swaps, suggestions, and approvals.',
                ],
                'module_academic_calendar_enabled' => [
                    'label' => 'Academic Calendar',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Working days, day orders, and holiday management.',
                ],
                'module_substitution_enabled' => [
                    'label' => 'Substitution & Compensations',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Daily substitution duties, free staff lookup, and class compensations.',
                ],
                'module_exams_enabled' => [
                    'label' => 'Exams & Invigilation',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_lesson_plans_enabled' => [
                    'label' => 'Lesson Plans',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Daily lesson plan entry, bulk entry, and HOD/Principal approvals.',
                ],
                'module_lesson_reports_enabled' => [
                    'label' => 'Lesson Reports',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Completed lesson plan reporting, filtering, and exports.',
                ],
                'module_syllabus_progress_enabled' => [
                    'label' => 'Syllabus Progress Tracker',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_simulator_enabled' => [
                    'label' => 'What-If Timetable Simulator',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Sandbox timetable cloning, what-if absence simulations, clash checks, and atomic publishing.',
                ],

                // Academic Setup
                'module_departments_enabled' => [
                    'label' => 'Departments Directory',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Department master data management.',
                ],
                'module_employees_enabled' => [
                    'label' => 'Staff Management',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Employee directory, onboarding, roles, and active/inactive controls.',
                ],
                'module_classes_enabled' => [
                    'label' => 'Classes & Batches',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'UG/PG class sections, batch years, and promotion.',
                ],
                'module_subjects_enabled' => [
                    'label' => 'Subjects Catalog',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Course codes, credits, semester mode, and lecture hours.',
                ],
                'module_staff_subjects_enabled' => [
                    'label' => 'Staff Subjects / My Subjects',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Subject-to-faculty assignments and staff My Subjects view.',
                ],
                'module_common_papers_enabled' => [
                    'label' => 'Common Papers Allocation',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Cross-department shared/language/elective paper allocations.',
                ],
                'module_workload_enabled' => [
                    'label' => 'Faculty Workload',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Weekly teaching hour norms and workload balancing.',
                ],

                // Leave & Attendance
                'module_attendance_enabled' => [
                    'label' => 'Biometric Attendance Dashboard',
                    'type' => 'boolean',
                    'default' => false,
                    'rules' => ['boolean'],
                    'help' => 'Disabled by default for future use. Enable here when biometric device sync is ready.',
                ],
                'module_leave_enabled' => [
                    'label' => 'Leave Requests & Approvals',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Staff leave/permission applications and HOD/Principal approval workflow.',
                ],
                'module_leave_calendar_enabled' => [
                    'label' => 'Leave Calendar',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_leave_balance_enabled' => [
                    'label' => 'Leave Balance Manager',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Admin/Office Admin leave quota adjustments and resets.',
                ],
                'module_earned_leave_enabled' => [
                    'label' => 'Earned Leave (EL) Manager',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Earned leave import and recalculation tool.',
                ],
                'module_monthly_report_enabled' => [
                    'label' => 'Monthly HR Report',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],

                // Appraisal & Feedback
                'module_appraisal_enabled' => [
                    'label' => 'Faculty Appraisal Report',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_research_fdp_enabled' => [
                    'label' => 'FDP & Research Repository (NAAC Criteria 3 & 6)',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Tracks faculty FDPs, workshops, seminars, research publications, patents, and grants with certificates and verification.',
                ],
                'module_feedback_enabled' => [
                    'label' => 'Anonymous Student Feedback & ATR',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Generates anonymous QR/token feedback links per class, subject, and faculty with HOD/Principal Action Taken Reports (ATR).',
                ],

                // IQAC & Analytics
                'module_obe_enabled' => [
                    'label' => 'OBE & CO-PO Mapping (NEP 2020 / NAAC)',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Enables Course Outcomes (CO), Program Outcomes (PO/PSO), CO-PO correlation matrix, and Bloom level tagging on lesson plans.',
                ],
                'module_iqac_reports_enabled' => [
                    'label' => 'IQAC / NAAC & AISHE Report Pack',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'One-click accreditation compliance reports across workload, faculty roster, FDPs, research, leaves, and substitutions.',
                ],
                'module_meetings_enabled' => [
                    'label' => 'Meetings & Minutes (MoM) Register (NAAC 6.1 / 6.5)',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Tracks Department, IQAC, BoS, Academic Council, and Committee meetings with agendas, resolutions, attendees, attachments, and action items.',
                ],
                'module_intelligence_enabled' => [
                    'label' => 'Intelligence Hub (Readiness, Syllabus Drift, Burnout Radar)',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Enables NAAC Readiness Detector, Syllabus Drift Predictor, and Fairness & Burnout Radar.',
                ],

                // Campus & Resources
                'module_room_heatmap_enabled' => [
                    'label' => 'Classroom & Lab Occupancy Heatmap',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_resource_booking_enabled' => [
                    'label' => 'Campus Resource Booking & Management',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Controls Resource Booking, Booking Management, and Resource Management.',
                ],
                'module_directory_enabled' => [
                    'label' => 'Staff Directory & Digital ID',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_helpdesk_enabled' => [
                    'label' => 'IT & Maintenance Helpdesk',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],

                // Digital Tools
                'module_ai_copilot_enabled' => [
                    'label' => 'Pedagogical AI Copilot',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                    'help' => 'Shows or hides the AI Copilot module (template or BYOL API mode). External LLM API is configured separately below.',
                ],
                'module_documents_enabled' => [
                    'label' => 'Digital Certificate & Order Studio (QR Verified)',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],

                // Administration & Governance
                'module_delegations_enabled' => [
                    'label' => 'Acting HOD Delegations',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_bulk_upload_enabled' => [
                    'label' => 'Bulk CSV Upload',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_semester_rollover_enabled' => [
                    'label' => 'Semester Rollover Wizard',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_system_health_enabled' => [
                    'label' => 'System Health & Backups',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_audit_log_enabled' => [
                    'label' => 'Audit Log',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],
                'module_login_attempts_enabled' => [
                    'label' => 'Login Attempts Monitor',
                    'type' => 'boolean',
                    'default' => true,
                    'rules' => ['boolean'],
                ],

                // Integrations & Digest
                'ai_copilot_enabled' => [
                    'label' => 'Enable BYOL AI Copilot API (optional)',
                    'type' => 'boolean',
                    'default' => false,
                    'rules' => ['boolean'],
                    'help' => 'When off, uses free built-in smart templates for lesson plans, COs, and feedback summaries.',
                ],
                'ai_copilot_endpoint' => [
                    'label' => 'BYOL AI Endpoint URL',
                    'type' => 'text',
                    'default' => 'https://api.openai.com/v1/chat/completions',
                    'rules' => ['nullable', 'url:https', 'max:250'],
                ],
                'ai_copilot_model' => [
                    'label' => 'BYOL AI Model Name',
                    'type' => 'text',
                    'default' => 'gpt-4o-mini',
                    'rules' => ['nullable', 'string', 'max:100'],
                ],
                'ai_copilot_api_key' => [
                    'label' => 'BYOL AI API Key',
                    'type' => 'password',
                    'secret' => true,
                    'default' => '',
                    'rules' => ['nullable', 'string', 'max:300'],
                ],
                'daily_digest_enabled' => [
                    'label' => 'Send daily operational digest (08:30)',
                    'type' => 'boolean',
                    'default' => false,
                    'rules' => ['boolean'],
                    'help' => 'Sends a morning summary of leaves, pending approvals, substitutions, open helpdesk tickets, and latest DB backup via Telegram (and optional email below).',
                ],
                'daily_digest_email' => [
                    'label' => 'Daily digest recipient email (optional)',
                    'type' => 'text',
                    'default' => '',
                    'rules' => ['nullable', 'email', 'max:150'],
                    'help' => 'Leave blank to send digest only via Telegram.',
                ],
            ],
        ],

    ],

];
