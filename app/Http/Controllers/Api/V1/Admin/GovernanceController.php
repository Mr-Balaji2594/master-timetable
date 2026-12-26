<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\DeviceToken;
use App\Models\Employee;
use App\Models\LoginAttempt;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class GovernanceController extends Controller
{
    public function auditLogs(): JsonResponse
    {
        $items = AuditLog::query()
            ->orderByDesc('id')
            ->limit(80)
            ->get(['id', 'emp_id', 'action', 'details', 'ip_address'])
            ->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function loginAttempts(): JsonResponse
    {
        $items = LoginAttempt::query()
            ->orderByDesc('attempted_at')
            ->limit(80)
            ->get(['id', 'emp_id', 'ip_address', 'success', 'attempted_at'])
            ->map(fn (LoginAttempt $a) => [
                'id' => $a->id,
                'emp_id' => $a->emp_id,
                'ip_address' => $a->ip_address,
                'success' => (bool) $a->success,
                'attempted_at' => $a->attempted_at?->toIso8601String(),
            ])
            ->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function systemHealth(): JsonResponse
    {
        $dbOk = true;
        try {
            DB::select('SELECT 1');
        } catch (\Throwable) {
            $dbOk = false;
        }

        $registeredDevices = 0;
        try {
            if (Schema::hasTable('device_tokens')) {
                $registeredDevices = DeviceToken::count();
            }
        } catch (\Throwable) {
            $registeredDevices = 0;
        }

        return response()->json([
            'success' => true,
            'data' => [
                'app_env' => app()->environment(),
                'php_version' => PHP_VERSION,
                'laravel_version' => app()->version(),
                'database_ok' => $dbOk,
                'maintenance_mode' => (bool) setting('maintenance_mode_enabled', false),
                'totp_enabled' => (bool) setting('totp_enabled', false),
                'active_employees' => Employee::where('is_active', true)->count(),
                'inactive_employees' => Employee::where('is_active', false)->count(),
                'registered_devices' => $registeredDevices,
                'checked_at' => now()->toIso8601String(),
            ],
        ]);
    }
}
