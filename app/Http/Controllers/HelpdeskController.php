<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\HelpdeskTicket;
use App\Services\NotificationService;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class HelpdeskController extends Controller
{
    private function canManage(): bool
    {
        $user = Auth::user();

        return $user && ($user->isAdmin() || $user->isOfficeAdmin());
    }

    public function index()
    {
        $user = Auth::user();
        $canManage = $this->canManage();

        $query = HelpdeskTicket::query()
            ->with(['reporter:id,emp_id,name,department_id', 'reporter.department:id,name', 'assignee:id,name'])
            ->orderByRaw("FIELD(status, 'open', 'in_progress', 'resolved', 'closed')")
            ->orderByDesc('created_at');

        if (! $canManage && ! $user->isPrincipal() && ! $user->isVicePrincipal()) {
            $query->where('employee_id', $user->id);
        }

        $tickets = $query->limit(300)->get()->map(fn ($t) => [
            'id' => (int) $t->id,
            'ticket_number' => $t->ticket_number,
            'employee_id' => (int) $t->employee_id,
            'reporter_name' => $t->reporter?->name ?? '—',
            'reporter_emp_id' => $t->reporter?->emp_id ?? '',
            'department_name' => $t->reporter?->department?->name ?? '—',
            'category' => $t->category,
            'location' => $t->location,
            'priority' => $t->priority,
            'subject' => $t->subject,
            'description' => $t->description,
            'status' => $t->status,
            'assigned_to' => $t->assigned_to,
            'assignee_name' => $t->assignee?->name,
            'resolution_note' => $t->resolution_note,
            'resolved_at' => $t->resolved_at?->format('d/m/Y h:i A'),
            'created_at' => $t->created_at?->format('d/m/Y h:i A'),
        ])->values();

        $stats = [
            'open' => $tickets->where('status', 'open')->count(),
            'in_progress' => $tickets->where('status', 'in_progress')->count(),
            'resolved' => $tickets->where('status', 'resolved')->count(),
            'total' => $tickets->count(),
        ];

        $assignees = $canManage
            ? Employee::where('is_active', true)->whereIn('role', ['admin', 'office_admin'])->orderBy('name')->get(['id', 'name'])
            : collect();

        return Inertia::render('Helpdesk/Index', [
            'tickets' => $tickets,
            'stats' => $stats,
            'assignees' => $assignees,
            'canManage' => $canManage,
        ]);
    }

    public function store()
    {
        $user = Auth::user();
        $data = request()->validate([
            'category' => ['required', 'in:it,projector,electrical,furniture,plumbing,network,other'],
            'location' => ['required', 'string', 'max:120'],
            'priority' => ['required', 'in:low,normal,high,urgent'],
            'subject' => ['required', 'string', 'max:160'],
            'description' => ['required', 'string', 'max:3000'],
        ]);

        $ticket = DB::transaction(function () use ($data, $user) {
            $last = HelpdeskTicket::lockForUpdate()->orderByDesc('id')->value('id') ?? 0;
            $number = 'TKT-' . now()->format('Ym') . '-' . str_pad((string) ($last + 1), 4, '0', STR_PAD_LEFT);

            return HelpdeskTicket::create([
                ...$data,
                'ticket_number' => $number,
                'employee_id' => (int) $user->id,
                'status' => 'open',
            ]);
        });

        $handlers = Employee::where('is_active', true)->whereIn('role', ['admin', 'office_admin'])->pluck('id')->all();
        NotificationService::notifyMany(
            $handlers,
            "New Helpdesk Ticket: {$ticket->ticket_number}",
            "{$user->name} reported \"{$ticket->subject}\" at {$ticket->location} ({$ticket->priority}).",
            $ticket->priority === 'urgent' ? 'danger' : 'warning',
            '/helpdesk'
        );

        audit_log('helpdesk_create', "Created helpdesk ticket {$ticket->ticket_number}: {$ticket->subject}");

        return redirect()->back()->with('success', "Ticket {$ticket->ticket_number} submitted successfully.");
    }

    public function updateStatus(HelpdeskTicket $ticket)
    {
        if (! $this->canManage()) {
            abort(403, 'Only Admin or Office Admin can update ticket status.');
        }

        $data = request()->validate([
            'status' => ['required', 'in:open,in_progress,resolved,closed'],
            'assigned_to' => ['nullable', 'integer', Rule::exists('employees', 'id')->where('is_active', true)],
            'resolution_note' => ['nullable', 'string', 'max:2000'],
        ]);

        $ticket->update([
            'status' => $data['status'],
            'assigned_to' => ! empty($data['assigned_to']) ? (int) $data['assigned_to'] : $ticket->assigned_to,
            'resolution_note' => $data['resolution_note'] ?? $ticket->resolution_note,
            'resolved_at' => in_array($data['status'], ['resolved', 'closed'], true) ? ($ticket->resolved_at ?? now()) : null,
        ]);

        NotificationService::notify(
            (int) $ticket->employee_id,
            "Ticket {$ticket->ticket_number} Updated",
            "Status changed to " . str_replace('_', ' ', $ticket->status) . ($ticket->resolution_note ? ": {$ticket->resolution_note}" : ''),
            $ticket->status === 'resolved' ? 'success' : 'info',
            '/helpdesk'
        );

        audit_log('helpdesk_update', "Updated ticket {$ticket->ticket_number} to {$ticket->status}");

        return redirect()->back()->with('success', "Ticket {$ticket->ticket_number} updated.");
    }

    public function destroy(HelpdeskTicket $ticket)
    {
        $user = Auth::user();
        $canDelete = $user->isAdmin() || ((int) $ticket->employee_id === (int) $user->id && $ticket->status === 'open');
        if (! $canDelete) {
            abort(403, 'Unauthorized');
        }

        $num = $ticket->ticket_number;
        $ticket->delete();
        audit_log('helpdesk_delete', "Deleted helpdesk ticket {$num}");

        return redirect()->back()->with('success', "Deleted ticket {$num}.");
    }
}
