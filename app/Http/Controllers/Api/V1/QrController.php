<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\IssuedDocument;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class QrController extends Controller
{
    public function verify(Request $request): JsonResponse
    {
        $data = $request->validate([
            'payload' => 'required|string|max:500',
        ]);

        $raw = trim($data['payload']);

        // 1. Check issued document verification code if the table exists.
        try {
            if (Schema::hasTable('issued_documents')) {
                $doc = IssuedDocument::query()
                    ->where('verification_code', $raw)
                    ->orWhere('document_number', $raw)
                    ->first();

                if ($doc) {
                    return response()->json([
                        'success' => true,
                        'data' => [
                            'type' => 'document',
                            'valid' => true,
                            'title' => $doc->document_number ?? 'Verified Document',
                            'subtitle' => $doc->document_type ?? 'Issued Document',
                            'details' => [
                                'status' => $doc->status ?? 'verified',
                            ],
                        ],
                    ]);
                }
            }
        } catch (\Throwable) {
            // Fall through to employee lookup.
        }

        // 2. Check Employee ID lookup (e.g. "EMP001" or "EMP:EMP001").
        $empCode = preg_replace('/^EMP:/i', '', $raw);
        $employee = Employee::query()
            ->with('department:id,name')
            ->where('emp_id', $empCode)
            ->first();

        if ($employee) {
            return response()->json([
                'success' => true,
                'data' => [
                    'type' => 'employee',
                    'valid' => (bool) $employee->is_active,
                    'title' => $employee->name,
                    'subtitle' => ($employee->designation ?: $employee->role) . ' • ' . ($employee->department?->name ?? 'College'),
                    'details' => [
                        'emp_id' => $employee->emp_id,
                        'status' => $employee->is_active ? 'Active' : 'Inactive',
                    ],
                ],
            ]);
        }

        return response()->json([
            'success' => false,
            'message' => 'QR code not recognized as an active employee ID or issued document.',
            'data' => [
                'type' => 'unknown',
                'valid' => false,
                'raw' => $raw,
            ],
        ], 404);
    }
}
