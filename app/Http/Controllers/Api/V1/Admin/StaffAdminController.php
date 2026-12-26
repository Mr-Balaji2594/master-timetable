<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StaffAdminController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $search = trim((string) scalar_input('search', ''));
        $departmentId = $request->query('department_id');

        $query = Employee::query()
            ->with('department:id,name')
            ->orderBy('name');

        if (! $user->isAdmin() && ! $user->isPrincipal() && ! $user->isVicePrincipal()) {
            $query->whereIn('department_id', $user->managedDepartmentIds());
        }

        if ($departmentId !== null && is_numeric($departmentId)) {
            $query->where('department_id', (int) $departmentId);
        }

        if ($search !== '') {
            $escaped = like_escape($search);
            $query->where(function ($q) use ($escaped) {
                $q->where('name', 'like', "%{$escaped}%")
                    ->orWhere('emp_id', 'like', "%{$escaped}%")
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
            'is_active' => (bool) $emp->is_active,
            'has_totp' => $emp->hasTotpConfigured(),
            'can_manage' => $user->id !== $emp->id && $user->canManageAccount($emp),
        ])->values();

        return response()->json([
            'success' => true,
            'data' => $items,
        ]);
    }

    public function toggleStatus(Request $request, Employee $employee): JsonResponse
    {
        $user = $request->user();

        if ($user->id === $employee->id) {
            return response()->json([
                'success' => false,
                'message' => 'You cannot deactivate your own account.',
            ], 422);
        }

        if (! $user->canManageAccount($employee)) {
            return response()->json([
                'success' => false,
                'message' => 'You are not authorized to manage this account.',
            ], 403);
        }

        $employee->is_active = ! $employee->is_active;
        $employee->save();

        if (! $employee->is_active) {
            $employee->tokens()->delete();
        }

        $state = $employee->is_active ? 'activated' : 'deactivated';
        audit_log('employee_toggle_status_mobile', "Account {$employee->emp_id} {$state}");

        return response()->json([
            'success' => true,
            'message' => "Account {$state}.",
            'data' => [
                'id' => $employee->id,
                'is_active' => (bool) $employee->is_active,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal())) {
            return response()->json(['success' => false, 'message' => 'Not authorized to create staff accounts.'], 403);
        }

        $data = $request->validate([
            'emp_id' => 'required|string|max:40|unique:employees,emp_id',
            'name' => 'required|string|max:120',
            'department_id' => 'required|integer|exists:departments,id',
            'designation' => 'nullable|string|max:80',
            'role' => 'required|in:staff,office_admin,hod,vice_principal,principal,admin',
            'email' => 'nullable|email|max:120',
            'phone' => 'nullable|string|max:30',
            'password' => 'required|string|min:8|max:100',
        ]);

        if ($data['role'] === 'admin' && ! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Only admins can create admin accounts.'], 403);
        }

        $employee = Employee::create([
            'emp_id' => strtoupper(trim($data['emp_id'])),
            'name' => $data['name'],
            'department_id' => $data['department_id'],
            'designation' => $data['designation'] ?? null,
            'role' => $data['role'],
            'email' => $data['email'] ?? null,
            'phone' => $data['phone'] ?? null,
            'password' => \Illuminate\Support\Facades\Hash::make($data['password']),
            'is_active' => true,
            'must_change_password' => true,
        ]);

        audit_log('employee_create_mobile', "Created employee {$employee->emp_id}");

        return response()->json(['success' => true, 'message' => 'Employee created.', 'data' => ['id' => $employee->id]], 201);
    }

    public function update(Request $request, Employee $employee): JsonResponse
    {
        $user = $request->user();
        if (! $user->canManageAccount($employee)) {
            return response()->json(['success' => false, 'message' => 'Not authorized to edit this account.'], 403);
        }

        $data = $request->validate([
            'name' => 'sometimes|required|string|max:120',
            'department_id' => 'sometimes|required|integer|exists:departments,id',
            'designation' => 'nullable|string|max:80',
            'role' => 'sometimes|required|in:staff,office_admin,hod,vice_principal,principal,admin',
            'email' => 'nullable|email|max:120',
            'phone' => 'nullable|string|max:30',
        ]);

        if (isset($data['role']) && $data['role'] === 'admin' && ! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Only admins can assign admin role.'], 403);
        }

        $employee->fill($data)->save();
        audit_log('employee_update_mobile', "Updated employee {$employee->emp_id}");

        return response()->json(['success' => true, 'message' => 'Employee updated.', 'data' => ['id' => $employee->id]]);
    }

    public function destroy(Request $request, Employee $employee): JsonResponse
    {
        $user = $request->user();
        if ($user->id === $employee->id) {
            return response()->json(['success' => false, 'message' => 'You cannot delete your own account.'], 422);
        }
        if (! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Only admins can delete accounts.'], 403);
        }

        $empId = $employee->emp_id;
        $employee->tokens()->delete();
        $employee->delete();
        audit_log('employee_delete_mobile', "Deleted employee {$empId}");

        return response()->json(['success' => true, 'message' => 'Employee deleted.']);
    }
}
