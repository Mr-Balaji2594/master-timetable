<?php

namespace App\Http\Controllers;

use App\Models\BookingRequest;
use App\Models\BookingRequestItem;
use App\Models\ResourceUnit;
use App\Models\Employee;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use App\Http\Requests\BookingRequestRequest;
use App\Services\ApprovalService;

class BookingRequestController extends Controller
{
    protected $approvalService;

    public function __construct(ApprovalService $approvalService)
    {
        $this->approvalService = $approvalService;
    }

    /**
     * Admin/Principal view - all booking requests
     */
    public function adminIndex()
    {
        $user = Auth::user();

        $queries = BookingRequest::select([
                'id', 'uuid', 'request_number', 'employee_id', 'purpose', 'description',
                'status', 'requested_at', 'approved_at', 'rejected_at', 'remarks',
            ])
            ->with([
                'employee:id,name,department_id',
                'employee.department:id,name',
                'items:id,booking_request_id,resource_unit_id,booking_start,booking_end,status',
                'items.resourceUnit:id,resource_id,unit_number',
                'items.resourceUnit.resource:id,name,resource_type',
            ]);

        // Filter by status if provided
        if ($status = request()->query('status')) {
            $queries->where('status', $status);
        }

        $queries->orderBy('requested_at', 'desc')->limit(500);

        $bookingRequests = $queries->get()->map(function ($request) {
            return [
                'id' => $request->id,
                'uuid' => $request->uuid,
                'request_number' => $request->request_number ?? 'BR-' . str_pad($request->id, 6, '0', STR_PAD_LEFT),
                'employee' => $request->employee ? [
                    'id' => $request->employee->id,
                    'name' => $request->employee->name,
                    'department' => $request->employee->department?->name,
                ] : null,
                'purpose' => $request->purpose,
                'description' => $request->description,
                'status' => $request->status,
                'requested_at' => $request->requested_at?->format('Y-m-d\TH:i'),
                'approved_at' => $request->approved_at?->format('Y-m-d\TH:i'),
                'rejected_at' => $request->rejected_at?->format('Y-m-d\TH:i'),
                'remarks' => $request->remarks,
                'items' => $request->items->map(function ($item) {
                    return [
                        'id' => $item->id,
                        'resource_unit' => $item->resourceUnit ? [
                            'id' => $item->resourceUnit->id,
                            'unit_number' => $item->resourceUnit->unit_number,
                            'resource' => $item->resourceUnit->resource ? [
                                'name' => $item->resourceUnit->resource->name,
                                'resource_type' => $item->resourceUnit->resource->resource_type,
                            ] : null,
                        ] : null,
                        'booking_start' => $item->booking_start?->format('Y-m-d\TH:i'),
                        'booking_end' => $item->booking_end?->format('Y-m-d\TH:i'),
                        'status' => $item->status,
                    ];
                }),
            ];
        });

        $statsRow = BookingRequest::query()
            ->selectRaw("COUNT(*) as total, SUM(status = 'pending_approval') as pending, SUM(status = 'approved') as approved, SUM(status = 'rejected') as rejected")
            ->first();

        return Inertia::render('ResourceBooking/Admin/Index', [
            'bookingRequests' => $bookingRequests,
            'stats' => [
                'total' => (int) $statsRow->total,
                'pending' => (int) $statsRow->pending,
                'approved' => (int) $statsRow->approved,
                'rejected' => (int) $statsRow->rejected,
            ],
        ]);
    }

