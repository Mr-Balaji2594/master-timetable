<?php

namespace App\Console\Commands;

use App\Models\HelpdeskTicket;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\SubstitutionDuty;
use App\Services\DatabaseBackupService;
use App\Services\SettingsService;
use App\Services\TelegramNotifier;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class SendDailyDigest extends Command
{
    protected $signature = 'digest:daily {--force : Send even if daily_digest_enabled is false}';

    protected $description = 'Send a daily operational summary digest via Telegram and optional email';

    public function handle(SettingsService $settings, TelegramNotifier $telegram): int
    {
        if (! $this->option('force') && ! (bool) $settings->get('daily_digest_enabled', false)) {
            $this->info('Daily digest is disabled in Settings.');

            return self::SUCCESS;
        }

        $today = now()->toDateString();
        $institution = (string) $settings->get('institution_name', config('app.name', 'Master Timetable'));

        $onLeaveToday = LeaveRequest::where('status', 'approved')
            ->whereDate('leave_date', '<=', $today)
            ->where(fn ($q) => $q->whereDate('due_date', '>=', $today)
                ->orWhere(fn ($q2) => $q2->whereNull('due_date')->whereDate('leave_date', '=', $today)))
            ->count();

        $pendingLeaves = LeaveRequest::whereIn('status', ['pending_hod', 'pending_principal'])->count();
        $pendingPlans = LessonPlan::whereIn('status', ['pending_hod', 'pending_principal'])->count();
        $openSubs = SubstitutionDuty::where('status', 'assigned')->whereDate('leave_date', '>=', $today)->count();
        $openTickets = \Illuminate\Support\Facades\Schema::hasTable('helpdesk_tickets')
            ? HelpdeskTicket::whereIn('status', ['open', 'in_progress'])->count()
            : 0;

        $backups = DatabaseBackupService::list();
        $latestBackup = $backups[0]['filename'] ?? 'None';

        $plainLines = [
            "Daily Digest — {$institution} ({$today})",
            "• Approved Leaves Today: {$onLeaveToday}",
            "• Pending Leave Approvals: {$pendingLeaves}",
            "• Pending Lesson Plans: {$pendingPlans}",
            "• Upcoming Assigned Substitutions: {$openSubs}",
            "• Open Helpdesk Tickets: {$openTickets}",
            "• Latest DB Backup: {$latestBackup}",
        ];

        $sentAny = false;

        if ($telegram->enabled()) {
            $html = "<b>📋 Daily Digest — " . e($institution) . " ({$today})</b>\n"
                . "• Approved Leaves Today: <b>{$onLeaveToday}</b>\n"
                . "• Pending Leave Approvals: <b>{$pendingLeaves}</b>\n"
                . "• Pending Lesson Plans: <b>{$pendingPlans}</b>\n"
                . "• Upcoming Substitutions: <b>{$openSubs}</b>\n"
                . "• Open Helpdesk Tickets: <b>{$openTickets}</b>\n"
                . "• Latest Backup: <code>" . e($latestBackup) . "</code>";
            if ($telegram->sendMessage($html)) {
                $sentAny = true;
                $this->info('Telegram digest sent.');
            }
        }

        $digestEmail = trim((string) $settings->get('daily_digest_email', ''));
        if ($digestEmail !== '' && filter_var($digestEmail, FILTER_VALIDATE_EMAIL)) {
            try {
                $settings->applyToConfig();
                Mail::raw(implode("\n", $plainLines), function ($m) use ($digestEmail, $institution, $today) {
                    $m->to($digestEmail)->subject("Daily Digest — {$institution} ({$today})");
                });
                $sentAny = true;
                $this->info("Email digest sent to {$digestEmail}.");
            } catch (\Throwable $e) {
                Log::warning('Daily digest email failed: ' . $e->getMessage());
                $this->warn('Email digest failed: ' . $e->getMessage());
            }
        }

        if (! $sentAny) {
            $this->info('Digest generated (no Telegram/email channel active).');
        }

        return self::SUCCESS;
    }
}
