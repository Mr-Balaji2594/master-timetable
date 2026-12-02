<?php

namespace App\Console\Commands;

use App\Services\TelegramNotifier;
use Illuminate\Console\Command;

class SendTelegram extends Command
{
    protected $signature = 'telegram:send {message? : Text to send to the brotherBot chat}';

    protected $description = 'Send a test message to Telegram to verify brotherBot error notifications';

    public function handle(TelegramNotifier $notifier): int
    {
        if (! $notifier->enabled()) {
            $this->error('Telegram is not configured. Set TELEGRAM_ENABLED=true, TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in .env, then run: php artisan config:clear');

            return self::FAILURE;
        }

        $message = $this->argument('message') ?? 'brotherBot test from '.config('app.name');

        $sent = $notifier->sendMessage('✅ <b>Test notification</b>'. "\n" . e($message));

        if ($sent) {
            $this->info('Sent to Telegram chat '.config('services.telegram.chat_id').'.');

            return self::SUCCESS;
        }

        $this->error('Telegram API rejected the request - check storage/logs/laravel.log for details (bad token/chat id, bot not started in the chat).');

        return self::FAILURE;
    }
}
