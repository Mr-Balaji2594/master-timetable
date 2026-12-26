<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\DeviceToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DeviceTokenController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'token' => 'required|string|max:255',
            'platform' => 'required|in:ios,android,web',
            'device_name' => 'nullable|string|max:120',
        ]);

        $record = DeviceToken::updateOrCreate(
            ['token' => $data['token']],
            [
                'employee_id' => $user->id,
                'platform' => $data['platform'],
                'device_name' => $data['device_name'] ?? null,
                'last_used_at' => now(),
            ]
        );

        return response()->json([
            'success' => true,
            'message' => 'Device registered for push notifications.',
            'data' => [
                'id' => $record->id,
                'platform' => $record->platform,
            ],
        ]);
    }

    public function destroy(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'token' => 'required|string|max:255',
        ]);

        DeviceToken::where('employee_id', $user->id)
            ->where('token', $data['token'])
            ->delete();

        return response()->json([
            'success' => true,
            'message' => 'Device unregistered.',
        ]);
    }
}
