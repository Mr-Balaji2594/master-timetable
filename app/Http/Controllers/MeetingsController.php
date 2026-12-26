<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\Meeting;
use App\Models\MeetingActionItem;
use App\Services\AttachmentService;
use App\Services\NotificationService;
use App\Services\ReferenceCache;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class MeetingsController extends Controller
{
    public const MEETING_TYPES = [
        'department' => 'Department Meeting',
        'iqac' => 'IQAC Meeting',
        'bos' => 'Board of Studies (BoS)',
        'academic_council' => 'Academic Council',
        'staff_council' => 'Staff Council',
        'exam_cell' => 'Exam Cell',
        'committee' => 'Committee',
        'other' => 'Other',
    ];

    private function canManageAll(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin());
    }

    private function canManageMeeting(Meeting $meeting): bool
    {
        $user = Auth::user();
        if (! $user) {
            return false;
        }
        if ($this->canManageAll()) {
            return true;
        }
        if ($user->actsAsHOD()) {
            if ((int) $meeting->created_by === (int) $user->id) {
                return true;
            }
            if ($meeting->department_id !== null && $user->managesDepartment((int) $meeting->department_id)) {
                return true;
            }
        }

        return false;
    }

    private function canViewMeeting(Meeting $meeting, $user): bool
    {
        if ($this->canManageAll() || $meeting->department_id === null) {
            return true;
        }
        if ((int) $meeting->chairperson_id === (int) $user->id || (int) $meeting->created_by === (int) $user->id) {
            return true;
        }
        $attendees = array_map('intval', is_array($meeting->attendee_ids) ? $meeting->attendee_ids : []);
        if (in_array((int) $user->id, $attendees, true)) {
            return true;
        }
        if ($user->actsAsHOD() && $user->managesDepartment((int) $meeting->department_id)) {
            return true;
        }

        return (int) $user->department_id === (int) $meeting->department_id;
    }

    public function index()
    {
        $user = Auth::user();
        $typeFilter = (string) request('meeting_type', '');
        $deptFilter = (string) request('department_id', '');
        $statusFilter = (string) request('status', '');

        $query = Meeting::query()
            ->with([
                'department:id,name',
                'chairperson:id,emp_id,name',
                'creator:id,name',
                'actionItems.owner:id,emp_id,name',
            ])
            ->orderByDesc('meeting_date')
            ->orderByDesc('id');

        if ($typeFilter !== '' && array_key_exists($typeFilter, self::MEETING_TYPES)) {
            $query->where('meeting_type', $typeFilter);
        }
        if ($deptFilter === 'college') {
            $query->whereNull('department_id');
        } elseif ($deptFilter !== '' && ctype_digit($deptFilter)) {
            $query->where('department_id', (int) $deptFilter);
        }
        if (in_array($statusFilter, ['scheduled', 'completed', 'cancelled'], true)) {
            $query->where('status', $statusFilter);
        }

        $allMeetings = $query->limit(300)->get()
            ->filter(fn (Meeting $m) => $this->canViewMeeting($m, $user))
            ->values();

        $staffMap = collect(ReferenceCache::activeEmployees())
            ->keyBy(fn ($e) => (int) $e['id']);

        $meetings = $allMeetings->map(function (Meeting $m) use ($staffMap) {
            $attendeeIds = array_values(array_unique(array_map('intval', is_array($m->attendee_ids) ? $m->attendee_ids : [])));
            $attendeeNames = collect($attendeeIds)
                ->map(fn ($id) => $staffMap->get($id)['name'] ?? null)
                ->filter()
                ->values()
                ->all();

            return [
                'id' => (int) $m->id,
                'title' => $m->title,
                'meeting_type' => $m->meeting_type,
                'meeting_type_label' => self::MEETING_TYPES[$m->meeting_type] ?? $m->meeting_type,
                'department_id' => $m->department_id !== null ? (int) $m->department_id : null,
                'department_name' => $m->department?->name ?? 'College-Wide',
                'meeting_date' => $m->meeting_date?->toDateString(),
                'start_time' => $m->start_time ?? '',
                'end_time' => $m->end_time ?? '',
                'venue' => $m->venue ?? '',
                'chairperson_id' => $m->chairperson_id !== null ? (int) $m->chairperson_id : null,
                'chairperson_name' => $m->chairperson?->name ?? '—',
                'attendee_ids' => $attendeeIds,
                'attendee_names' => $attendeeNames,
                'agenda' => $m->agenda ?? '',
                'minutes' => $m->minutes ?? '',
                'has_attachment' => ! empty($m->attachment_path),
                'attachment_name' => $m->attachment_name,
                'status' => $m->status,
                'creator_name' => $m->creator?->name ?? '—',
                'can_manage' => $this->canManageMeeting($m),
                'action_items' => $m->actionItems->map(fn (MeetingActionItem $ai) => [
                    'id' => (int) $ai->id,
                    'task' => $ai->task,
                    'owner_id' => $ai->owner_id !== null ? (int) $ai->owner_id : null,
                    'owner_name' => $ai->owner?->name ?? 'Unassigned',
                    'due_date' => $ai->due_date?->toDateString(),
                    'status' => $ai->status,
                ])->values(),
            ];
        })->values();

        $totalActionItems = $meetings->sum(fn ($m) => count($m['action_items']));
        $openActionItems = $meetings->sum(fn ($m) => collect($m['action_items'])->whereIn('status', ['open', 'in_progress'])->count());
        $doneActionItems = $meetings->sum(fn ($m) => collect($m['action_items'])->where('status', 'done')->count());

        $departments = collect(ReferenceCache::departments())->map(fn ($d) => ['id' => (int) $d['id'], 'name' => $d['name']])->values();
        $employees = Employee::where('is_active', true)->where('role', '!=', 'admin')
            ->orderBy('name')
            ->get(['id', 'emp_id', 'name', 'department_id']);

        return Inertia::render('Meetings/Index', [
            'meetings' => $meetings,
            'stats' => [
                'total' => $meetings->count(),
                'completed' => $meetings->where('status', 'completed')->count(),
                'open_actions' => $openActionItems,
                'done_actions' => $doneActionItems,
                'total_actions' => $totalActionItems,
            ],
            'meetingTypes' => self::MEETING_TYPES,
            'departments' => $departments,
            'employees' => $employees,
            'filters' => [
                'meeting_type' => $typeFilter,
                'department_id' => $deptFilter,
                'status' => $statusFilter,
            ],
            'canCreate' => $this->canManageAll() || $user->actsAsHOD(),
        ]);
    }

    public function store()
    {
        $user = Auth::user();
        if (! $this->canManageAll() && ! $user->actsAsHOD()) {
            abort(403, 'Unauthorized');
        }

        $data = $this->validateMeeting();

        if (! $this->canManageAll() && ! empty($data['department_id']) && ! $user->managesDepartment((int) $data['department_id'])) {
            abort(403, 'You can only create meetings for your managed department(s).');
        }

        $attachment = ['path' => null, 'name' => null];
        if (request()->hasFile('attachment')) {
            $attachment = AttachmentService::store(request()->file('attachment'), 'meeting-minutes');
        }

        $attendeeIds = array_values(array_unique(array_map('intval', $data['attendee_ids'] ?? [])));

        $meeting = Meeting::create([
            'title' => trim($data['title']),
            'meeting_type' => $data['meeting_type'],
            'department_id' => ! empty($data['department_id']) ? (int) $data['department_id'] : null,
            'meeting_date' => $data['meeting_date'],
            'start_time' => $data['start_time'] ?? null,
            'end_time' => $data['end_time'] ?? null,
            'venue' => $data['venue'] ?? null,
            'chairperson_id' => ! empty($data['chairperson_id']) ? (int) $data['chairperson_id'] : null,
            'attendee_ids' => $attendeeIds,
            'agenda' => $data['agenda'] ?? null,
            'minutes' => $data['minutes'] ?? null,
            'attachment_path' => $attachment['path'],
            'attachment_name' => $attachment['name'],
            'status' => $data['status'] ?? 'completed',
            'created_by' => (int) $user->id,
        ]);

        if (! empty($data['notify_attendees']) && $attendeeIds !== []) {
            $recipients = array_values(array_diff($attendeeIds, [(int) $user->id]));
            if ($recipients !== []) {
                NotificationService::notifyMany(
                    $recipients,
                    "Meeting: {$meeting->title}",
                    "Scheduled on {$meeting->meeting_date?->toDateString()}" . ($meeting->venue ? " at {$meeting->venue}" : '') . '.',
                    'info',
                    '/meetings'
                );
            }
        }

        audit_log('meeting_create', "Created meeting #{$meeting->id}: {$meeting->title}");

        return redirect()->back()->with('success', 'Meeting minutes saved.');
    }

    public function update(Meeting $meeting)
    {
        if (! $this->canManageMeeting($meeting)) {
            abort(403, 'Unauthorized');
        }

        $data = $this->validateMeeting();

        $update = [
            'title' => trim($data['title']),
            'meeting_type' => $data['meeting_type'],
            'department_id' => ! empty($data['department_id']) ? (int) $data['department_id'] : null,
            'meeting_date' => $data['meeting_date'],
            'start_time' => $data['start_time'] ?? null,
            'end_time' => $data['end_time'] ?? null,
            'venue' => $data['venue'] ?? null,
            'chairperson_id' => ! empty($data['chairperson_id']) ? (int) $data['chairperson_id'] : null,
            'attendee_ids' => array_values(array_unique(array_map('intval', $data['attendee_ids'] ?? []))),
            'agenda' => $data['agenda'] ?? null,
            'minutes' => $data['minutes'] ?? null,
            'status' => $data['status'] ?? $meeting->status,
        ];

        if (request()->hasFile('attachment')) {
            $stored = AttachmentService::store(request()->file('attachment'), 'meeting-minutes');
            if ($meeting->attachment_path) {
                AttachmentService::delete($meeting->attachment_path);
            }
            $update['attachment_path'] = $stored['path'];
            $update['attachment_name'] = $stored['name'];
        }

        $meeting->update($update);
        audit_log('meeting_update', "Updated meeting #{$meeting->id}: {$meeting->title}");

        return redirect()->back()->with('success', 'Meeting minutes updated.');
    }

    public function destroy(Meeting $meeting)
    {
        if (! $this->canManageMeeting($meeting)) {
            abort(403, 'Unauthorized');
        }

        $title = $meeting->title;
        if ($meeting->attachment_path) {
            AttachmentService::delete($meeting->attachment_path);
        }
        $meeting->delete();
        audit_log('meeting_delete', "Deleted meeting #{$meeting->id}: {$title}");

        return redirect()->back()->with('success', 'Meeting record deleted.');
    }

    public function storeActionItem(Meeting $meeting)
    {
        if (! $this->canManageMeeting($meeting)) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'task' => ['required', 'string', 'max:255'],
            'owner_id' => ['nullable', 'integer', 'exists:employees,id'],
            'due_date' => ['nullable', 'date'],
        ]);

        $item = $meeting->actionItems()->create([
            'task' => trim($data['task']),
            'owner_id' => ! empty($data['owner_id']) ? (int) $data['owner_id'] : null,
            'due_date' => $data['due_date'] ?? null,
            'status' => 'open',
        ]);

        if ($item->owner_id && (int) $item->owner_id !== (int) Auth::id()) {
            NotificationService::notify(
                (int) $item->owner_id,
                "Action Item Assigned: {$meeting->title}",
                $item->task . ($item->due_date ? " (Due: {$item->due_date->toDateString()})" : ''),
                'warning',
                '/meetings'
            );
        }

        return redirect()->back()->with('success', 'Action item added.');
    }

    public function updateActionItemStatus(MeetingActionItem $actionItem)
    {
        $user = Auth::user();
        $meeting = $actionItem->meeting;
        if (! $this->canManageMeeting($meeting) && (int) $actionItem->owner_id !== (int) $user->id) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'status' => ['required', 'in:open,in_progress,done'],
        ]);

        $actionItem->update(['status' => $data['status']]);

        return redirect()->back()->with('success', 'Action item status updated.');
    }

    public function destroyActionItem(MeetingActionItem $actionItem)
    {
        if (! $this->canManageMeeting($actionItem->meeting)) {
            abort(403, 'Unauthorized');
        }

        $actionItem->delete();

        return redirect()->back()->with('success', 'Action item removed.');
    }

    public function attachment(Meeting $meeting)
    {
        if (! $this->canViewMeeting($meeting, Auth::user())) {
            abort(403, 'Unauthorized');
        }

        return AttachmentService::serve($meeting->attachment_path, $meeting->attachment_name);
    }

    public function exportCsv()
    {
        $user = Auth::user();
        $rows = Meeting::with(['department:id,name', 'chairperson:id,name', 'actionItems'])
            ->orderByDesc('meeting_date')
            ->limit(1000)
            ->get()
            ->filter(fn (Meeting $m) => $this->canViewMeeting($m, $user));

        $safe = function ($v): string {
            $s = (string) ($v ?? '');
            if ($s !== '' && in_array($s[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
                return "'" . $s;
            }

            return $s;
        };

        $filename = 'meetings_minutes_' . now()->format('Y-m-d') . '.csv';

        return response()->streamDownload(function () use ($rows, $safe) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Date', 'Type', 'Department', 'Title', 'Venue', 'Chairperson', 'Status', 'Attendees Count', 'Action Items', 'Completed Actions', 'Agenda', 'Minutes / Resolutions']);
            foreach ($rows as $m) {
                fputcsv($out, [
                    $m->meeting_date?->toDateString(),
                    $safe(self::MEETING_TYPES[$m->meeting_type] ?? $m->meeting_type),
                    $safe($m->department?->name ?? 'College-Wide'),
                    $safe($m->title),
                    $safe($m->venue),
                    $safe($m->chairperson?->name ?? ''),
                    $m->status,
                    is_array($m->attendee_ids) ? count($m->attendee_ids) : 0,
                    $m->actionItems->count(),
                    $m->actionItems->where('status', 'done')->count(),
                    $safe($m->agenda),
                    $safe($m->minutes),
                ]);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function validateMeeting(): array
    {
        return request()->validate([
            'title' => ['required', 'string', 'max:200'],
            'meeting_type' => ['required', 'in:' . implode(',', array_keys(self::MEETING_TYPES))],
            'department_id' => ['nullable', 'integer', 'exists:departments,id'],
            'meeting_date' => ['required', 'date'],
            'start_time' => ['nullable', 'string', 'max:8'],
            'end_time' => ['nullable', 'string', 'max:8'],
            'venue' => ['nullable', 'string', 'max:120'],
            'chairperson_id' => ['nullable', 'integer', 'exists:employees,id'],
            'attendee_ids' => ['nullable', 'array', 'max:200'],
            'attendee_ids.*' => ['integer', 'exists:employees,id'],
            'agenda' => ['nullable', 'string', 'max:5000'],
            'minutes' => ['nullable', 'string', 'max:15000'],
            'status' => ['nullable', 'in:scheduled,completed,cancelled'],
            'attachment' => AttachmentService::validationRule(),
            'notify_attendees' => ['nullable', 'boolean'],
        ]);
    }
}
