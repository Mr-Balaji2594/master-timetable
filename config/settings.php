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
            'label' => 'Leave & Lesson Plans',
            'icon' => 'calendar-check',
            'description' => 'Defaults for new staff accounts and the lesson-plan entry window.',
            'fields' => [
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

    ],

];
