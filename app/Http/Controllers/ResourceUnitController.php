<?php

namespace App\Http\Controllers;

use App\Models\Resource;
use App\Models\ResourceUnit;
use Illuminate\Http\Request;
use Inertia\Inertia;
use App\Http\Requests\ResourceUnitRequest;

class ResourceUnitController extends Controller
{
    public function update(ResourceUnitRequest $request, ResourceUnit $resourceUnit)
    {
        $data = $request->validated();

        $resourceUnit->update([
            'status' => $data['status'],
            'maintenance_since' => $data['status'] === 'maintenance' && !$resourceUnit->maintenance_since
                ? now() : null,
            'maintenance_until' => $data['maintenance_until'] ?? null,
        ]);

        $statusText = match ($data['status']) {
            'available' => 'available',
            'booked' => 'booked',
            'maintenance' => 'under maintenance',
            'unavailable' => 'unavailable',
            default => $data['status'],
        };

        audit_log('resource_unit_update', "Updated resource unit: {$resourceUnit->unit_number}, Status: {$statusText}");

        return redirect()->back()->with('success', "Resource unit {$resourceUnit->unit_number} updated successfully");
    }

    public function markMaintenance(ResourceUnit $resourceUnit, Request $request)
    {
        $resourceUnit->update([
            'status' => 'maintenance',
            'maintenance_since' => now(),
            'maintenance_until' => $request->get('maintenance_until') ?? null,
        ]);

        audit_log('resource_unit_maintenance', "Marked resource unit: {$resourceUnit->unit_number} under maintenance");

        return redirect()->back()->with('success', "Resource unit {$resourceUnit->unit_number} marked under maintenance");
    }

    public function activate(ResourceUnit $resourceUnit)
    {
        $resourceUnit->update(['status' => 'available']);

        audit_log('resource_unit_activate', "Activated resource unit: {$resourceUnit->unit_number}");

        return redirect()->back()->with('success', "Resource unit {$resourceUnit->unit_number} activated");
    }

    public function deactivate(ResourceUnit $resourceUnit)
    {
        $resourceUnit->update(['status' => 'unavailable']);

        audit_log('resource_unit_deactivate', "Deactivated resource unit: {$resourceUnit->unit_number}");

        return redirect()->back()->with('success', "Resource unit {$resourceUnit->unit_number} deactivated");
    }
}