    /**
     * Show a single booking request
     */
    public function show(BookingRequest $bookingRequest)
    {
        $user = Auth::user();

        // Check authorization
        $canView = $user->isAdmin() || $user->isSuperAdmin() || $user->isPrincipal()
            || ($bookingRequest->employee_id === $user->id);

        if (!$canView) {
            abort(403, 'Access denied.');
        }

        $request = BookingRequest::with(['employee.department', 'admin', 'items.resourceUnit.resource'])->findOrFail($bookingRequest->id);

        $isAdmin = $user->isAdmin() || $user->isSuperAdmin() || $user->isPrincipal();

        return Inertia::render('ResourceBooking/Admin/RequestDetail', [
            'bookingRequest' => [
                'id' => $request->id,
                'uuid' => $request->uuid,
                'request_number' => $request->request_number ?? 'BR-' . str_pad($request->id, 6, '0', STR_PAD_LEFT),
                'employee' => $request->employee ? [
                    'id' => $request->employee->id,
                    'name' => $request->employee->name,
                    'department' => $request->employee->department?->name,
                ] : null,
                'purpose' => $request->purpose,
                'description' => $request->description,
                'status' => $request->status,
                'requested_at' => $request->requested_at?->format('Y-m-d\TH:i'),
                'approved_at' => $request->approved_at?->format('Y-m-d\TH:i'),
                'rejected_at' => $request->rejected_at?->format('Y-m-d\TH:i'),
                'cancelled_at' => $request->cancelled_at?->format('Y-m-d\TH:i'),
                'remarks' => $request->remarks,
                'items' => $request->items->map(function ($item) {
                    return [
                        'id' => $item->id,
                        'resource_unit' => $item->resourceUnit ? [
                            'id' => $item->resourceUnit->id,
                            'unit_number' => $item->resourceUnit->unit_number,
                            'resource' => $item->resourceUnit->resource ? [
                                'name' => $item->resourceUnit->resource->name,
                                'resource_type' => $item->resourceUnit->resource->resource_type,
                            ] : null,
                        ] : null,
                        'booking_start' => $item->booking_start?->format('Y-m-d\TH:i'),
                        'booking_end' => $item->booking_end?->format('Y-m-d\TH:i'),
                        'status' => $item->status,
                    ];
                }),
            ],
            'isAdmin' => $isAdmin,
        ]);
    }

    /**
     * Store a new booking request (staff/hod/admin)
     */
    public function store(BookingRequestRequest $request)
    {
        $user = Auth::user();

        $data = $request->validated();

        // Handheld Projector: enforce max 1 unit per booking
        if (($data['resource_type'] ?? '') === 'handheld_projector' && count($data['resource_unit_ids'] ?? []) > 1) {
            return back()->withErrors(['resource_unit_ids' => 'You can only select 1 handheld projector per booking.']);
        }

        $this->assertNoUnitConflicts(
            $data['resource_unit_ids'] ?? [],
            $data['date'] . ' ' . $data['start_time'],
            $data['date'] . ' ' . $data['end_time']
        );

        // Generate request number: ATASC/SHB/YEAR/MONTH/DEPARTMENTCODE/NUM
        $department = $user->department;
        $deptCode = $department->code ?? '00';
        $year = now()->format('Y');
        $month = now()->format('m');

        // Get next sequential number for this department in this month
        $prefix = "ATASC/SHB/{$year}/{$month}/{$deptCode}/";
        $lastRequest = BookingRequest::where('request_number', 'like', $prefix . '%')
            ->orderByDesc('request_number')
            ->first();

        if ($lastRequest) {
            $lastNum = (int) substr($lastRequest->request_number, strrpos($lastRequest->request_number, '/') + 1);
            $nextNum = str_pad($lastNum + 1, 2, '0', STR_PAD_LEFT);
        } else {
            $nextNum = '01';
        }
        $requestNumber = $prefix . $nextNum;

        // Create the booking request
        $bookingRequest = BookingRequest::create([
            'request_number' => $requestNumber,
            'employee_id' => $user->id,
            'department_id' => $user->department_id,
            'purpose' => $data['purpose'],
            'description' => $data['description'] ?? null,
            'status' => 'pending_approval',
            'requested_at' => now(),
            'approved_at' => null,
            'rejected_at' => null,
            'cancelled_at' => null,
            'completed_at' => null,
            'admin_id' => null,
            'remarks' => null,
            'expires_at' => null,
        ]);

        // Create pending items for the resources
        $resourceUnitIds = $data['resource_unit_ids'] ?? [];

        if (!empty($resourceUnitIds)) {
            foreach ($resourceUnitIds as $unitId) {
                BookingRequestItem::create([
                    'booking_request_id' => $bookingRequest->id,
                    'resource_unit_id' => $unitId,
                    'booking_start' => $data['date'] . ' ' . $data['start_time'],
                    'booking_end' => $data['date'] . ' ' . $data['end_time'],
                    'status' => 'pending',
                ]);
            }
        }

        audit_log('booking_request_create', "Created booking request: {$requestNumber} by employee {$user->emp_id}");

        return redirect()->route('resource-booking.index')
            ->with('success', "Booking request {$requestNumber} submitted successfully. Pending approval.");
    }

