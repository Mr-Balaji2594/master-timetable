<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Notice;
use App\Models\NoticeRead;
use App\Services\ExpoPushService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NoticeController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $today = now()->toDateString();

        $notices = Notice::query()
            ->with(['creator:id,name,role'])
            ->where(function ($q) use ($today) {
                $q->whereNull('expires_at')->orWhereDate('expires_at', '>=', $today);
            })
            ->where(function ($q) use ($user) {
                $q->whereNull('target_department_id')
                    ->orWhere('target_department_id', $user->department_id);
            })
            ->where(function ($q) use ($user) {
                $q->whereNull('target_role')
                    ->orWhere('target_role', 'all')
                    ->orWhere('target_role', $user->role);
            })
            ->orderByDesc('is_pinned')
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        $readMap = NoticeRead::where('employee_id', $user->id)
            ->whereIn('notice_id', $notices->pluck('id'))
            ->pluck('notice_id')
            ->flip();

        $data = $notices->map(fn (Notice $notice) => [
            'id' => $notice->id,
            'title' => $notice->title,
            'body' => $notice->body,
            'category' => $notice->category,
            'priority' => $notice->priority,
            'is_pinned' => (bool) $notice->is_pinned,
            'expires_at' => $notice->expires_at?->toDateString(),
            'created_by_name' => $notice->creator?->name,
            'created_at' => $notice->created_at?->toIso8601String(),
            'is_read' => $readMap->has($notice->id),
        ])->values();

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin())) {
            return response()->json(['success' => false, 'message' => 'Not authorized to post notices.'], 403);
        }

        $data = $request->validate([
            'title' => 'required|string|max:180',
            'body' => 'required|string|max:3000',
            'category' => 'nullable|string|max:50',
            'priority' => 'nullable|in:normal,high,urgent',
            'is_pinned' => 'nullable|boolean',
        ]);

        $notice = Notice::create([
            'title' => $data['title'],
            'body' => $data['body'],
            'category' => $data['category'] ?? 'general',
            'priority' => $data['priority'] ?? 'normal',
            'target_role' => 'all',
            'is_pinned' => $request->boolean('is_pinned', false),
            'created_by' => $user->id,
        ]);

        audit_log('notice_create_mobile', "Posted notice #{$notice->id}: {$notice->title}");

        if (in_array($notice->priority, ['high', 'urgent'], true)) {
            try {
                $targetIds = \App\Models\Employee::where('is_active', true)
                    ->where('id', '!=', $user->id)
                    ->pluck('id')
                    ->all();

                app(ExpoPushService::class)->sendToEmployees(
                    $targetIds,
                    strtoupper($notice->priority) . ': ' . $notice->title,
                    mb_strimwidth($notice->body, 0, 120, '...'),
                    ['type' => 'notice', 'notice_id' => $notice->id]
                );
            } catch (\Throwable) {
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'Notice posted.',
            'data' => ['id' => $notice->id],
        ], 201);
    }

    public function update(Request $request, Notice $notice): JsonResponse
    {
        $user = $request->user();
        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin())) {
            return response()->json(['success' => false, 'message' => 'Not authorized to edit notices.'], 403);
        }

        $data = $request->validate([
            'title' => 'required|string|max:180',
            'body' => 'required|string|max:3000',
            'priority' => 'nullable|in:normal,high,urgent',
            'is_pinned' => 'nullable|boolean',
        ]);

        $notice->update($data);
        audit_log('notice_update_mobile', "Updated notice #{$notice->id}");

        return response()->json(['success' => true, 'message' => 'Notice updated.']);
    }

    public function destroy(Request $request, Notice $notice): JsonResponse
    {
        $user = $request->user();
        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin())) {
            return response()->json(['success' => false, 'message' => 'Not authorized to delete notices.'], 403);
        }

        $notice->delete();
        audit_log('notice_delete_mobile', "Deleted notice #{$notice->id}");

        return response()->json(['success' => true, 'message' => 'Notice deleted.']);
    }

    public function markRead(Request $request, Notice $notice): JsonResponse
    {
        $user = $request->user();

        NoticeRead::firstOrCreate([
            'notice_id' => $notice->id,
            'employee_id' => $user->id,
        ], [
            'read_at' => now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Notice marked as read.',
        ]);
    }
}
