<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Auth;

class ResourceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Auth::check() && Auth::user()->isAdmin();
    }

    public function rules(): array
    {
        return [
            'name' => 'required|string|max:191',
            'resource_type' => 'required|string|in:auditorium,smart_room,handheld_projector',
            'description' => 'nullable|string|max:500',
            'is_active' => 'nullable|boolean',
            'quantity' => 'required|integer|min:1|max:999',
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'Resource name is required.',
            'resource_type.required' => 'Resource type is required.',
            'resource_type.in' => 'Invalid resource type.',
            'quantity.required' => 'Quantity is required.',
            'quantity.min' => 'Quantity must be at least 1.',
            'quantity.max' => 'Quantity must not exceed 999.',
        ];
    }
}