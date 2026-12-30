<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\Notice;
use App\Models\NoticeRead;
use App\Services\AttachmentService;
use App\Services\NotificationService;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class NoticeController extends Controller
{
    private function isGlobalPublisher(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin());
    }

    private function canPublish(): bool
    {
        $user = Auth::user();

        return $user && ($this->isGlobalPublisher() || $user->actsAsHOD());
    }

    private function canManageNotice(Notice $notice): bool
    {
        $user = Auth::user();
        if (! $user) {
            return false;
        }

        return $user->isAdmin() || $user->isPrincipal() || (int) $notice->created_by === (int) $user->id;
    }

    private function isVisibleToUser(Notice $notice, $user): bool
    {
        if ($this->isGlobalPublisher() || (int) $notice->created_by === (int) $user->id) {
            return true;
        }

        if ($notice->expires_at && $notice->expires_at->lt(now()->startOfDay())) {
            return false;
        }

        if ($notice->target_role && $notice->target_role !== $user->role) {
            return false;
        }

        if ($notice->target_department_id) {
            $deptIds = $user->isHOD() ? $user->managedDepartmentIds() : array_filter([(int) $user->department_id]);
            if (! in_array((int) $notice->target_department_id, $deptIds, true)) {
                return false;
            }
        }

        return true;
    }

    public function index()
    {
        $user = Auth::user();
        $isGlobal = $this->isGlobalPublisher();
        $canPub = $this->canPublish();
        $showExpired = $isGlobal && request('show_expired') === '1';

        $query = Notice::query()
            ->with(['creator:id,name,role', 'department:id,name'])
            ->withCount('reads')
            ->orderByDesc('is_pinned')
            ->orderByDesc('created_at');

        if (! $isGlobal) {
            $today = now()->toDateString();
            $deptIds = $user->actsAsHOD() ? $user->managedDepartmentIds() : array_filter([(int) $user->department_id]);
            $query->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>=', $today))
                ->where(function ($q) use ($user, $deptIds) {
                    $q->where('created_by', (int) $user->id)
                        ->orWhere(function ($q2) use ($user, $deptIds) {
                            $q2->where(fn ($r) => $r->whereNull('target_role')->orWhere('target_role', $user->role))
                                ->where(function ($d) use ($deptIds) {
                                    $d->whereNull('target_department_id');
                                    if ($deptIds !== []) {
                                        $d->orWhereIn('target_department_id', $deptIds);
                                    }
                                });
                        });
                });
        } elseif (! $showExpired) {
            $today = now()->toDateString();
            $query->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>=', $today));
        }

        $notices = $query->limit(200)->get();
        $readIds = NoticeRead::where('employee_id', $user->id)
            ->whereIn('notice_id', $notices->pluck('id')->all())
            ->pluck('notice_id')
            ->all();
        $readMap = array_flip($readIds);

        $rows = $notices->map(fn ($n) => [
            'id' => (int) $n->id,
            'title' => $n->title,
            'body' => $n->body,
            'category' => $n->category,
            'priority' => $n->priority,
            'target_role' => $n->target_role,
            'target_department_id' => $n->target_department_id,
            'department_name' => $n->department?->name,
            'is_pinned' => (bool) $n->is_pinned,
            'expires_at' => $n->expires_at?->toDateString(),
            'is_expired' => $n->expires_at ? $n->expires_at->lt(now()->startOfDay()) : false,
            'has_attachment' => ! empty($n->attachment_path),
            'attachment_name' => $n->attachment_name,
            'created_by' => $n->created_by,
            'creator_name' => $n->creator?->name ?? 'System',
            'created_at' => $n->created_at?->format('d/m/Y h:i A'),
            'is_read' => isset($readMap[$n->id]),
            'reads_count' => (int) ($n->reads_count ?? 0),
            'can_manage' => $this->canManageNotice($n),
        ])->values();

        $unreadCount = $rows->where('is_read', false)->count();
        $managedDeptIds = $user->actsAsHOD() && ! $isGlobal ? $user->managedDepartmentIds() : null;
        $departments = collect(ReferenceCache::departments())
            ->when($managedDeptIds !== null, fn ($c) => $c->filter(fn ($d) => in_array((int) $d['id'], $managedDeptIds, true)))
            ->map(fn ($d) => ['id' => $d['id'], 'name' => $d['name']])
            ->values();
        $roles = collect(Employee::configuredRoles())
            ->filter(fn ($r) => ($r['enabled'] ?? true) && ($r['key'] ?? '') !== 'super_admin')
            ->map(fn ($r) => ['key' => $r['key'], 'label' => $r['label']])
            ->values();

        return Inertia::render('Notices/Index', [
            'notices' => $rows,
            'unreadCount' => $unreadCount,
            'showExpired' => $showExpired,
            'departments' => $departments,
            'roles' => $roles,
            'canPublish' => $canPub,
        ]);
    }

    public function store()
    {
        if (! $this->canPublish()) {
            abort(403, 'Only Admin, Principal, Vice Principal, Office Admin, or HOD can publish notices.');
        }

        $user = Auth::user();
        $validRoles = array_keys(Employee::allRoleLevels());
        $data = request()->validate([
            'title' => ['required', 'string', 'max:200'],
            'body' => ['required', 'string', 'max:10000'],
            'category' => ['required', 'in:general,academic,exam,hr,urgent'],
            'priority' => ['required', 'in:normal,important,urgent'],
            'target_role' => ['nullable', 'string', 'max:40', Rule::in($validRoles)],
            'target_department_id' => ['nullable', 'integer', 'exists:departments,id'],
            'is_pinned' => ['nullable', 'boolean'],
            'expires_at' => ['nullable', 'date'],
            'send_notification' => ['nullable', 'boolean'],
            'attachment' => AttachmentService::validationRule(),
        ]);

        $targetDeptId = ! empty($data['target_department_id']) ? (int) $data['target_department_id'] : null;
        if (! $this->isGlobalPublisher()) {
            $managed = $user->managedDepartmentIds();
            if ($targetDeptId === null) {
                $targetDeptId = $managed[0] ?? null;
            }
            if ($targetDeptId === null || ! in_array($targetDeptId, $managed, true)) {
                abort(403, 'HODs can only publish notices for their own department.');
            }
        }

        $attachment = ['path' => null, 'name' => null];
        if (setting('field_notice_attachment_enabled', true) && request()->hasFile('attachment')) {
            $attachment = AttachmentService::store(request()->file('attachment'), 'notice-attachments');
        }

        $notice = Notice::create([
            'title' => trim($data['title']),
            'body' => trim($data['body']),
            'category' => $data['category'],
            'priority' => $data['priority'],
            'target_role' => ! empty($data['target_role']) ? $data['target_role'] : null,
            'target_department_id' => $targetDeptId,
            'is_pinned' => ! empty($data['is_pinned']),
            'expires_at' => ! empty($data['expires_at']) ? $data['expires_at'] : null,
            'attachment_path' => $attachment['path'],
            'attachment_name' => $attachment['name'],
            'created_by' => (int) Auth::id(),
        ]);

        // Mark creator as already read.
        NoticeRead::firstOrCreate(
            ['notice_id' => $notice->id, 'employee_id' => (int) Auth::id()],
            ['read_at' => now()]
        );

        if (! empty($data['send_notification'])) {
            $recipients = Employee::query()
                ->where('is_active', true)
                ->where('id', '!=', Auth::id())
                ->when($notice->target_role, fn ($q) => $q->where('role', $notice->target_role))
                ->when($notice->target_department_id, fn ($q) => $q->where('department_id', $notice->target_department_id))
                ->pluck('id')
                ->all();

            $notifType = $notice->priority === 'urgent' ? 'danger' : ($notice->priority === 'important' ? 'warning' : 'info');
            NotificationService::notifyMany(
                $recipients,
                "Circular: {$notice->title}",
                mb_substr(strip_tags($notice->body), 0, 200),
                $notifType,
                '/notices'
            );
        }

        audit_log('notice_create', "Published notice #{$notice->id}: {$notice->title}");

        return redirect()->back()->with('success', 'Notice published successfully.');
    }

    public function update(Notice $notice)
    {
        if (! $this->canManageNotice($notice)) {
            abort(403, 'Unauthorized');
        }

        $validRoles = array_keys(Employee::allRoleLevels());
        $data = request()->validate([
            'title' => ['required', 'string', 'max:200'],
            'body' => ['required', 'string', 'max:10000'],
            'category' => ['required', 'in:general,academic,exam,hr,urgent'],
            'priority' => ['required', 'in:normal,important,urgent'],
            'target_role' => ['nullable', 'string', 'max:40', Rule::in($validRoles)],
            'target_department_id' => ['nullable', 'integer', 'exists:departments,id'],
            'is_pinned' => ['nullable', 'boolean'],
            'expires_at' => ['nullable', 'date'],
            'attachment' => AttachmentService::validationRule(),
        ]);

        $targetDeptId = ! empty($data['target_department_id']) ? (int) $data['target_department_id'] : null;
        if (! $this->isGlobalPublisher()) {
            $managed = Auth::user()->managedDepartmentIds();
            if ($targetDeptId === null) {
                $targetDeptId = $managed[0] ?? null;
            }
            if ($targetDeptId === null || ! in_array($targetDeptId, $managed, true)) {
                abort(403, 'HODs can only publish notices for their own department.');
            }
        }

        $update = [
            'title' => trim($data['title']),
            'body' => trim($data['body']),
            'category' => $data['category'],
            'priority' => $data['priority'],
            'target_role' => ! empty($data['target_role']) ? $data['target_role'] : null,
            'target_department_id' => $targetDeptId,
            'is_pinned' => ! empty($data['is_pinned']),
            'expires_at' => ! empty($data['expires_at']) ? $data['expires_at'] : null,
        ];

        if (setting('field_notice_attachment_enabled', true) && request()->hasFile('attachment')) {
            $stored = AttachmentService::store(request()->file('attachment'), 'notice-attachments');
            if ($notice->attachment_path) {
                AttachmentService::delete($notice->attachment_path);
            }
            $update['attachment_path'] = $stored['path'];
            $update['attachment_name'] = $stored['name'];
        }

        $notice->update($update);
        audit_log('notice_update', "Updated notice #{$notice->id}: {$notice->title}");

        return redirect()->back()->with('success', 'Notice updated successfully.');
    }

    public function markRead(Notice $notice)
    {
        $user = Auth::user();
        if (! $this->isVisibleToUser($notice, $user)) {
            abort(403, 'Unauthorized');
        }

        NoticeRead::firstOrCreate(
            ['notice_id' => $notice->id, 'employee_id' => (int) $user->id],
            ['read_at' => now()]
        );

        return redirect()->back();
    }

    public function togglePin(Notice $notice)
    {
        $user = Auth::user();
        if (! $user || (! $user->isAdmin() && ! $user->isPrincipal() && ! $user->isVicePrincipal())) {
            abort(403, 'Unauthorized');
        }

        $notice->update(['is_pinned' => ! $notice->is_pinned]);
        audit_log('notice_pin_toggle', "Toggled pin on notice #{$notice->id}");

        return redirect()->back()->with('success', $notice->is_pinned ? 'Notice pinned to top.' : 'Notice unpinned.');
    }

    public function readers(Notice $notice)
    {
        if (! $this->canPublish() && (int) $notice->created_by !== (int) Auth::id()) {
            abort(403, 'Unauthorized');
        }

        $readModels = NoticeRead::with(['employee:id,emp_id,name,role,department_id', 'employee.department:id,name'])
            ->where('notice_id', $notice->id)
            ->orderByDesc('read_at')
            ->get();

        $readEmpIds = $readModels->pluck('employee_id')->filter()->map(fn ($id) => (int) $id)->unique()->all();

        $reads = $readModels->map(fn ($r) => [
            'emp_id' => $r->employee?->emp_id,
            'name' => $r->employee?->name,
            'role' => $r->employee?->role,
            'department' => $r->employee?->department?->name ?? '—',
            'read_at' => $r->read_at?->format('d/m/Y h:i A'),
        ])->values();

        $unread = Employee::query()
            ->with('department:id,name')
            ->where('is_active', true)
            ->when($notice->target_role, fn ($q) => $q->where('role', $notice->target_role))
            ->when($notice->target_department_id, fn ($q) => $q->where('department_id', $notice->target_department_id))
            ->when($readEmpIds !== [], fn ($q) => $q->whereNotIn('id', $readEmpIds))
            ->orderBy('department_id')
            ->orderBy('name')
            ->get(['id', 'emp_id', 'name', 'role', 'department_id'])
            ->map(fn ($e) => [
                'emp_id' => $e->emp_id,
                'name' => $e->name,
                'role' => $e->role,
                'department' => $e->department?->name ?? '—',
            ])->values();

        return response()->json([
            'readers' => $reads,
            'unread' => $unread,
            'summary' => [
                'total' => $reads->count() + $unread->count(),
                'read' => $reads->count(),
                'unread' => $unread->count(),
            ],
        ]);
    }

    public function attachment(Notice $notice)
    {
        if (! $this->isVisibleToUser($notice, Auth::user())) {
            abort(403, 'Unauthorized');
        }

        return AttachmentService::serve($notice->attachment_path, $notice->attachment_name);
    }

    public function destroy(Notice $notice)
    {
        if (! $this->canManageNotice($notice)) {
            abort(403, 'Unauthorized');
        }

        $title = $notice->title;
        if ($notice->attachment_path) {
            AttachmentService::delete($notice->attachment_path);
        }
        $notice->delete();
        audit_log('notice_delete', "Deleted notice #{$notice->id}: {$title}");

        return redirect()->back()->with('success', 'Notice deleted.');
    }
}
