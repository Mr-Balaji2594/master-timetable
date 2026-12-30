<?php

namespace App\Http\Controllers;

use App\Models\AcademicCalendar;
use App\Models\BookingRequest;
use App\Models\BookingRequestItem;
use App\Models\ResourceUnit;
use App\Models\Employee;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use App\Http\Requests\BookingRequestRequest;
use App\Services\ApprovalService;
use App\Services\ResourceBookingService;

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
        ResourceBookingService::releaseExpiredBookings();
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
            ->selectRaw("COUNT(*) as total, SUM(status = 'pending_approval') as pending, SUM(status = 'approved') as approved, SUM(status = 'rejected') as rejected, SUM(status = 'expired') as expired")
            ->first();

        $resources = \App\Models\Resource::select(['id', 'name', 'resource_type', 'is_active'])
            ->with(['units' => function ($query) {
                $query->select('id', 'resource_id', 'unit_number', 'status');
            }])
            ->where('is_active', true)
            ->orderBy('name')
            ->get()
            ->map(fn ($resource) => [
                'id' => $resource->id,
                'name' => $resource->name,
                'resource_type' => $resource->resource_type,
                'units' => $resource->units->map(fn ($unit) => [
                    'id' => $unit->id,
                    'unit_number' => $unit->unit_number,
                    'status' => $unit->status,
                ]),
            ]);

        return Inertia::render('ResourceBooking/Admin/Index', [
            'bookingRequests' => $bookingRequests,
            'resources' => $resources,
            'academicDays' => \App\Models\AcademicCalendar::workingDayMap(),
            'isAdmin' => $user->isAdmin() || $user->isOfficeAdmin(),
            'stats' => [
                'total' => (int) $statsRow->total,
                'pending' => (int) $statsRow->pending,
                'approved' => (int) $statsRow->approved,
                'rejected' => (int) $statsRow->rejected,
                'expired' => (int) $statsRow->expired,
            ],
        ]);
    }

    /**
     * Show a single booking request
     */
    public function show(BookingRequest $bookingRequest)
    {
        ResourceBookingService::releaseExpiredBookings();
        $user = Auth::user();

        // Check authorization
        $canView = $user->isAdmin() || $user->isPrincipal() || $user->isOfficeAdmin()
            || ($bookingRequest->employee_id === $user->id);

        if (!$canView) {
            abort(403, 'Access denied.');
        }

        $request = BookingRequest::with(['employee.department', 'admin', 'items.resourceUnit.resource'])->findOrFail($bookingRequest->id);

        $isAdmin = $user->isAdmin() || $user->isPrincipal() || $user->isOfficeAdmin();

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

        ResourceBookingService::releaseExpiredBookings();

        $data = $request->validated();

        $resourceUnitIds = array_values(array_unique(array_map('intval', $data['resource_unit_ids'] ?? [])));

        // Handheld Projector: enforce max 1 unit per booking
        if (($data['resource_type'] ?? '') === 'handheld_projector' && count($resourceUnitIds) > 1) {
            return back()->withErrors(['resource_unit_ids' => 'You can only select 1 handheld projector per booking.']);
        }

        // Verify selected units actually belong to the requested active resource type
        $validCount = ResourceUnit::whereIn('id', $resourceUnitIds)
            ->whereHas('resource', fn ($q) => $q->where('resource_type', $data['resource_type'])->where('is_active', true))
            ->count();
        if ($validCount !== count($resourceUnitIds)) {
            return back()->withErrors(['resource_unit_ids' => 'One or more selected units do not belong to the chosen active resource type.']);
        }

        // Build list of booking dates (single date or range skipping holidays)
        $dates = [$data['date']];
        if (! empty($data['end_date']) && $data['end_date'] > $data['date']) {
            $workingMap = AcademicCalendar::workingDayMap();
            $dates = [];
            foreach (\Illuminate\Support\Carbon::parse($data['date'])->daysUntil(\Illuminate\Support\Carbon::parse($data['end_date'])) as $d) {
                $ds = $d->toDateString();
                if ($workingMap !== [] ? isset($workingMap[$ds]) : ! $d->isSunday()) {
                    $dates[] = $ds;
                }
            }
            if ($dates === []) {
                return back()->withErrors(['end_date' => 'Selected date range contains no working days in the Academic Calendar.']);
            }
        }

        // Generate request number: ATASC/SHB/YEAR/MONTH/DEPARTMENTCODE/NUM
        $department = $user->department;
        $deptCode = $department->code ?? '00';
        $year = now()->format('Y');
        $month = now()->format('m');
        $prefix = "ATASC/SHB/{$year}/{$month}/{$deptCode}/";

        $bookingRequest = \Illuminate\Support\Facades\DB::transaction(function () use ($user, $data, $resourceUnitIds, $prefix, $dates) {
            // Check conflicts for every date up front so the whole range stays atomic.
            foreach ($dates as $bookingDate) {
                $this->assertNoUnitConflicts(
                    $resourceUnitIds,
                    $bookingDate . ' ' . $data['start_time'],
                    $bookingDate . ' ' . $data['end_time']
                );
            }

            // Order by id DESC (not lexicographical request_number) so numbers past 99 never collide.
            $lastRequest = BookingRequest::where('request_number', 'like', $prefix . '%')
                ->lockForUpdate()
                ->orderByDesc('id')
                ->first(['request_number']);

            $lastNum = $lastRequest
                ? (int) substr($lastRequest->request_number, strrpos($lastRequest->request_number, '/') + 1)
                : 0;
            $requestNumber = $prefix . str_pad((string) ($lastNum + 1), 2, '0', STR_PAD_LEFT);

            $now = now();
            $lastDate = $dates[count($dates) - 1];

            // Create ONE BookingRequest holding BookingRequestItem rows for every date & unit.
            $created = BookingRequest::create([
                'request_number' => $requestNumber,
                'employee_id' => $user->id,
                'department_id' => $user->department_id,
                'purpose' => $data['purpose'],
                'description' => $data['description'] ?? null,
                'status' => 'pending_approval',
                'requested_at' => $now,
                'approved_at' => null,
                'rejected_at' => null,
                'cancelled_at' => null,
                'completed_at' => null,
                'admin_id' => null,
                'remarks' => null,
                'expires_at' => $lastDate . ' ' . $data['end_time'],
            ]);

            if ($resourceUnitIds !== []) {
                $items = [];
                foreach ($dates as $bookingDate) {
                    $startDt = $bookingDate . ' ' . $data['start_time'];
                    $endDt = $bookingDate . ' ' . $data['end_time'];
                    foreach ($resourceUnitIds as $unitId) {
                        $items[] = [
                            'booking_request_id' => $created->id,
                            'resource_unit_id' => $unitId,
                            'booking_start' => $startDt,
                            'booking_end' => $endDt,
                            'status' => 'pending',
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }
                }

                BookingRequestItem::insert($items);
            }

            return $created;
        });

        $requestNumber = $bookingRequest->request_number;
        $dayCount = count($dates);
        if ($dayCount > 1) {
            audit_log('booking_request_create', "Created range booking request {$requestNumber} ({$dates[0]} to {$dates[$dayCount - 1]}, {$dayCount} days) by employee {$user->emp_id}");
            return redirect()->route('resource-booking.index')
                ->with('success', "Booking request {$requestNumber} submitted for {$dates[0]} to {$dates[$dayCount - 1]} ({$dayCount} working days). Pending approval.");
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

        if (! $bookingRequest->canBeCancelledBy($user) || ($user->isOfficeAdmin() && (int) $bookingRequest->employee_id !== (int) $user->id)) {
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

        $resourceUnitIds = array_values(array_unique(array_map('intval', $data['resource_unit_ids'] ?? [])));

        \Illuminate\Support\Facades\DB::transaction(function () use ($bookingRequest, $data, $resourceUnitIds) {
            $bookingRequest->update([
                'purpose' => $data['purpose'],
                'description' => $data['description'] ?? null,
                'expires_at' => $data['date'] . ' ' . $data['end_time'],
            ]);

            $bookingRequest->items()->delete();

            if ($resourceUnitIds !== []) {
                $now = now();
                $startDt = $data['date'] . ' ' . $data['start_time'];
                $endDt = $data['date'] . ' ' . $data['end_time'];
                $items = array_map(fn ($unitId) => [
                    'booking_request_id' => $bookingRequest->id,
                    'resource_unit_id' => $unitId,
                    'booking_start' => $startDt,
                    'booking_end' => $endDt,
                    'status' => 'pending',
                    'created_at' => $now,
                    'updated_at' => $now,
                ], $resourceUnitIds);

                BookingRequestItem::insert($items);
            }
        });

        audit_log('booking_request_update', "Updated booking request: {$bookingRequest->request_number} by employee {$user->emp_id}");

        return back()->with('success', "Booking request {$bookingRequest->request_number} updated successfully.");
    }

    /**
     * Delete a pending or cancelled booking request (admin only)
     */
    public function destroy(BookingRequest $bookingRequest)
    {
        $user = Auth::user();

        $isOwnerPending = (int) $bookingRequest->employee_id === (int) $user->id
            && $bookingRequest->status === 'pending_approval';

        if (! $user->isAdmin() && ! $isOwnerPending) {
            abort(403, 'You can only delete your own pending booking requests before approval.');
        }

        if (! in_array($bookingRequest->status, ['pending_approval', 'cancelled', 'expired'], true)) {
            return back()->with('error', 'Only pending, cancelled, or expired booking requests can be deleted.');
        }

        $requestNumber = $bookingRequest->request_number;

        \Illuminate\Support\Facades\DB::transaction(function () use ($bookingRequest) {
            $bookingRequest->items()->delete();
            $bookingRequest->delete();
        });

        audit_log('booking_request_delete', "Deleted booking request: {$requestNumber} by employee {$user->emp_id}");

        $previous = url()->previous();
        $targetRoute = str_ends_with(parse_url($previous, PHP_URL_PATH) ?: '', '/resource-booking')
            ? 'resource-booking.index'
            : 'resource-booking.admin';

        return redirect()->route($targetRoute)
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
        \App\Services\NotificationService::notify(
            (int) $bookingRequest->employee_id,
            'Resource Booking Approved',
            "Your booking request ({$bookingRequest->purpose}) has been approved.",
            'success',
            "/resource-booking/{$bookingRequest->id}"
        );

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

        $validated = $request->validate([
            'remarks' => 'required|string|max:1000',
        ], [
            'remarks.required' => 'Please provide a reason for rejecting this booking request.',
        ]);
        $remarks = trim($validated['remarks']);

        if ($remarks === '') {
            return back()->withErrors(['remarks' => 'Please provide a reason for rejecting this booking request.']);
        }

        $result = $this->approvalService->reject($bookingRequest, $user, $remarks);
        \App\Services\NotificationService::notify(
            (int) $bookingRequest->employee_id,
            'Resource Booking Rejected',
            "Your booking request ({$bookingRequest->purpose}) was rejected. Reason: {$remarks}",
            'danger',
            "/resource-booking/{$bookingRequest->id}"
        );

        return back()->with('success', $result['message']);
    }

    /**
     * Manually release allocated resources and complete an approved booking request (admin/principal only)
     */
    public function complete(Request $request, BookingRequest $bookingRequest)
    {
        $user = Auth::user();

        if (! $bookingRequest->canBeApprovedBy($user)) {
            abort(403, 'You cannot complete this booking request.');
        }

        if ($bookingRequest->status !== 'approved') {
            return back()->withErrors(['status' => 'Only approved booking requests can be released and completed.']);
        }

        $remarks = $request->validate(['remarks' => 'nullable|string|max:1000'])['remarks'] ?? '';

        $result = $this->approvalService->complete($bookingRequest, $user, $remarks);

        audit_log('booking_request_complete', "Manually released and completed booking request: {$bookingRequest->request_number} by employee {$user->emp_id}");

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

        \Illuminate\Support\Facades\DB::transaction(function () use ($bookingRequest, $user, $remarks) {
            $bookingRequest->update([
                'status' => 'cancelled',
                'cancelled_at' => now(),
                'admin_id' => $user->id,
                'remarks' => $remarks ?: 'Cancelled by requester',
            ]);

            $bookingRequest->items()->whereIn('status', ['pending', 'allocated'])->update(['status' => 'released']);
        });
        ResourceBookingService::releaseExpiredBookings();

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
