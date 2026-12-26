<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Mail\ResetPasswordMail;
use App\Models\Employee;
use App\Rules\StrongPassword;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Inertia\Inertia;

class ForgotPasswordController extends Controller
{
    private const EXPIRE_MINUTES = 10;
    private const MAX_OTP_ATTEMPTS = 5;

    public function showForgotForm()
    {
        return Inertia::render('Auth/ForgotPassword');
    }

    public function sendResetLink(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:150'],
        ]);

        $email = strtolower(trim($data['email']));
        $employee = Employee::whereRaw('LOWER(email) = ?', [$email])->first();

        if (! $employee || ! $employee->is_active) {
            // Return the exact same neutral message to prevent account enumeration.
            audit_log('password_reset_request_skipped', 'Password reset requested for unknown or inactive email');

            return back()->with(
                'success',
                'If that email address is registered to an active account, a 6-digit OTP has been sent.'
            );
        }

        $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $employee->email],
            [
                'token' => Hash::make($otp),
                'created_at' => now(),
            ]
        );

        Cache::forget($this->attemptCacheKey($email));

        $institution = (string) setting('institution_name', config('app.name', 'Master Timetable'));

        $mailable = new ResetPasswordMail(
            employeeName: $employee->name,
            otp: $otp,
            institutionName: $institution,
            expireMinutes: self::EXPIRE_MINUTES,
        );

        try {
            app(\App\Services\SettingsService::class)->applyToConfig();
            Mail::to($employee->email)->send($mailable);

            audit_log('password_reset_otp_sent', "Password reset OTP sent for employee {$employee->emp_id}");
        } catch (\Throwable $e) {
            Log::error('Password reset OTP email failed: ' . $e->getMessage());

            return back()->withErrors([
                'email' => 'Unable to send OTP email right now. Please contact the administrator or check SMTP settings.',
            ]);
        }

        return back()->with(
            'success',
            'If that email address is registered to an active account, a 6-digit OTP has been sent.'
        );
    }

    public function verifyOtpReset(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:150'],
            'otp' => ['required', 'digits:6'],
            'password' => ['required', 'string', 'confirmed', new StrongPassword],
        ]);

        $email = strtolower(trim($data['email']));
        $attemptKey = $this->attemptCacheKey($email);

        $record = DB::table('password_reset_tokens')
            ->whereRaw('LOWER(email) = ?', [$email])
            ->first();

        if (! $record) {
            return back()->withErrors(['otp' => 'Invalid or expired OTP. Please request a new OTP.']);
        }

        $createdAt = Carbon::parse($record->created_at);
        if ($createdAt->addMinutes(self::EXPIRE_MINUTES)->isPast()) {
            DB::table('password_reset_tokens')->whereRaw('LOWER(email) = ?', [$email])->delete();
            Cache::forget($attemptKey);

            return back()->withErrors(['otp' => 'This OTP has expired. Please request a new one.']);
        }

        if (! Hash::check($data['otp'], $record->token)) {
            if ($this->recordFailedAttemptAndExhausted($email, $attemptKey)) {
                return back()->withErrors(['otp' => 'Too many invalid OTP attempts. Please request a new OTP.']);
            }

            return back()->withErrors(['otp' => 'Invalid OTP. Please check your email and try again.']);
        }

        $employee = Employee::whereRaw('LOWER(email) = ?', [$email])
            ->where('is_active', true)
            ->first();

        if (! $employee) {
            return back()->withErrors(['email' => 'No active account found for this email address.']);
        }

        $employee->forceFill([
            'password' => Hash::make($data['password']),
            'must_change_password' => false,
            'remember_token' => null,
        ])->save();

        DB::table('password_reset_tokens')->whereRaw('LOWER(email) = ?', [$email])->delete();
        Cache::forget($attemptKey);
        audit_log('password_reset_completed', "Password reset via email OTP completed for employee {$employee->emp_id}");

        return redirect()->route('login')->with('success', 'Your password has been reset. You can now sign in.');
    }

    public function showResetForm(Request $request, string $token)
    {
        return Inertia::render('Auth/ResetPassword', [
            'token' => $token,
            'email' => (string) $request->query('email', ''),
        ]);
    }

    public function resetPassword(Request $request)
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email', 'max:150'],
            'password' => ['required', 'string', 'confirmed', new StrongPassword],
        ]);

        $email = strtolower(trim($data['email']));
        $attemptKey = $this->attemptCacheKey($email);
        $record = DB::table('password_reset_tokens')
            ->whereRaw('LOWER(email) = ?', [$email])
            ->first();

        if (! $record) {
            return back()->withErrors(['email' => 'Invalid or expired password reset token.']);
        }

        $createdAt = Carbon::parse($record->created_at);
        if ($createdAt->addMinutes(self::EXPIRE_MINUTES)->isPast()) {
            DB::table('password_reset_tokens')->whereRaw('LOWER(email) = ?', [$email])->delete();
            Cache::forget($attemptKey);

            return back()->withErrors(['email' => 'This password reset token has expired. Please request a new one.']);
        }

        if (! Hash::check($data['token'], $record->token)) {
            if ($this->recordFailedAttemptAndExhausted($email, $attemptKey)) {
                return back()->withErrors(['email' => 'Too many invalid reset attempts. Please request a new reset code.']);
            }

            return back()->withErrors(['email' => 'Invalid password reset token.']);
        }

        $employee = Employee::whereRaw('LOWER(email) = ?', [$email])
            ->where('is_active', true)
            ->first();

        if (! $employee) {
            return back()->withErrors(['email' => 'No active account found for this email address.']);
        }

        $employee->forceFill([
            'password' => Hash::make($data['password']),
            'must_change_password' => false,
            'remember_token' => null,
        ])->save();

        DB::table('password_reset_tokens')->whereRaw('LOWER(email) = ?', [$email])->delete();
        Cache::forget($attemptKey);
        audit_log('password_reset_completed', "Password reset completed for employee {$employee->emp_id}");

        return redirect()->route('login')->with('success', 'Your password has been reset. You can now sign in.');
    }

    private function recordFailedAttemptAndExhausted(string $email, string $attemptKey): bool
    {
        $attempts = ((int) Cache::get($attemptKey, 0)) + 1;
        Cache::put($attemptKey, $attempts, now()->addMinutes(self::EXPIRE_MINUTES));

        if ($attempts >= self::MAX_OTP_ATTEMPTS) {
            DB::table('password_reset_tokens')->whereRaw('LOWER(email) = ?', [$email])->delete();
            Cache::forget($attemptKey);

            return true;
        }

        return false;
    }

    private function attemptCacheKey(string $email): string
    {
        return 'password_otp_attempts:' . sha1($email);
    }
}
