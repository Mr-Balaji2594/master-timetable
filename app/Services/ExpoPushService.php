<?php

namespace App\Services;

use App\Models\DeviceToken;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Outbound Expo Push Notification sender (FCM / APNs via Expo Push API).
 * Compatible with shared cPanel hosting: pure stateless HTTPS requests,
 * no persistent WebSocket or queue daemon required.
 */
class ExpoPushService
{
    private const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

    /**
     * @param  list<int>  $employeeIds
     * @param  array<string, mixed>  $data
     */
    public function sendToEmployees(array $employeeIds, string $title, string $body, array $data = []): int
    {
        if (empty($employeeIds)) {
            return 0;
        }

        $tokens = DeviceToken::query()
            ->whereIn('employee_id', $employeeIds)
            ->pluck('token')
            ->filter(fn ($t) => is_string($t) && $t !== '')
            ->values()
            ->all();

        return $this->sendToTokens($tokens, $title, $body, $data);
    }

    /**
     * @param  list<string>  $tokens
     * @param  array<string, mixed>  $data
     */
    public function sendToTokens(array $tokens, string $title, string $body, array $data = []): int
    {
        if (empty($tokens)) {
            return 0;
        }

        $sent = 0;

        foreach (array_chunk($tokens, 100) as $chunk) {
            $messages = array_map(fn (string $token) => [
                'to' => $token,
                'sound' => 'default',
                'title' => $title,
                'body' => $body,
                'data' => $data,
            ], $chunk);

            try {
                $response = Http::timeout(10)
                    ->acceptJson()
                    ->post(self::EXPO_PUSH_URL, $messages);

                if (! $response->successful()) {
                    Log::warning('Expo push request failed', ['status' => $response->status()]);
                    continue;
                }

                $tickets = $response->json('data', []);
                foreach ($tickets as $idx => $ticket) {
                    if (($ticket['status'] ?? null) === 'ok') {
                        $sent++;
                    } elseif (($ticket['details']['error'] ?? null) === 'DeviceNotRegistered' && isset($chunk[$idx])) {
                        DeviceToken::where('token', $chunk[$idx])->delete();
                    }
                }
            } catch (\Throwable $e) {
                Log::warning('Expo push exception: ' . $e->getMessage());
            }
        }

        return $sent;
    }
}
