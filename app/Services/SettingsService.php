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

        return $values;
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
    }

    /**
     * @return array<string, string>
     */
    private function stored(): array
    {
        try {
            if (! \Illuminate\Support\Facades\Schema::hasTable('settings')) {
                return [];
            }

            return Cache::rememberForever(self::CACHE_KEY, function () {
                return Setting::query()->pluck('value', 'key')->all();
            });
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
