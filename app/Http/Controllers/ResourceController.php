<?php

namespace App\Http\Controllers;

use App\Models\Resource;
use App\Models\ResourceUnit;
use App\Models\BookingRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use App\Http\Requests\ResourceRequest;

class ResourceController extends Controller
{
    /**
     * Resource Booking page (staff/HOD/admin)
     */
    public function index()
    {
        $user = Auth::user();

        $resources = Resource::with(['units' => function ($query) {
            $query->select('id', 'resource_id', 'unit_number', 'status');
        }])->when(
            !$user->isAdmin() && !$user->isSuperAdmin(),
            fn($q) => $q->where('is_active', true)
        )->orderBy('name')->get();

        $myRequests = BookingRequest::with(['items.resourceUnit.resource'])
            ->where('employee_id', $user->id)
            ->orderBy('requested_at', 'desc')
            ->get()
            ->map(function ($request) {
                return [
                    'id' => $request->id,
                    'request_number' => $request->request_number ?? 'BR-' . str_pad($request->id, 6, '0', STR_PAD_LEFT),
                    'date' => $request->items->first()?->booking_start?->format('Y-m-d') ?? '-',
                    'time' => $request->items->first() ? ($request->items->first()->booking_start->format('H:i') . ' - ' . $request->items->first()->booking_end->format('H:i')) : '-',
                    'resources' => $request->items->map(fn($item) => $item->resourceUnit?->unit_number ?? '-')->implode(', '),
                    'purpose' => $request->purpose,
                    'status' => $request->status,
                    'requested_at' => $request->requested_at,
                ];
            });

        return Inertia::render('ResourceBooking/Index', [
            'resources' => $resources->map(function ($resource) {
                return [
                    'id' => $resource->id,
                    'name' => $resource->name,
                    'resource_type' => $resource->resource_type,
                    'description' => $resource->description,
                    'is_active' => $resource->is_active,
                    'quantity' => $resource->quantity,
                    'units' => $resource->units->map(function ($unit) {
                        return [
                            'id' => $unit->id,
                            'unit_number' => $unit->unit_number,
                            'status' => $unit->status,
                        ];
                    }),
                ];
            }),
            'myRequests' => $myRequests,
        ]);
    }

    /**
     * Admin resource management page
     */
    public function manage()
    {
        $resources = Resource::with(['units' => function ($query) {
            $query->select('id', 'resource_id', 'unit_number', 'status');
        }])->orderBy('resource_type')->orderBy('name')->get();

        return Inertia::render('ResourceBooking/Admin/ManageResources', [
            'resources' => $resources->map(function ($resource) {
                return [
                    'id' => $resource->id,
                    'name' => $resource->name,
                    'resource_type' => $resource->resource_type,
                    'description' => $resource->description,
                    'is_active' => $resource->is_active,
                    'quantity' => $resource->quantity,
                    'units_count' => $resource->units->count(),
                    'available_count' => $resource->units->where('status', 'available')->count(),
                    'units' => $resource->units->map(function ($unit) {
                        return [
                            'id' => $unit->id,
                            'unit_number' => $unit->unit_number,
                            'status' => $unit->status,
                        ];
                    }),
                ];
            }),
        ]);
    }

    /**
     * Store a new resource (admin)
     */
    public function store(ResourceRequest $request)
    {
        $data = $request->validated();

        $resource = Resource::create([
            'name' => $data['name'],
            'resource_type' => $data['resource_type'],
            'description' => $data['description'] ?? null,
            'is_active' => $data['is_active'] ?? true,
            'quantity' => $data['quantity'] ?? 1,
        ]);

        // Create resource units with custom prefix
        $prefix = strtoupper(substr(preg_replace('/[^a-zA-Z]/', '', $resource->name), 0, 4));
        for ($i = 1; $i <= $resource->quantity; $i++) {
            ResourceUnit::create([
                'resource_id' => $resource->id,
                'unit_number' => "{$prefix}-{$i}",
                'status' => 'available',
            ]);
        }

        audit_log('resource_create', "Created resource: {$resource->name} ({$resource->resource_type}), Quantity: {$resource->quantity}");

        return redirect()->route('resources.manage')->with('success', 'Resource created successfully');
    }

    /**
     * Update a resource (admin)
     */
    public function update(ResourceRequest $request, Resource $resource)
    {
        $data = $request->validated();

        $resource->update([
            'name' => $data['name'],
            'resource_type' => $data['resource_type'],
            'description' => $data['description'] ?? $resource->description,
            'is_active' => $data['is_active'] ?? $resource->is_active,
            'quantity' => $data['quantity'] ?? $resource->quantity,
        ]);

        // Sync units to match quantity
        $currentCount = $resource->units()->count();
        $requiredCount = $data['quantity'] ?? $resource->quantity;
        $prefix = strtoupper(substr(preg_replace('/[^a-zA-Z]/', '', $resource->name), 0, 4));

        if ($requiredCount > $currentCount) {
            // Add new units
            for ($i = $currentCount + 1; $i <= $requiredCount; $i++) {
                ResourceUnit::create([
                    'resource_id' => $resource->id,
                    'unit_number' => "{$prefix}-{$i}",
                    'status' => 'available',
                ]);
            }
        } elseif ($requiredCount < $currentCount) {
            // Remove excess available units (don't remove booked ones)
            $unitsToDelete = $resource->units()
                ->where('status', '!=', 'booked')
                ->skip($requiredCount)
                ->get();
            foreach ($unitsToDelete as $unit) {
                $unit->delete();
            }
        }

        audit_log('resource_update', "Updated resource: {$resource->name} ({$resource->resource_type}), Quantity: {$resource->quantity}");

        return redirect()->route('resources.manage')->with('success', 'Resource updated successfully');
    }

    /**
     * Delete a resource (admin)
     */
    public function destroy(Resource $resource)
    {
        // Only delete if no active bookings
        $hasBookings = $resource->units()->where('status', 'booked')->exists();
        if ($hasBookings) {
            return back()->withErrors(['error' => 'Cannot delete resource with active bookings.']);
        }

        $resource->units()->delete();
        $resource->delete();

        audit_log('resource_delete', "Deleted resource: {$resource->name}");

        return redirect()->route('resources.manage')->with('success', 'Resource deleted successfully');
    }
}
