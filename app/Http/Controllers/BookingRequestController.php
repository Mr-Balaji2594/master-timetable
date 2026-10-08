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

        $queries = BookingRequest::with(['employee.department', 'admin', 'items.resourceUnit.resource']);

        // Filter by status if provided
        if ($status = request()->query('status')) {
            $queries->where('status', $status);
        }

        $queries->orderBy('requested_at', 'desc')->limit(500);

        $bookingRequests = $queries->get()->map(function ($request) {
            return [
                'id' => $request->id,
                'request_number' => $request->request_number ?? 'BR-' . str_pad($request->id, 6, '0', STR_PAD_LEFT),
                'employee' => $request->employee ? [
                    'id' => $request->employee->id,
                    'name' => $request->employee->name,
                    'department' => $request->employee->department?->name,
                ] : null,
                'purpose' => $request->purpose,
                'description' => $request->description,
                'status' => $request->status,
                'requested_at' => $request->requested_at,
                'approved_at' => $request->approved_at,
                'rejected_at' => $request->rejected_at,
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
                        'booking_start' => $item->booking_start,
                        'booking_end' => $item->booking_end,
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
                'request_number' => $request->request_number ?? 'BR-' . str_pad($request->id, 6, '0', STR_PAD_LEFT),
                'employee' => $request->employee ? [
                    'id' => $request->employee->id,
                    'name' => $request->employee->name,
                    'department' => $request->employee->department?->name,
                ] : null,
                'purpose' => $request->purpose,
                'description' => $request->description,
                'status' => $request->status,
                'requested_at' => $request->requested_at,
                'approved_at' => $request->approved_at,
                'rejected_at' => $request->rejected_at,
                'cancelled_at' => $request->cancelled_at,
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
                        'booking_start' => $item->booking_start,
                        'booking_end' => $item->booking_end,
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

        $remarks = $request->validate(['remarks' => 'nullable|string|max:1000'])['remarks'] ?? '';

        // Handle pending_approval cancellation directly (not through ApprovalService)
        if ($bookingRequest->status === 'pending_approval') {
            $bookingRequest->update([
                'status' => 'cancelled',
                'cancelled_at' => now(),
                'admin_id' => $user->id,
                'remarks' => $remarks ?: 'Cancelled by requester',
            ]);

            return back()->with('success', 'Booking request cancelled successfully.');
        }

        // For approved requests, use ApprovalService
        $result = $this->approvalService->cancelApproved($bookingRequest, $user, $remarks);

        return back()->with('success', $result['message']);
    }
}
