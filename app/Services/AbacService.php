<?php

namespace App\Services;

use Illuminate\Support\Carbon;

class AbacService
{
    public static function enabled(): bool
    {
        return (bool) app(SettingsService::class)->get('abac_enabled', false);
    }

    /**
     * @return list<array<string, mixed>>
     */
    public static function policies(): array
    {
        $raw = app(SettingsService::class)->get('abac_policies', '[]');
        $decoded = is_string($raw) ? json_decode($raw, true) : (is_array($raw) ? $raw : []);

        if (! is_array($decoded)) {
            return [];
        }

        return array_values(array_filter($decoded, fn ($p) => is_array($p)));
    }

    public static function allows($user, string $module): bool
    {
        if (! $user) {
            return false;
        }

        if ($module === 'settings' && $user->isAdmin()) {
            return true;
        }

        $baseAllowed = RbacService::allows($user, $module);

        if (! self::enabled()) {
            return $baseAllowed;
        }

        $tz = (string) setting('timezone', config('app.timezone', 'Asia/Kolkata'));
        $nowTime = Carbon::now($tz)->format('H:i');

        $hasExplicitAllow = false;

        foreach (self::policies() as $policy) {
            if (empty($policy['enabled'])) {
                continue;
            }

            $modules = $policy['modules'] ?? [];
            if (! is_array($modules) || (! in_array('*', $modules, true) && ! in_array($module, $modules, true))) {
                continue;
            }

            if (! self::matchesAttributes($user, $policy, $nowTime)) {
                continue;
            }

            $effect = ($policy['effect'] ?? 'deny') === 'allow' ? 'allow' : 'deny';
            if ($effect === 'deny') {
                return false;
            }

            $hasExplicitAllow = true;
        }

        return $hasExplicitAllow ? true : $baseAllowed;
    }

    /**
     * @return array<string, bool>
     */
    public static function permissionsFor($user): array
    {
        $out = [];
        foreach (array_keys(RbacService::moduleDefinitions()) as $module) {
            $out[$module] = self::allows($user, $module);
        }

        return $out;
    }

    /**
     * @param  array<string, mixed>  $policy
     */
    private static function matchesAttributes($user, array $policy, string $nowTime): bool
    {
        $roles = $policy['roles'] ?? [];
        if (is_array($roles) && $roles !== [] && ! in_array($user->role, $roles, true)) {
            return false;
        }

        $departments = $policy['departments'] ?? [];
        if (is_array($departments) && $departments !== []) {
            $deptIds = array_map('intval', $departments);
            if (! in_array((int) $user->department_id, $deptIds, true)) {
                return false;
            }
        }

        $modes = $policy['modes'] ?? [];
        if (is_array($modes) && $modes !== [] && ! in_array((string) $user->mode, $modes, true)) {
            return false;
        }

        $designations = $policy['designations'] ?? [];
        if (is_array($designations) && $designations !== [] && ! in_array((string) $user->designation, $designations, true)) {
            return false;
        }

        if (! empty($policy['require_totp']) && empty($user->totp_enabled)) {
            return false;
        }

        $start = trim((string) ($policy['time_start'] ?? ''));
        $end = trim((string) ($policy['time_end'] ?? ''));
        if ($start !== '' && $end !== '') {
            if ($start <= $end) {
                if ($nowTime < $start || $nowTime > $end) {
                    return false;
                }
            } else {
                // Overnight window (e.g. 22:00 - 06:00)
                if ($nowTime < $start && $nowTime > $end) {
                    return false;
                }
            }
        }

        return true;
    }
}
