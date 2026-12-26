<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DirectoryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $search = trim((string) scalar_input('search', ''));
        $departmentId = $request->query('department_id');

        $query = Employee::query()
            ->with(['department:id,name'])
            ->where('is_active', true)
            ->orderBy('name');

        if ($departmentId !== null && is_numeric($departmentId)) {
            $query->where('department_id', (int) $departmentId);
        }

        if ($search !== '') {
            $escaped = like_escape($search);
            $query->where(function ($q) use ($escaped) {
                $q->where('name', 'like', "%{$escaped}%")
                    ->orWhere('emp_id', 'like', "%{$escaped}%")
                    ->orWhere('designation', 'like', "%{$escaped}%")
                    ->orWhere('email', 'like', "%{$escaped}%");
            });
        }

        $items = $query->limit(100)->get()->map(fn (Employee $emp) => [
            'id' => $emp->id,
            'emp_id' => $emp->emp_id,
            'name' => $emp->name,
            'designation' => $emp->designation,
            'role' => $emp->role,
            'department_id' => $emp->department_id,
            'department_name' => $emp->department?->name,
            'email' => $emp->email,
            'phone' => $emp->phone,
        ])->values();

        return response()->json([
            'success' => true,
            'data' => $items,
        ]);
    }
}
