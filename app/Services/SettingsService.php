<?php

namespace App\Services;

use App\Models\Setting;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Throwable;

class SettingsService
{
    private const CACHE_KEY = 'app.settings.values';

    private ?array $resolvedStored = null;

    private ?array $resolvedAll = null;

    /**
     * Flattened field definitions keyed by setting name.
     *
     * @return array<string, array<string, mixed>>
     */
    public function fields(): array
    {
        $fields = [];

        foreach (config('settings.groups', []) as $group) {
            foreach ($group['fields'] ?? [] as $key => $field) {
                $fields[$key] = $field;
            }
        }

        return $fields;
    }

    /**
     * All settings with defaults applied and secrets decrypted.
     *
     * @return array<string, mixed>
     */
    public function all(): array
    {
        if ($this->resolvedAll !== null) {
            return $this->resolvedAll;
        }

        $stored = $this->stored();

        $values = [];
        foreach ($this->fields() as $key => $field) {
            $raw = $stored[$key] ?? null;

            if ($raw === null) {
                $values[$key] = $field['default'] ?? null;

                continue;
            }

            if (! empty($field['secret'])) {
                try {
                    $raw = Crypt::decryptString($raw);
                } catch (Throwable) {
                    $raw = '';
                }
            }

            $values[$key] = $this->cast($raw, $field['type'] ?? 'text');
        }

        return $this->resolvedAll = $values;
    }

    public function get(string $key, mixed $default = null): mixed
    {
        $values = $this->all();

        return array_key_exists($key, $values) ? $values[$key] : $default;
    }

    /**
     * Values safe to send to the browser (secrets blanked).
     *
     * @return array<string, mixed>
     */
    public function publicValues(): array
    {
        $values = $this->all();

        foreach ($this->fields() as $key => $field) {
            if (! empty($field['secret'])) {
                $values[$key] = '';
            }
        }

        return $values;
    }

    /**
     * Which secret fields already have a stored value.
     *
     * @return array<string, bool>
     */
    public function secretSet(): array
    {
        $stored = $this->stored();
        $set = [];

        foreach ($this->fields() as $key => $field) {
            if (! empty($field['secret'])) {
                $set[$key] = ! empty($stored[$key]);
            }
        }

        return $set;
    }

    /**
     * Groups shaped for the admin form.
     *
     * @return array<int, array<string, mixed>>
     */
    public function formGroups(): array
    {
        $groups = [];

        foreach (config('settings.groups', []) as $key => $group) {
            $fields = [];

            foreach ($group['fields'] ?? [] as $fieldKey => $field) {
                $fields[] = [
                    'key' => $fieldKey,
                    'label' => $field['label'] ?? $fieldKey,
                    'type' => $field['type'] ?? 'text',
                    'help' => $field['help'] ?? null,
                    'options' => $field['options'] ?? null,
                    'secret' => ! empty($field['secret']),
                ];
            }

            $groups[] = [
                'key' => $key,
                'label' => $group['label'] ?? ucfirst($key),
                'icon' => $group['icon'] ?? 'gear',
                'description' => $group['description'] ?? null,
                'fields' => $fields,
            ];
        }

        return $groups;
    }

    /**
     * Small subset shared with every Inertia response.
     *
     * @return array<string, mixed>
     */
    public function frontend(): array
    {
        return [
            'institution_name' => $this->get('institution_name'),
            'institution_short_name' => $this->get('institution_short_name'),
            'academic_year' => $this->get('academic_year'),
            'academic_semester' => $this->get('academic_semester', 'Odd'),
            'auto_promote_batches' => (bool) $this->get('auto_promote_batches', true),
            'academic_year_start_month' => (int) $this->get('academic_year_start_month', 6),
            'periods_per_day' => $this->get('periods_per_day', 6),
            'period_start_time' => $this->get('period_start_time', '09:00'),
            'college_end_time' => $this->get('college_end_time', '14:00'),
            'period_duration_minutes' => (int) $this->get('period_duration_minutes', 60),
            'period_timings' => (string) $this->get('period_timings', '09:00-10:00, 10:00-11:00, 11:00-12:00, 12:00-13:00, 13:00-14:00'),
            'idle_timeout_minutes' => $this->get('idle_timeout_minutes', 15),
            'idle_warning_minutes' => $this->get('idle_warning_minutes', 1),
            'lesson_plan_entry_window_enabled' => (bool) $this->get('lesson_plan_entry_window_enabled', true),
            'lesson_plan_entry_window_days' => (int) $this->get('lesson_plan_entry_window_days', 3),
        ];
    }

