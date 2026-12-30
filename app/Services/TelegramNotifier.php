<?php

namespace App\Services;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Sends application error/issue alerts to the brotherBot Telegram chat.
 * Every failure mode is swallowed: notifications must never break a request.
 */
class TelegramNotifier
{
    private const MAX_MESSAGE_LENGTH = 4096;

    /** Suppress identical exceptions for this many minutes. */
    private const DEDUPE_MINUTES = 5;

    /** Hard cap so a failure storm cannot flood the chat. */
    private const MAX_PER_HOUR = 30;

    private ?string $lastError = null;

    public function lastError(): ?string
    {
        return $this->lastError;
    }

    public function enabled(): bool
    {
        return filter_var($this->setting('telegram_enabled', config('services.telegram.enabled')), FILTER_VALIDATE_BOOL)
            && filled($this->setting('telegram_bot_token', config('services.telegram.bot_token')))
            && filled($this->setting('telegram_chat_id', config('services.telegram.chat_id')));
    }

    /**
     * Send an already-formatted HTML message. Returns false when disabled or on failure.
     */
    public function sendMessage(string $html): bool
    {
        if (! $this->enabled()) {
            return false;
        }

        if (mb_strlen($html) > self::MAX_MESSAGE_LENGTH) {
            $html = mb_substr($html, 0, self::MAX_MESSAGE_LENGTH - 1).'…';
        }

        $this->lastError = null;

        try {
            $response = Http::timeout(10)
                ->connectTimeout(5)
                ->withOptions(['force_ip_resolve' => 'v4'])
                ->asJson()
                ->post('https://api.telegram.org/bot'.$this->setting('telegram_bot_token', config('services.telegram.bot_token')).'/sendMessage', [
                    'chat_id' => $this->setting('telegram_chat_id', config('services.telegram.chat_id')),
                    'text' => $html,
                    'parse_mode' => 'HTML',
                    'disable_web_page_preview' => true,
                ]);

            if ($response->failed()) {
                $body = $this->redactSecrets(mb_substr($response->body(), 0, 300));
                $this->lastError = "HTTP {$response->status()}: {$body}";
                Log::warning('brotherBot Telegram alert failed', [
                    'status' => $response->status(),
                    'body' => $body,
                ]);

                return false;
            }

            return true;
        } catch (Throwable $e) {
            $safeMessage = $this->redactSecrets($e->getMessage());
            $this->lastError = $safeMessage;
            Log::warning('brotherBot Telegram alert error: '.$safeMessage);

            return false;
        }
    }

    /**
     * Report an exception to Telegram (throttled, HTML-formatted).
     */
    public function report(Throwable $e): void
    {
        try {
            if (! $this->enabled() || $this->throttled($e)) {
                return;
            }

            $this->sendMessage($this->formatException($e));
        } catch (Throwable) {
            // Never propagate notification failures into the request.
        }
    }

    private function throttled(Throwable $e): bool
    {
        try {
            $fingerprint = hash('sha256', $e::class.'|'.$e->getMessage().'|'.$e->getFile().':'.$e->getLine());

            if (Cache::get("telegram-alert:dup:{$fingerprint}")) {
                return true;
            }

            if ((int) Cache::get('telegram-alert:hour', 0) >= self::MAX_PER_HOUR) {
                return true;
            }

            Cache::put("telegram-alert:dup:{$fingerprint}", 1, now()->addMinutes(self::DEDUPE_MINUTES));
            Cache::put('telegram-alert:hour', (int) Cache::get('telegram-alert:hour', 0) + 1, now()->addHour());
        } catch (Throwable) {
            // If cache/DB is down, still allow the alert to be sent.
        }

        return false;
    }

    private function formatException(Throwable $e): string
    {
        $isDb = $e instanceof QueryException;

        // QueryException messages can embed SQL with bindings (password hashes,
        // tokens) - report only the driver error and the placeholder SQL.
        $summary = $isDb
            ? ($e->getPrevious()?->getMessage() ?? 'Database query failed')
            : $e->getMessage();

        $location = str_replace('\\', '/', str_replace(base_path().DIRECTORY_SEPARATOR, '', $e->getFile())).':'.$e->getLine();

        $lines = [
            '<b>🚨 '.e(config('app.name', 'Master Timetable')).' — Error report</b> ['.e(config('app.env')).']',
            '<i>'.e($e::class).'</i>',
            '<b>Message:</b> '.e($this->clip($summary, 600)),
            '<b>Location:</b> <code>'.e($this->clip($location, 200)).'</code>',
        ];

        if ($isDb && ($sql = trim((string) $e->getSql())) !== '') {
            $lines[] = '<b>SQL:</b> <code>'.e($this->clip($sql, 300)).'</code>';
        }

        if (! app()->runningInConsole()) {
            $request = request();
            $lines[] = '<b>Route:</b> '.e($this->clip($request->method().' '.$request->path(), 150));

            if ($userId = auth()->id()) {
                $lines[] = '<b>User:</b> #'.(int) $userId;
            }
        }

        $tz = (string) $this->setting('timezone', config('app.timezone', 'Asia/Kolkata'));
        $lines[] = '<b>Time:</b> '.now($tz)->format('d/m/Y h:i:s A').' '.$tz;

        return implode("\n", $lines);
    }

    private function setting(string $key, mixed $fallback = null): mixed
    {
        try {
            $value = app(SettingsService::class)->get($key, $fallback);

            return filled($value) || is_bool($value) ? $value : $fallback;
        } catch (Throwable) {
            return $fallback;
        }
    }

    private function redactSecrets(string $value): string
    {
        return (string) preg_replace('/bot[^\/\s]+/i', 'bot[REDACTED]', $value);
    }

    private function clip(string $value, int $limit): string
    {
        $value = trim(preg_replace('/\s+/u', ' ', $value) ?? $value);

        if (mb_strlen($value) > $limit) {
            $value = mb_substr($value, 0, $limit - 1).'…';
        }

        return $value;
    }
}
