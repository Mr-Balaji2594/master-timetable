<?php

namespace App\Http\Controllers;

use App\Services\DatabaseBackupService;
use App\Services\SettingsService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;

class SystemHealthController extends Controller
{
    private function authorizeAdmin(): void
    {
        $user = Auth::user();
        if (! $user || ! $user->isAdmin()) {
            abort(403, 'Only administrators can access System Health & Backups.');
        }
    }

    public function index(SettingsService $settings)
    {
        $this->authorizeAdmin();

        $dbStatus = ['ok' => false, 'detail' => 'Unavailable'];
        try {
            DB::connection()->getPdo();
            $dbStatus = [
                'ok' => true,
                'detail' => strtoupper(DB::connection()->getDriverName()) . ' connected',
            ];
        } catch (\Throwable $e) {
            Log::warning('SystemHealth DB check failed: ' . $e->getMessage());
            $dbStatus = ['ok' => false, 'detail' => 'Database connection error'];
        }

        $cacheStatus = ['ok' => false, 'detail' => 'Unavailable'];
        try {
            Cache::put('health_check_ping', 'ok', 10);
            $cacheStatus = [
                'ok' => Cache::get('health_check_ping') === 'ok',
                'detail' => 'Store: ' . config('cache.default'),
            ];
        } catch (\Throwable $e) {
            Log::warning('SystemHealth cache check failed: ' . $e->getMessage());
            $cacheStatus = ['ok' => false, 'detail' => 'Cache store error'];
        }

        $storageWritable = is_writable(storage_path('framework')) && is_writable(storage_path('logs'));
        $privateRoot = storage_path('app/private');
        $privateWritable = is_dir($privateRoot) && is_writable($privateRoot);

        $missingAttachments = 0;
        $checkedAttachments = 0;
        try {
            $disk = Storage::disk('local');
            foreach (['notices', 'lesson_plans', 'leave_requests'] as $table) {
                if (! Schema::hasTable($table) || ! Schema::hasColumn($table, 'attachment_path')) {
                    continue;
                }
                $paths = DB::table($table)
                    ->whereNotNull('attachment_path')
                    ->where('attachment_path', '!=', '')
                    ->limit(500)
                    ->pluck('attachment_path');
                foreach ($paths as $p) {
                    $checkedAttachments++;
                    if (! $disk->exists((string) $p)) {
                        $missingAttachments++;
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('SystemHealth attachment audit failed: ' . $e->getMessage());
        }

        $mailer = (string) $settings->get('mail_mailer', config('mail.default'));
        $mailHost = (string) $settings->get('mail_host', config('mail.mailers.smtp.host'));
        $smtpConfigured = $mailer === 'smtp' && $mailHost !== '';
        $telegramConfigured = (bool) $settings->get('telegram_enabled', false)
            && ! empty($settings->get('telegram_bot_token'))
            && ! empty($settings->get('telegram_chat_id'));

        $backups = DatabaseBackupService::list();

        $checks = [
            ['label' => 'PHP Runtime', 'ok' => version_compare(PHP_VERSION, '8.2.0', '>='), 'detail' => 'PHP ' . PHP_VERSION],
            ['label' => 'Laravel Framework', 'ok' => true, 'detail' => 'v' . app()->version()],
            ['label' => 'Database Connection', 'ok' => $dbStatus['ok'], 'detail' => $dbStatus['detail']],
            ['label' => 'Cache Store', 'ok' => $cacheStatus['ok'], 'detail' => $cacheStatus['detail']],
            ['label' => 'Storage Writable', 'ok' => $storageWritable, 'detail' => $storageWritable ? 'Logs & framework writable' : 'Check storage/ permissions'],
            ['label' => 'Private Attachments Disk', 'ok' => $privateWritable, 'detail' => $privateWritable ? 'storage/app/private writable' : 'Missing or not writable'],
            ['label' => 'Attachment Integrity', 'ok' => $missingAttachments === 0, 'detail' => $missingAttachments === 0 ? "All {$checkedAttachments} checked file(s) present" : "{$missingAttachments} of {$checkedAttachments} file(s) missing on disk"],
            ['label' => 'SMTP Email', 'ok' => $smtpConfigured, 'detail' => $smtpConfigured ? "Configured ({$mailHost})" : "Mailer: {$mailer}"],
            ['label' => 'Telegram Alerts', 'ok' => $telegramConfigured, 'detail' => $telegramConfigured ? 'Enabled & configured' : 'Disabled or missing token/chat ID'],
            ['label' => 'Environment', 'ok' => ! config('app.debug') || app()->environment('local'), 'detail' => app()->environment() . (config('app.debug') ? ' (debug ON)' : ' (debug OFF)')],
        ];

        return Inertia::render('SystemHealth/Index', [
            'checks' => $checks,
            'backups' => $backups,
            'lastBackup' => $backups[0]['created_at'] ?? null,
        ]);
    }

    public function createBackup()
    {
        $this->authorizeAdmin();

        try {
            $backup = DatabaseBackupService::create();
            $sizeKb = number_format($backup['size'] / 1024, 1);
            audit_log('system_backup_create', "Created database backup {$backup['filename']} ({$sizeKb} KB)");

            return redirect()->back()->with('success', "Backup created: {$backup['filename']} ({$sizeKb} KB).");
        } catch (\Throwable $e) {
            Log::error('SystemHealth backup failed: ' . $e->getMessage());

            return redirect()->back()->with('error', 'Backup failed. Check server logs for details.');
        }
    }

    public function downloadBackup(string $filename)
    {
        $this->authorizeAdmin();

        $path = DatabaseBackupService::safePath($filename);
        if ($path === null) {
            abort(404, 'Backup file not found.');
        }

        audit_log('system_backup_download', "Downloaded database backup " . basename($path));

        return response()->download($path, basename($path), [
            'Content-Type' => 'application/sql',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private',
        ]);
    }

    public function deleteBackup(string $filename)
    {
        $this->authorizeAdmin();

        $path = DatabaseBackupService::safePath($filename);
        if ($path === null) {
            abort(404, 'Backup file not found.');
        }

        $safe = basename($path);
        File::delete($path);
        audit_log('system_backup_delete', "Deleted database backup {$safe}");

        return redirect()->back()->with('success', "Deleted backup {$safe}.");
    }

    public function clearCache()
    {
        $this->authorizeAdmin();

        try {
            Artisan::call('optimize:clear');
            audit_log('system_cache_clear', 'Cleared application caches from System Health panel');

            return redirect()->back()->with('success', 'All application caches cleared successfully.');
        } catch (\Throwable $e) {
            Log::error('SystemHealth cache clear failed: ' . $e->getMessage());

            return redirect()->back()->with('error', 'Failed to clear caches. Check server logs for details.');
        }
    }
}
