<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Rules\StrongPassword;
use App\Services\AbacService;
use App\Services\NotificationService;
use App\Services\ReferenceCache;
use App\Services\SettingsService;
use App\Services\TotpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    private const TOTP_CHALLENGE_TTL_SECONDS = 300;
    private const TOTP_MAX_ATTEMPTS = 5;

    public function departments(): JsonResponse
    {
        $departments = array_map(
            fn ($d) => ['id' => $d['id'], 'name' => $d['name']],
            ReferenceCache::departments()
        );

        return response()->json([
            'success' => true,
            'data' => $departments,
        ]);
    }

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'emp_id' => 'required|string|max:100',
            'department_id' => 'required|integer|exists:departments,id',
            'password' => 'required|string',
            'device_name' => 'nullable|string|max:120',
        ]);

        // Check is_active FIRST so deactivated accounts never count toward lockout.
        $employee = Employee::where('emp_id', $credentials['emp_id'])
            ->where('department_id', $credentials['department_id'])
            ->first();

        if ($employee && $employee->is_active === false) {
            audit_log('login_blocked', "Blocked mobile login for deactivated employee {$credentials['emp_id']}");

            return response()->json([
                'success' => false,
                'code' => 'account_deactivated',
                'message' => 'Your account has been deactivated. Please contact the administrator.',
            ], 403);
        }

        if (setting('maintenance_mode_enabled', false) && ! $employee?->isAdmin()) {
            $msg = (string) setting('maintenance_mode_message', 'System is currently under maintenance. Please try again later.');
            audit_log('login_blocked_maintenance', "Blocked mobile login during maintenance for employee {$credentials['emp_id']}");

            return response()->json([
                'success' => false,
                'code' => 'maintenance_mode',
                'message' => $msg !== '' ? $msg : 'System is currently under maintenance. Please try again later.',
            ], 503);
        }

        if (! check_login_attempts($credentials['emp_id'])) {
            $minutes = (int) ceil(login_lockout_remaining_seconds($credentials['emp_id']) / 60);
            audit_log('login_locked', "Mobile login lockout triggered for employee {$credentials['emp_id']}");

            return response()->json([
                'success' => false,
                'code' => 'account_locked',
                'message' => "Too many failed attempts. Please try again after {$minutes} minute(s).",
            ], 429);
        }

        if (! $employee || ! Hash::check($credentials['password'], $employee->password)) {
            record_login_attempt($credentials['emp_id'], false);

            $remaining = max_failed_login_attempts() - failed_login_attempts_in_window($credentials['emp_id'], $request->ip());
            $hint = $remaining > 0
                ? " You have {$remaining} attempt(s) remaining before your account is locked."
                : '';

            return response()->json([
                'success' => false,
                'code' => 'invalid_credentials',
                'message' => 'Invalid Employee ID, Department, or Password.' . $hint,
            ], 401);
        }

        $deviceName = $credentials['device_name'] ?? 'Master-Timetable Mobile';

        if (setting('totp_enabled', false) && $employee->hasTotpConfigured()) {
            $challengeToken = Str::random(64);
            Cache::put(
                $this->totpCacheKey($challengeToken),
                [
                    'employee_id' => $employee->id,
                    'device_name' => $deviceName,
                    'attempts' => 0,
                ],
                self::TOTP_CHALLENGE_TTL_SECONDS
            );

            return response()->json([
                'success' => true,
                'requires_totp' => true,
                'challenge_token' => $challengeToken,
                'expires_in' => self::TOTP_CHALLENGE_TTL_SECONDS,
                'employee' => [
                    'emp_id' => $employee->emp_id,
                    'name' => $employee->name,
                ],
            ]);
        }

        record_login_attempt($employee->emp_id, true);
        audit_log('login', "User {$employee->emp_id} logged in (mobile)");

        return $this->issueTokenResponse($employee, $deviceName);
    }

    public function verifyTotp(Request $request, TotpService $totp): JsonResponse
    {
        $data = $request->validate([
            'challenge_token' => 'required|string|size:64',
            'code' => 'required|string|max:12',
        ]);

        $cacheKey = $this->totpCacheKey($data['challenge_token']);
        $pending = Cache::get($cacheKey);

        if (! is_array($pending) || empty($pending['employee_id'])) {
            return response()->json([
                'success' => false,
                'code' => 'challenge_expired',
                'message' => 'Verification session expired. Please sign in again.',
            ], 401);
        }

        $employee = Employee::find($pending['employee_id']);
        if (! $employee || ! $employee->is_active) {
            Cache::forget($cacheKey);

            return response()->json([
                'success' => false,
                'code' => 'account_deactivated',
                'message' => 'Your account is no longer active. Please contact the administrator.',
            ], 403);
        }

        $secret = $employee->safeTotpSecret();
        if ($secret === null || ! $totp->verifyCode($secret, $data['code'])) {
            $attempts = ((int) ($pending['attempts'] ?? 0)) + 1;
            audit_log('totp_failed', "Invalid mobile TOTP code for user {$employee->emp_id} (attempt {$attempts})");

            if ($attempts >= self::TOTP_MAX_ATTEMPTS) {
                Cache::forget($cacheKey);

                return response()->json([
                    'success' => false,
                    'code' => 'totp_max_attempts',
                    'message' => 'Too many invalid authenticator attempts. Please sign in again.',
                ], 429);
            }

            $pending['attempts'] = $attempts;
            Cache::put($cacheKey, $pending, self::TOTP_CHALLENGE_TTL_SECONDS);

            return response()->json([
                'success' => false,
                'code' => 'invalid_totp',
                'message' => 'Invalid authenticator code. Please try again.',
            ], 422);
        }

        Cache::forget($cacheKey);
        record_login_attempt($employee->emp_id, true);
        audit_log('login', "User {$employee->emp_id} logged in (mobile TOTP verified)");

        return $this->issueTokenResponse($employee, (string) ($pending['device_name'] ?? 'Master-Timetable Mobile'));
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->bootstrapPayload($request->user()),
        ]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'email' => 'nullable|email|max:150',
            'phone' => 'nullable|string|max:30',
            'bio' => 'nullable|string|max:500',
        ]);

        $user->update($data);
        audit_log('profile_update_mobile', "Updated mobile profile for {$user->emp_id}");

        return response()->json([
            'success' => true,
            'message' => 'Profile updated.',
            'data' => $this->bootstrapPayload($user->fresh()),
        ]);
    }

    public function changePassword(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'current_password' => 'required|string',
            'new_password' => ['required', 'string', 'confirmed', 'different:current_password', new StrongPassword],
            'revoke_other_tokens' => 'nullable|boolean',
        ]);

        if (! Hash::check($data['current_password'], $user->password)) {
            return response()->json([
                'success' => false,
                'code' => 'invalid_current_password',
                'message' => 'Current password is incorrect.',
            ], 422);
        }

        $user->forceFill([
            'password' => Hash::make($data['new_password']),
            'must_change_password' => false,
            'remember_token' => null,
        ])->save();

        if ($request->boolean('revoke_other_tokens', true)) {
            $currentId = $user->currentAccessToken()?->id;
            $user->tokens()
                ->when($currentId, fn ($q) => $q->where('id', '!=', $currentId))
                ->delete();
        }

        audit_log('password_change', "Password changed (mobile) for user: {$user->emp_id}");

        return response()->json([
            'success' => true,
            'message' => 'Password changed successfully.',
            'data' => $this->bootstrapPayload($user->fresh()),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        audit_log('logout', 'User ' . ($user?->emp_id ?? 'unknown') . ' logged out (mobile)');
        $user?->currentAccessToken()?->delete();

        return response()->json([
            'success' => true,
            'message' => 'Logged out successfully.',
        ]);
    }

    private function issueTokenResponse(Employee $employee, string $deviceName): JsonResponse
    {
        // Enforce a cap of 5 concurrent active tokens per employee (prune oldest).
        $excessTokenIds = $employee->tokens()
            ->orderByDesc('id')
            ->skip(4)
            ->take(50)
            ->pluck('id');
        if ($excessTokenIds->isNotEmpty()) {
            $employee->tokens()->whereIn('id', $excessTokenIds)->delete();
        }

        $expiresMinutes = max(60, (int) config('sanctum.expiration', 43200));
        $expiresAt = now()->addMinutes($expiresMinutes);
        $token = $employee->createToken($deviceName, ['*'], $expiresAt)->plainTextToken;

        return response()->json([
            'success' => true,
            'requires_totp' => false,
            'token' => $token,
            'token_type' => 'Bearer',
            'expires_at' => $expiresAt->toIso8601String(),
            'data' => $this->bootstrapPayload($employee),
        ]);
    }

    private function bootstrapPayload(Employee $employee): array
    {
        $employee->loadMissing('department:id,name');

        return [
            'user' => array_merge(
                $employee->only([
                    'id',
                    'emp_id',
                    'name',
                    'designation',
                    'role',
                    'department_id',
                    'email',
                    'phone',
                    'is_active',
                    'must_change_password',
                    'photo_path',
                ]),
                [
                    'department_name' => $employee->department?->name,
                    'managed_department_ids' => $employee->managedDepartmentIds(),
                    'acts_as_hod' => $employee->actsAsHOD(),
                    'is_management' => $employee->isManagement(),
                    'is_admin' => $employee->isAdmin(),
                    'has_totp' => $employee->hasTotpConfigured(),
                ]
            ),
            'permissions' => AbacService::permissionsFor($employee),
            'settings' => app(SettingsService::class)->frontend(),
            'unread_notifications_count' => NotificationService::unreadCount((int) $employee->id),
        ];
    }

    private function totpCacheKey(string $challengeToken): string
    {
        return 'mobile.totp_challenge.' . hash('sha256', $challengeToken);
    }
}
