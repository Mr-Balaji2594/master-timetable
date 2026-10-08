<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ResourceUnitRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Auth::check() && (Auth::user()->isAdmin() || Auth::user()->isSuperAdmin());
    }

    public function rules(): array
    {
        return [
            'status' => 'required|in:available,booked,maintenance,unavailable',
            'maintenance_until' => 'nullable|date|after_or_equal:maintenance_since',
        ];
    }

    public function messages(): array
    {
        return [
            'status.required' => 'Status is required.',
            'status.in' => 'Invalid status value.',
            'maintenance_until.after_or_equal' => 'Maintenance until date must be after or equal to maintenance start date.',
        ];
    }
}