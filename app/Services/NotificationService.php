<?php

namespace App\Services;

use App\Models\UserNotification;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;
use Throwable;

class NotificationService
{
    private const UNREAD_CACHE_TTL = 30;

    private static ?bool $tableExists = null;

    private static function ready(): bool
    {
        if (self::$tableExists === null) {
            try {
                self::$tableExists = Cache::remember('schema.exists.user_notifications', 600, fn () => Schema::hasTable('user_notifications'));
            } catch (Throwable) {
                return false;
            }
        }

        return self::$tableExists;
    }

    public static function unreadCacheKey(int $employeeId): string
    {
        return "notif.unread.{$employeeId}";
    }

    public static function forgetUnread(int $employeeId): void
    {
        if ($employeeId > 0) {
            Cache::forget(self::unreadCacheKey($employeeId));
        }
    }

    public static function notify(int $employeeId, string $title, string $message, string $type = 'info', ?string $href = null): void
    {
        if ($employeeId <= 0 || ! self::ready()) {
            return;
        }

        try {
            UserNotification::create([
                'employee_id' => $employeeId,
                'type' => in_array($type, ['info', 'success', 'warning', 'danger'], true) ? $type : 'info',
                'title' => mb_substr($title, 0, 150),
                'message' => mb_substr($message, 0, 500),
                'href' => $href ? mb_substr($href, 0, 255) : null,
                'created_at' => now(),
            ]);
            self::forgetUnread($employeeId);
        } catch (Throwable) {
            // Notifications must never break primary workflows.
        }
    }

    /**
     * @param  iterable<int>  $employeeIds
     */
    public static function notifyMany(iterable $employeeIds, string $title, string $message, string $type = 'info', ?string $href = null): void
    {
        if (! self::ready()) {
            return;
        }

        $safeType = in_array($type, ['info', 'success', 'warning', 'danger'], true) ? $type : 'info';
        $safeTitle = mb_substr($title, 0, 150);
        $safeMessage = mb_substr($message, 0, 500);
        $safeHref = $href ? mb_substr($href, 0, 255) : null;
        $now = now();

        $seen = [];
        $rows = [];
        foreach ($employeeIds as $id) {
            $intId = (int) $id;
            if ($intId <= 0 || isset($seen[$intId])) {
                continue;
            }
            $seen[$intId] = true;
            $rows[] = [
                'employee_id' => $intId,
                'type' => $safeType,
                'title' => $safeTitle,
                'message' => $safeMessage,
                'href' => $safeHref,
                'created_at' => $now,
            ];
        }

        if ($rows === []) {
            return;
        }

        try {
            foreach (array_chunk($rows, 200) as $chunk) {
                UserNotification::insert($chunk);
            }
            foreach (array_keys($seen) as $empId) {
                self::forgetUnread($empId);
            }
        } catch (Throwable) {
            // Notifications must never break primary workflows.
        }
    }

    public static function unreadCount(int $employeeId): int
    {
        if ($employeeId <= 0 || ! self::ready()) {
            return 0;
        }

        try {
            return (int) Cache::remember(
                self::unreadCacheKey($employeeId),
                self::UNREAD_CACHE_TTL,
                fn () => UserNotification::where('employee_id', $employeeId)
                    ->whereNull('read_at')
                    ->count()
            );
        } catch (Throwable) {
            return 0;
        }
    }
}