    /**
     * Update a pending booking request (requester or admin)
     */
    public function update(BookingRequestRequest $request, BookingRequest $bookingRequest)
    {
        $user = Auth::user();

        if (! $bookingRequest->canBeCancelledBy($user)) {
            abort(403, 'You cannot edit this booking request.');
        }

        if ($bookingRequest->status !== 'pending_approval') {
            return back()->with('error', 'Only pending booking requests can be edited.');
        }

        $data = $request->validated();

        if (($data['resource_type'] ?? '') === 'handheld_projector' && count($data['resource_unit_ids'] ?? []) > 1) {
            return back()->withErrors(['resource_unit_ids' => 'You can only select 1 handheld projector per booking.']);
        }

        $this->assertNoUnitConflicts(
            $data['resource_unit_ids'] ?? [],
            $data['date'] . ' ' . $data['start_time'],
            $data['date'] . ' ' . $data['end_time'],
            $bookingRequest->id
        );

        \Illuminate\Support\Facades\DB::transaction(function () use ($bookingRequest, $data) {
            $bookingRequest->update([
                'purpose' => $data['purpose'],
                'description' => $data['description'] ?? null,
            ]);

            $bookingRequest->items()->delete();

            foreach (($data['resource_unit_ids'] ?? []) as $unitId) {
                BookingRequestItem::create([
                    'booking_request_id' => $bookingRequest->id,
                    'resource_unit_id' => $unitId,
                    'booking_start' => $data['date'] . ' ' . $data['start_time'],
                    'booking_end' => $data['date'] . ' ' . $data['end_time'],
                    'status' => 'pending',
                ]);
            }
        });

        audit_log('booking_request_update', "Updated booking request: {$bookingRequest->request_number} by employee {$user->emp_id}");

        return redirect()->route('resource-booking.index')
            ->with('success', "Booking request {$bookingRequest->request_number} updated successfully.");
    }

    /**
     * Delete a pending or cancelled booking request (requester or admin)
     */
    public function destroy(BookingRequest $bookingRequest)
    {
        $user = Auth::user();

        if (! $bookingRequest->canBeCancelledBy($user)) {
            abort(403, 'You cannot delete this booking request.');
        }

        if (! in_array($bookingRequest->status, ['pending_approval', 'cancelled'], true)) {
            return back()->with('error', 'Only pending or cancelled booking requests can be deleted.');
        }

        $requestNumber = $bookingRequest->request_number;

        \Illuminate\Support\Facades\DB::transaction(function () use ($bookingRequest) {
            $bookingRequest->items()->delete();
            $bookingRequest->delete();
        });

        audit_log('booking_request_delete', "Deleted booking request: {$requestNumber} by employee {$user->emp_id}");

        return redirect()->route('resource-booking.index')
            ->with('success', "Booking request {$requestNumber} deleted successfully.");
    }

