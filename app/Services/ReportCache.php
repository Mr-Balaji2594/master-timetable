<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;

/**
 * Versioned report caching that works on every cache driver (file, database,
 * array, redis) without requiring cache tags. Bumping the version invalidates
 * derived report/dashboard caches atomically.
 */
class ReportCache
{
    private const VERSION_KEY = 'reports.cache.version';

    public static function version(): int
    {
        return (int) Cache::rememberForever(self::VERSION_KEY, fn () => 1);
    }

    public static function bump(): void
    {
        $next = self::version() + 1;
        Cache::forever(self::VERSION_KEY, $next);
    }

    public static function remember(string $name, int $ttlSeconds, callable $callback): mixed
    {
        $key = 'rc.v' . self::version() . '.' . $name;

        return Cache::remember($key, $ttlSeconds, $callback);
    }
}
