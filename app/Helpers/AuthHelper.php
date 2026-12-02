<?php

use App\Models\AuditLog;
use App\Models\LoginAttempt;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Request;

/**
 * Read an application setting with a safe fallback.
 */
function setting(string $key, mixed $default = null): mixed
{
    try {
        return app(\App\Services\SettingsService::class)->get($key, $default);
    } catch (\Throwable) {
        return $default;
    }
}

function login_lockout_minutes(): int
{
    return max(1, (int) setting('login_lockout_minutes', 15));
}

// Failures tolerated from a single IP for one account before that
// (account, IP) pair is locked out.
function max_failed_login_attempts(): int
{
    return max(1, (int) setting('max_failed_login_attempts', 5));
}

// Failures tolerated for one account from ALL addresses. Only trips under a
// distributed brute-force attempt, so a third party cannot trivially lock a
// colleague out by sending five wrong passwords.
function max_global_failed_login_attempts(): int
{
    return max(1, (int) setting('max_global_failed_login_attempts', 50));
}

/**
 * Escape LIKE metacharacters so a search string cannot turn into a
 * wildcard pattern (e.g. "%%%" forcing a full scan).
 */
function like_escape(string $value): string
{
    return addcslashes($value, '%_\\');
}

/**
 * Read a scalar query/filter parameter. Arrays (`?emp_id[]=x`) are rejected
 * rather than being stringified to "Array" downstream.
 */
function scalar_input(string $key, ?string $default = null): ?string
{
    $value = request()->input($key, $default);

    return is_string($value) ? $value : $default;
}

function audit_log(string $action, string $details = ''): void
{
    static $registered = false;

    if (!isset($GLOBALS['__audit_log_buffer'])) {
        $GLOBALS['__audit_log_buffer'] = [];
    }

    $user = Auth::user();
    $GLOBALS['__audit_log_buffer'][] = [
        'user_id' => $user?->id ?? 0,
        'emp_id' => $user?->emp_id ?? '',
        'action' => $action,
        'details' => substr($details, 0, 500),
        'ip_address' => Request::ip(),
        'user_agent' => substr((string) Request::userAgent(), 0, 255),
    ];

    if (!$registered) {
        $registered = true;
        register_shutdown_function('audit_log_flush');
    }
}

function audit_log_flush(): void
{
    $rows = $GLOBALS['__audit_log_buffer'] ?? [];

    if (empty($rows)) {
        return;
    }

    $GLOBALS['__audit_log_buffer'] = [];

    try {
        AuditLog::insert($rows);
    } catch (\Throwable $e) {
        // Audit logging must never break the response.
    }
}

function check_login_attempts(string $emp_id): bool
{
    if (failed_login_attempts_in_window($emp_id, Request::ip()) >= max_failed_login_attempts()) {
        return false;
    }

    return failed_login_attempts_global_in_window($emp_id) < max_global_failed_login_attempts();
}

function failed_login_attempts_in_window(string $emp_id, ?string $ip = null): int
{
    $cutoff = now()->subMinutes(login_lockout_minutes());

    return LoginAttempt::where('emp_id', $emp_id)
        ->where('attempted_at', '>', $cutoff)
        ->where('success', false)
        ->when($ip !== null, fn ($q) => $q->where('ip_address', $ip))
        ->count();
}

function failed_login_attempts_global_in_window(string $emp_id): int
{
    return failed_login_attempts_in_window($emp_id, null);
}

function lockout_remaining_for(string $emp_id, ?string $ip): int
{
    $cutoff = now()->subMinutes(login_lockout_minutes());

    $latest = LoginAttempt::where('emp_id', $emp_id)
        ->where('attempted_at', '>', $cutoff)
        ->where('success', false)
        ->when($ip !== null, fn ($q) => $q->where('ip_address', $ip))
        ->orderByDesc('attempted_at')
        ->first();

    if (!$latest) {
        return 0;
    }

    return max(0, (int) $latest->attempted_at->addMinutes(login_lockout_minutes())->diffInSeconds(now()));
}

function login_lockout_remaining_seconds(string $emp_id): int
{
    $ip = Request::ip();

    $scoped = failed_login_attempts_in_window($emp_id, $ip) >= max_failed_login_attempts()
        ? lockout_remaining_for($emp_id, $ip)
        : 0;

    $global = failed_login_attempts_global_in_window($emp_id) >= max_global_failed_login_attempts()
        ? lockout_remaining_for($emp_id, null)
        : 0;

    return max($scoped, $global);
}

function secure_shuffle(string $value): string
{
    $chars = str_split($value);

    for ($i = count($chars) - 1; $i > 0; $i--) {
        $j = random_int(0, $i);
        [$chars[$i], $chars[$j]] = [$chars[$j], $chars[$i]];
    }

    return implode('', $chars);
}

function generate_temp_password(int $length = 16): string
{
    $upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    $lower = 'abcdefghjkmnpqrstuvwxyz';
    $digits = '23456789';
    $symbols = '!@#$%';

    // str_shuffle() is Mersenne-Twister, not a CSPRNG - the ordering of a
    // password must be unpredictable, so shuffle with random_int instead.
    $chars = secure_shuffle($upper) . secure_shuffle($lower) . secure_shuffle($digits) . $symbols;
    $password = '';
    $password .= $upper[random_int(0, strlen($upper) - 1)];
    $password .= $lower[random_int(0, strlen($lower) - 1)];
    $password .= $digits[random_int(0, strlen($digits) - 1)];
    $password .= $symbols[random_int(0, strlen($symbols) - 1)];

    for ($i = 4; $i < $length; $i++) {
        $password .= $chars[random_int(0, strlen($chars) - 1)];
    }

    return secure_shuffle($password);
}

function record_login_attempt(string $emp_id, bool $success): void
{
    LoginAttempt::create([
        'emp_id' => $emp_id,
        'ip_address' => Request::ip(),
        'success' => $success,
        'user_agent' => substr((string) Request::userAgent(), 0, 255),
    ]);
}