    /**
     * Persist validated settings. Empty secret values keep the current secret.
     *
     * @param  array<string, mixed>  $input
     */
    public function set(array $input): void
    {
        $fields = $this->fields();
        $rows = [];

        foreach ($input as $key => $value) {
            if (! array_key_exists($key, $fields)) {
                continue;
            }

            $field = $fields[$key];

            if (! empty($field['secret'])) {
                if ($value === null || $value === '') {
                    continue;
                }

                $rows[$key] = Crypt::encryptString((string) $value);

                continue;
            }

            $rows[$key] = $this->serialize($value, $field['type'] ?? 'text');
        }

        DB::transaction(function () use ($rows) {
            foreach ($rows as $key => $value) {
                Setting::updateOrCreate(
                    ['key' => $key],
                    ['value' => $value, 'group' => $this->groupFor($key)]
                );
            }
        });

        $this->resolvedStored = null;
        $this->resolvedAll = null;
        Cache::forget(self::CACHE_KEY);
        $this->applyToConfig();
    }

    /**
     * Apply settings that must be active for the current process.
     */
    public function applyToConfig(): void
    {
        $timezone = $this->get('timezone');

        if (is_string($timezone) && in_array($timezone, timezone_identifiers_list(), true)) {
            config(['app.timezone' => $timezone]);
            date_default_timezone_set($timezone);
        }

        $name = $this->get('institution_name');

        if (is_string($name) && $name !== '') {
            config(['app.name' => $name]);
        }

        $mailer = $this->get('mail_mailer');
        $mailHost = $this->get('mail_host');

        if (is_string($mailer) && $mailer !== '' && ($mailer !== 'smtp' || (is_string($mailHost) && $mailHost !== ''))) {
            config(['mail.default' => $mailer]);

            if ($mailer === 'smtp') {
                $scheme = strtolower((string) $this->get('mail_scheme'));
                $dsnScheme = match ($scheme) {
                    'tls', 'starttls' => 'smtp',
                    'ssl', 'smtps' => 'smtps',
                    'none', '' => null,
                    default => $scheme,
                };
                config([
                    'mail.mailers.smtp.host' => $mailHost,
                    'mail.mailers.smtp.port' => (int) $this->get('mail_port', 587),
                    'mail.mailers.smtp.scheme' => $dsnScheme,
                    'mail.mailers.smtp.username' => $this->get('mail_username') ?: null,
                    'mail.mailers.smtp.password' => $this->get('mail_password') ?: null,
                ]);
            }

            $fromAddress = $this->get('mail_from_address');
            if (is_string($fromAddress) && $fromAddress !== '') {
                config(['mail.from.address' => $fromAddress]);
            }

            $fromName = $this->get('mail_from_name');
            if (is_string($fromName) && $fromName !== '') {
                config(['mail.from.name' => $fromName]);
            }
        }
    }

    /**
     * @return array<string, string>
     */
    private function stored(): array
    {
        if ($this->resolvedStored !== null) {
            return $this->resolvedStored;
        }

        try {
            $cached = Cache::get(self::CACHE_KEY);
            if (is_array($cached)) {
                return $this->resolvedStored = $cached;
            }

            if (! \Illuminate\Support\Facades\Schema::hasTable('settings')) {
                return [];
            }

            $fresh = Setting::query()->pluck('value', 'key')->all();
            Cache::forever(self::CACHE_KEY, $fresh);

            return $this->resolvedStored = $fresh;
        } catch (Throwable) {
            return [];
        }
    }

    private function cast(mixed $value, string $type): mixed
    {
        return match ($type) {
            'boolean' => filter_var($value, FILTER_VALIDATE_BOOL),
            'number' => (int) $value,
            default => (string) $value,
        };
    }

    private function serialize(mixed $value, string $type): string
    {
        return match ($type) {
            'boolean' => filter_var($value, FILTER_VALIDATE_BOOL) ? '1' : '0',
            'number' => (string) (int) $value,
            default => (string) $value,
        };
    }

    private function groupFor(string $key): ?string
    {
        foreach (config('settings.groups', []) as $groupKey => $group) {
            if (array_key_exists($key, $group['fields'] ?? [])) {
                return $groupKey;
            }
        }

        return null;
    }
}