    /**
     * Approve a booking request (admin/principal only)
     */
    public function approve(Request $request, BookingRequest $bookingRequest)
    {
        $user = Auth::user();

        if (!$bookingRequest->canBeApprovedBy($user)) {
            abort(403, 'You cannot approve this booking request.');
        }

        if ($bookingRequest->status !== 'pending_approval') {
            return back()->withErrors(['status' => 'This request cannot be approved.']);
        }

        $remarks = $request->validate(['remarks' => 'nullable|string|max:1000'])['remarks'] ?? '';

        $result = $this->approvalService->approve($bookingRequest, $user, $remarks);

        return back()->with('success', $result['message']);
    }

    /**
     * Reject a booking request (admin/principal only)
     */
    public function reject(Request $request, BookingRequest $bookingRequest)
    {
        $user = Auth::user();

        if (!$bookingRequest->canBeApprovedBy($user)) {
            abort(403, 'You cannot reject this booking request.');
        }

        if ($bookingRequest->status !== 'pending_approval') {
            return back()->withErrors(['status' => 'This request cannot be rejected.']);
        }

        $remarks = $request->validate(['remarks' => 'nullable|string|max:1000'])['remarks'] ?? '';

        $result = $this->approvalService->reject($bookingRequest, $user, $remarks);

        return back()->with('success', $result['message']);
    }

    /**
     * Cancel a booking request (requester or admin)
     */
    public function cancel(Request $request, BookingRequest $bookingRequest)
    {
        $user = Auth::user();

        if (!$bookingRequest->canBeCancelledBy($user)) {
            abort(403, 'You cannot cancel this booking request.');
        }

        if ($bookingRequest->status !== 'pending_approval') {
            return back()->with('error', 'Approved or processed booking requests cannot be cancelled.');
        }

        $remarks = $request->validate(['remarks' => 'nullable|string|max:1000'])['remarks'] ?? '';

        $bookingRequest->update([
            'status' => 'cancelled',
            'cancelled_at' => now(),
            'admin_id' => $user->id,
            'remarks' => $remarks ?: 'Cancelled by requester',
        ]);

        return back()->with('success', 'Booking request cancelled successfully.');
    }

    /**
     * Prevent double-booking a resource unit for an overlapping time slot
     * when another pending or approved request already holds it.
     */
    private function assertNoUnitConflicts(array $unitIds, string $bookingStart, string $bookingEnd, ?int $excludeRequestId = null): void
    {
        if (empty($unitIds)) {
            return;
        }

        $start = \Illuminate\Support\Carbon::parse($bookingStart)->format('Y-m-d H:i:s');
        $end = \Illuminate\Support\Carbon::parse($bookingEnd)->format('Y-m-d H:i:s');

        $conflict = BookingRequestItem::query()
            ->with([
                'resourceUnit:id,unit_number',
                'bookingRequest:id,request_number,employee_id,status',
                'bookingRequest.employee:id,name',
            ])
            ->whereIn('resource_unit_id', $unitIds)
            ->whereHas('bookingRequest', function ($q) use ($excludeRequestId) {
                $q->whereIn('status', ['pending_approval', 'approved'])
                    ->when($excludeRequestId, fn ($w) => $w->where('id', '!=', $excludeRequestId));
            })
            ->where('booking_start', '<', $end)
            ->where('booking_end', '>', $start)
            ->first();

        if (! $conflict) {
            return;
        }

        $unitLabel = $conflict->resourceUnit?->unit_number ?? 'Selected unit';
        $byName = $conflict->bookingRequest?->employee?->name ?? 'another staff member';
        $statusLabel = $conflict->bookingRequest?->status === 'approved' ? 'Approved' : 'Pending Approval';
        $timeRange = ($conflict->booking_start?->format('H:i') ?? '') . ' - ' . ($conflict->booking_end?->format('H:i') ?? '');

        throw \Illuminate\Validation\ValidationException::withMessages([
            'resource_unit_ids' => "{$unitLabel} is already booked/requested by {$byName} ({$timeRange}, {$statusLabel}). Please choose another unit or time slot.",
        ]);
    }
}
