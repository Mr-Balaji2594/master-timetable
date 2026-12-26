<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Services\RbacService;
use App\Services\ReferenceCache;
use App\Services\SettingsService;
use App\Services\TelegramNotifier;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Inertia\Inertia;

class SettingsController extends Controller
{
    public function index(SettingsService $settings)
    {
        $this->authorizeAdmin();

        return Inertia::render('Settings/Index', [
            'groups' => $settings->formGroups(),
            'values' => $settings->publicValues(),
            'secretSet' => $settings->secretSet(),
            'rbacModules' => RbacService::moduleDefinitions(),
            'abacMeta' => [
                'departments' => collect(ReferenceCache::departments())->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])->values(),
                'designations' => collect(Employee::configuredDesignations())->filter(fn ($d) => $d['enabled'] ?? true)->pluck('name')->values(),
                'modes' => ['permanent', 'temporary', 'contract'],
            ],
        ]);
    }

    public function update(SettingsService $settings)
    {
        $this->authorizeAdmin();

        $definitions = $settings->fields();
        $rules = [];

        foreach ($definitions as $key => $field) {
            $rules[$key] = $field['rules'] ?? ['nullable'];
        }

        $validated = validator(request()->all(), $rules)->validate();

        $settings->set($validated);

        audit_log('settings_update', 'Updated settings: '.implode(', ', array_keys($validated)));

        return redirect()->back()->with('success', 'Settings saved successfully');
    }

    public function testTelegram(SettingsService $settings, TelegramNotifier $telegram)
    {
        $this->authorizeAdmin();

        if (! $telegram->enabled()) {
            return redirect()->back()->with('error', 'Telegram alerts are disabled or the bot token / chat ID is missing.');
        }

        $institution = (string) $settings->get('institution_name', config('app.name'));

        $tz = (string) $settings->get('timezone', config('app.timezone', 'Asia/Kolkata'));

        $sent = $telegram->sendMessage(
            '<b>✅ Test alert</b>'."\n"
            .'<b>'.e($institution).'</b>'."\n"
            .'Settings are connected. Sent at '.now($tz)->format('d/m/Y h:i:s A').' '.$tz.'.'
        );

        $errorMsg = 'Telegram rejected the test alert. Check the token, chat ID and server logs.';
        if (! $sent && $telegram->lastError()) {
            $errorMsg .= ' (' . $telegram->lastError() . ')';
        }

        return redirect()->back()->with(
            $sent ? 'success' : 'error',
            $sent ? 'Test alert sent to Telegram.' : $errorMsg
        );
    }

    public function testEmail(SettingsService $settings)
    {
        $this->authorizeAdmin();

        $validated = request()->validate([
            'test_email' => ['required', 'email', 'max:150'],
        ]);

        $recipient = $validated['test_email'];
        $institution = (string) $settings->get('institution_name', config('app.name', 'Master Timetable'));
        $tz = (string) $settings->get('timezone', config('app.timezone', 'Asia/Kolkata'));
        $sentAt = now($tz)->format('d/m/Y h:i:s A') . ' ' . $tz;

        try {
            $settings->applyToConfig();
            Mail::raw(
                "This is a test email from {$institution}.\n\n"
                . "Your SMTP email configuration is working correctly.\n"
                . "Mailer: " . config('mail.default') . "\n"
                . "Sent at: {$sentAt}\n",
                function ($message) use ($recipient, $institution) {
                    $message->to($recipient)
                        ->subject("SMTP Test Email — {$institution}");
                }
            );

            audit_log('settings_test_email', "Sent SMTP test email to {$recipient}");

            return redirect()->back()->with('success', "Test email sent to {$recipient} using mailer '" . config('mail.default') . "'. Check Inbox/Spam.");
        } catch (\Throwable $e) {
            Log::error('SMTP test email failed: ' . $e->getMessage());

            return redirect()->back()->with('error', 'SMTP test email failed: ' . $e->getMessage());
        }
    }

    private function authorizeAdmin(): void
    {
        $user = Auth::user();

        if (! $user || ! $user->isAdmin()) {
            abort(403, 'Only administrators can manage settings.');
        }
    }
}
