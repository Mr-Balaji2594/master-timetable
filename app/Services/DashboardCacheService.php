<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Versioned file-cache helper for Dashboard statistics.
 */
class DashboardCacheService
{
    private const VERSION_KEY = 'dash.cache.version.v3';
    private const TTL_SECONDS = 120;

    public static function version(): int
    {
        return (int) Cache::rememberForever(self::VERSION_KEY, fn () => 1);
    }

    public static function invalidate(): void
    {
        $bump = static function (): void {
            $next = ((int) Cache::get(self::VERSION_KEY, 1)) + 1;
            Cache::forever(self::VERSION_KEY, $next);
        };

        if (DB::transactionLevel() > 0) {
            DB::afterCommit($bump);
        } else {
            $bump();
        }
    }

    /**
     * Cache dashboard payload scoped to the user's role, scope ID, and active semester.
     */
    public static function rememberForUser($user, callable $resolver): array
    {
        $semester = (string) setting('academic_semester', 'Odd');
        $ttVer = TimetableCacheService::version();
        $dashVer = self::version();
        $scope = $user->isStaff()
            ? "staff_{$user->id}"
            : ($user->isHOD() ? "hod_" . ((int) $user->department_id) . "_{$user->id}" : "mgmt_{$user->role}");

        $key = "dash.v3.{$dashVer}.tt{$ttVer}.sem_{$semester}.{$scope}";

        return Cache::remember($key, self::TTL_SECONDS, $resolver);
    }
}
