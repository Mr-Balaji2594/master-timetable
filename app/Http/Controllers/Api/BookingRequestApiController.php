<?php

namespace App\Http\Controllers\Api;

use App\Models\BookingRequest;
use App\Models\Employee;
use App\Models\Department;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\Rule;

class BookingRequestApiController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = Auth::user();

        // Only admin/super_admin can view all requests
        if (!$user->isAdmin() && !$user->isSuperAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. Admin privileges required.',
            ], 403);
        }

        $queries = BookingRequest::with([
            'employee:id,emp_id,name,department_id',
            'department:id,name',
            'admin:id,name',
            'items:id,booking_request_id,resource_unit_id,booking_start,booking_end,status',
            'items.resourceUnit:id,resource_id,unit_number',
            'items.resourceUnit.resource:id,name,resource_type',
        ]);

        // Filter by status
        if ($request->has('status') && $request->status !== 'all') {
            $queries->where('status', $request->status);
        }

        // Filter by date range
        if ($request->has('date_from')) {
            $queries->where('requested_at', '>=', $request->date_from);
        }
        if ($request->has('date_to')) {
            $queries->where('requested_at', '<=', $request->date_to);
        }

        // Filter by department
        if ($request->has('department_id')) {
            $queries->where('department_id', $request->department_id);
        }

        // Search by purpose or description
        if ($request->has('search') && !empty($request->search)) {
            $search = '%' . $request->search . '%';
            $queries->where(function ($q) use ($search) {
                $q->where('purpose', 'like', $search)
                    ->orWhere('description', 'like', $search);
            });
        }

        // Filter by employee
        if ($request->has('employee_id')) {
            $queries->where('employee_id', $request->employee_id);
        }

        $queries->orderBy('requested_at', 'desc');

        $requests = $queries->paginate(20);

        return response()->json([
            'success' => true,
            'data' => $requests->map(function ($request) {
                return [
                    'id' => $request->id,
                    'request_number' => $request->request_number ?? 'BR-' . str_pad($request->id, 6, '0', STR_PAD_LEFT),
                    'employee' => $request->employee ? [
                        'id' => $request->employee->id,
                        'emp_id' => $request->employee->emp_id,
                        'name' => $request->employee->name,
                    ] : null,
                    'department' => $request->department ? $request->department->name : null,
                    'purpose' => $request->purpose,
                    'status' => $request->status,
                    'requested_at' => $request->requested_at,
                    'approved_at' => $request->approved_at,
                    'items_count' => $request->items->count(),
                ];
            }),
            'pagination' => [
                'total' => $requests->total(),
                'per_page' => $requests->perPage(),
                'current_page' => $requests->currentPage(),
                'last_page' => $requests->lastPage(),
            ],
        ]);
    }

    public function filtered(Request $request): JsonResponse
    {
        $user = Auth::user();

        if (!$user->isAdmin() && !$user->isSuperAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. Admin privileges required.',
            ], 403);
        }

        $status = $request->query('status', 'all');
        $departmentId = $request->query('department_id');
        $employeeId = $request->query('employee_id');
        $search = $request->query('search');

        $queries = BookingRequest::with(['employee:id,emp_id,name,department_id', 'department:id,name', 'admin:id,name']);

        if ($status !== 'all') {
            $queries->where('status', $status);
        }
        if ($departmentId) {
            $queries->where('department_id', $departmentId);
        }
        if ($employeeId) {
            $queries->where('employee_id', $employeeId);
        }
        if ($search) {
            $queries->where(function ($q) use ($search) {
                $q->where('purpose', 'like', '%' . $search . '%')
                    ->orWhere('description', 'like', '%' . $search . '%');
            });
        }

        $queries->orderBy('requested_at', 'desc');

        $requests = $queries->paginate(15);

        return response()->json([
            'success' => true,
            'data' => $requests->map(function ($request) {
                return [
                    'id' => $request->id,
                    'request_number' => $request->request_number ?? 'BR-' . str_pad($request->id, 6, '0', STR_PAD_LEFT),
                    'employee' => $request->employee ? $request->employee->name : null,
                    'department' => $request->department ? $request->department->name : null,
                    'purpose' => $request->purpose,
                    'status' => $request->status,
                    'requested_at' => $request->requested_at,
                ];
            }),
            'pagination' => [
                'total' => $requests->total(),
                'per_page' => $requests->perPage(),
            ],
        ]);
    }

    public function show($id): JsonResponse
    {
        $user = Auth::user();

        if (!$user->isAdmin() && !$user->isSuperAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. Admin privileges required.',
            ], 403);
        }

        $bookingRequest = BookingRequest::with(['employee', 'department:id,name', 'admin', 'items.resourceUnit.resource'])->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => [
                'id' => $bookingRequest->id,
                'request_number' => $bookingRequest->request_number ?? 'BR-' . str_pad($bookingRequest->id, 6, '0', STR_PAD_LEFT),
                'employee' => $bookingRequest->employee ? [
                    'id' => $bookingRequest->employee->id,
                    'emp_id' => $bookingRequest->employee->emp_id,
                    'name' => $bookingRequest->employee->name,
                    'role' => $bookingRequest->employee->role,
                    'department_id' => $bookingRequest->employee->department_id,
                ] : null,
                'department' => $bookingRequest->department ? $bookingRequest->department->name : null,
                'purpose' => $bookingRequest->purpose,
                'description' => $bookingRequest->description,
                'status' => $bookingRequest->status,
                'requested_at' => $bookingRequest->requested_at,
                'approved_at' => $bookingRequest->approved_at,
                'rejected_at' => $bookingRequest->rejected_at,
                'cancelled_at' => $bookingRequest->cancelled_at,
                'completed_at' => $bookingRequest->completed_at,
                'expires_at' => $bookingRequest->expires_at,
                'items' => $bookingRequest->items->map(function ($item) {
                    return [
                        'id' => $item->id,
                        'resource_unit' => $item->resourceUnit ? [
                            'id' => $item->resourceUnit->id,
                            'unit_number' => $item->resourceUnit->unit_number,
                            'resource_type' => $item->resourceUnit->resource->resource_type,
                        ] : null,
                        'booking_start' => $item->booking_start,
                        'booking_end' => $item->booking_end,
                        'status' => $item->status,
                    ];
                }),
            ],
        ]);
    }
}