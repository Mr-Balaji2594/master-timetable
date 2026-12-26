<?php

namespace App\Http\Controllers;

use App\Models\UserNotification;
use App\Services\NotificationService;
use Illuminate\Support\Facades\Auth;

class NotificationController extends Controller
{
    public function index()
    {
        $user = Auth::user();
        if (! $user) {
            abort(401);
        }

        $items = [];
        $unread = 0;

        try {
            $items = UserNotification::where('employee_id', $user->id)
                ->orderByDesc('created_at')
                ->limit(25)
                ->get(['id', 'type', 'title', 'message', 'href', 'read_at', 'created_at'])
                ->map(fn ($n) => [
                    'id' => (int) $n->id,
                    'type' => $n->type,
                    'title' => $n->title,
                    'message' => $n->message,
                    'href' => $n->href,
                    'is_read' => $n->read_at !== null,
                    'created_at' => $n->created_at?->diffForHumans() ?? '',
                ])
                ->all();

            $unread = NotificationService::unreadCount((int) $user->id);
        } catch (\Throwable) {
            // Table may not be migrated yet in an environment.
        }

        return response()->json([
            'notifications' => $items,
            'unread_count' => $unread,
        ]);
    }

    public function markRead(UserNotification $notification)
    {
        $user = Auth::user();
        if (! $user || (int) $notification->employee_id !== (int) $user->id) {
            abort(403);
        }

        if ($notification->read_at === null) {
            $notification->update(['read_at' => now()]);
            NotificationService::forgetUnread((int) $user->id);
        }

        return response()->json([
            'ok' => true,
            'unread_count' => NotificationService::unreadCount((int) $user->id),
        ]);
    }

    public function markAllRead()
    {
        $user = Auth::user();
        if (! $user) {
            abort(401);
        }

        UserNotification::where('employee_id', $user->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        NotificationService::forgetUnread((int) $user->id);

        return response()->json([
            'ok' => true,
            'unread_count' => 0,
        ]);
    }
}
