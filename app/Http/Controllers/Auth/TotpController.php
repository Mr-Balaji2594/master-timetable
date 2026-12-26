<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Services\TotpService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Inertia\Inertia;

class TotpController extends Controller
{
    private const PENDING_TTL_SECONDS = 300;
    public function showSetup(Request $request, TotpService $totp)
    {
        $employee = $this->pendingEmployee($request);
        if (! $employee) {
            return redirect()->route('login');
        }

        if ($employee->hasTotpConfigured()) {
            return redirect()->route('totp.challenge');
        }

        $secret = $employee->safeTotpSecret();
        if ($secret === null) {
            $secret = $totp->generateSecret();
            $employee->totp_secret = $secret;
            $employee->save();
        }

        $issuer = (string) setting('institution_name', config('app.name', 'Master Timetable'));
        $accountName = $employee->emp_id . ($employee->name ? " ({$employee->name})" : '');

        return Inertia::render('Auth/TotpSetup', [
            'empId' => $employee->emp_id,
            'employeeName' => $employee->name,
            'secret' => $secret,
            'otpauthUri' => $totp->getOtpAuthUri($issuer, $accountName, $secret),
            'institution' => $issuer,
        ]);
    }

    public function confirmSetup(Request $request, TotpService $totp)
    {
        $employee = $this->pendingEmployee($request);
        if (! $employee) {
            return redirect()->route('login');
        }

        $data = $request->validate([
            'code' => 'required|string',
        ]);

        $secret = $employee->safeTotpSecret();
        if ($secret === null || ! $totp->verifyCode($secret, $data['code'])) {
            return back()->withErrors([
                'code' => 'Invalid authenticator code. Please check the 6-digit code and try again.',
            ]);
        }

        $employee->totp_confirmed_at = now();
        $employee->save();

        audit_log('totp_setup', "User {$employee->emp_id} configured TOTP authentication");

        return $this->completeLogin($request, $employee);
    }

    public function showChallenge(Request $request)
    {
        $employee = $this->pendingEmployee($request);
        if (! $employee) {
            return redirect()->route('login');
        }

        if (! $employee->hasTotpConfigured()) {
            return redirect()->route('totp.setup');
        }

        return Inertia::render('Auth/TotpChallenge', [
            'empId' => $employee->emp_id,
            'employeeName' => $employee->name,
        ]);
    }

    public function verifyChallenge(Request $request, TotpService $totp)
    {
        $employee = $this->pendingEmployee($request);
        if (! $employee) {
            return redirect()->route('login');
        }

        $data = $request->validate([
            'code' => 'required|string|max:12',
        ]);

        $secret = $employee->safeTotpSecret();
        if ($secret === null || ! $totp->verifyCode($secret, $data['code'])) {
            $attempts = (int) $request->session()->get('totp_failed_attempts', 0) + 1;
            $request->session()->put('totp_failed_attempts', $attempts);
            audit_log('totp_failed', "Invalid TOTP code entered for user {$employee->emp_id} (attempt {$attempts})");

            if ($attempts >= 5) {
                $request->session()->forget(['totp_pending_user_id', 'totp_pending_remember', 'totp_pending_at', 'totp_failed_attempts']);

                return redirect()->route('login')->withErrors([
                    'emp_id' => 'Too many invalid authenticator attempts. Please sign in again.',
                ]);
            }

            return back()->withErrors([
                'code' => 'Invalid authenticator code. Please try again.',
            ]);
        }

        return $this->completeLogin($request, $employee);
    }

    public function cancel(Request $request)
    {
        $request->session()->forget(['totp_pending_user_id', 'totp_pending_remember', 'totp_pending_at', 'totp_failed_attempts']);

        return redirect()->route('login');
    }

    public function prepareProfileSetup(TotpService $totp)
    {
        $user = Auth::user();
        if (! $user || ! setting('totp_enabled', false)) {
            abort(403, 'TOTP is not enabled.');
        }

        $secret = $user->safeTotpSecret();
        if ($secret === null) {
            $secret = $totp->generateSecret();
            $user->totp_secret = $secret;
            $user->save();
        }

        $issuer = (string) setting('institution_name', config('app.name', 'Master Timetable'));
        $accountName = $user->emp_id . ($user->name ? " ({$user->name})" : '');

        return response()->json([
            'secret' => $secret,
            'otpauthUri' => $totp->getOtpAuthUri($issuer, $accountName, $secret),
        ]);
    }

    public function enableFromProfile(Request $request, TotpService $totp)
    {
        $user = Auth::user();
        if (! $user || ! setting('totp_enabled', false)) {
            abort(403, 'TOTP is not enabled.');
        }

        $data = $request->validate([
            'code' => 'required|string|max:12',
        ]);

        $secret = $user->safeTotpSecret();
        if ($secret === null || ! $totp->verifyCode($secret, $data['code'])) {
            return back()->withErrors([
                'totp_code' => 'Invalid authenticator code. Please check the 6-digit code and try again.',
            ]);
        }

        $user->totp_confirmed_at = now();
        $user->save();

        audit_log('totp_enable', "User {$user->emp_id} enabled TOTP authentication");

        return redirect()->back()->with('success', 'Two-factor authentication (TOTP) enabled.');
    }

    public function disableFromProfile(Request $request)
    {
        $user = Auth::user();
        if (! $user) {
            abort(403);
        }

        $data = $request->validate([
            'current_password' => 'required|string',
        ]);

        if (! Hash::check($data['current_password'], $user->password)) {
            return redirect()->back()->withErrors([
                'totp_password' => 'Current password is incorrect. Two-factor authentication remains enabled.',
            ])->with('error', 'Current password is incorrect. Two-factor authentication remains enabled.');
        }

        $user->totp_secret = null;
        $user->totp_confirmed_at = null;
        $user->save();

        audit_log('totp_disable', "User {$user->emp_id} disabled TOTP authentication");

        return redirect()->back()->with('success', 'Two-factor authentication (TOTP) disabled.');
    }

    private function pendingEmployee(Request $request): ?Employee
    {
        $userId = $request->session()->get('totp_pending_user_id');
        $pendingAt = (int) $request->session()->get('totp_pending_at', 0);
        if (! $userId || ($pendingAt > 0 && (now()->timestamp - $pendingAt) > self::PENDING_TTL_SECONDS)) {
            $request->session()->forget(['totp_pending_user_id', 'totp_pending_remember', 'totp_pending_at', 'totp_failed_attempts']);

            return null;
        }

        $employee = Employee::find($userId);
        if (! $employee || ! $employee->is_active) {
            $request->session()->forget(['totp_pending_user_id', 'totp_pending_remember', 'totp_pending_at', 'totp_failed_attempts']);

            return null;
        }

        return $employee;
    }

    private function completeLogin(Request $request, Employee $employee)
    {
        $remember = (bool) $request->session()->pull('totp_pending_remember', false);
        $request->session()->forget(['totp_pending_user_id', 'totp_pending_at', 'totp_failed_attempts']);

        Auth::login($employee, $remember);
        $request->session()->regenerate();
        $request->session()->flash('show_login_alerts', true);

        record_login_attempt($employee->emp_id, true);
        audit_log('login', "User {$employee->emp_id} logged in (TOTP verified)");

        if ($employee->must_change_password) {
            return redirect()->route('change-password.index')
                ->with('error', 'You must change your password before continuing.');
        }

        return redirect()->intended(route('dashboard'));
    }
}
