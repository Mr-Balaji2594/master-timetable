<?php

namespace App\Http\Requests;

use App\Models\AcademicCalendar;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Validator;

class BookingRequestRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Auth::check();
    }

    public function rules(): array
    {
        return [
            'resource_type' => 'required|string|in:auditorium,smart_room,handheld_projector',
            'resource_unit_ids' => 'required|array|min:1',
            'resource_unit_ids.*' => 'distinct|integer|exists:resource_units,id',
            'day' => 'required|string|in:1,2,3,4,5,6',
            'period' => 'required|string|in:1,2,3,4,5,6,7,8,9,10,11,12',
            'period_to' => 'nullable|string|in:1,2,3,4,5,6,7,8,9,10,11,12',
            'date' => 'required|date|after_or_equal:tomorrow|date_format:Y-m-d',
            'start_time' => 'required|date_format:H:i',
            'end_time' => 'required|date_format:H:i|after:start_time',
            'purpose' => 'required|string|max:191',
            'description' => 'nullable|string|max:500',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            $period = $this->input('period');
            $periodTo = $this->input('period_to');
            if ($periodTo !== null && $periodTo !== '' && (int) $periodTo <= (int) $period) {
                $v->errors()->add('period_to', 'End period must be after start period.');
            }

            $date = $this->input('date');
            if (is_string($date) && $date !== '' && ! $v->errors()->has('date')) {
                $workingMap = AcademicCalendar::workingDayMap();
                if ($workingMap !== []) {
                    if (! isset($workingMap[$date])) {
                        $v->errors()->add('date', 'Selected date is not a working day in the Academic Calendar.');
                    } elseif ((string) $this->input('day') !== (string) $workingMap[$date]) {
                        $v->errors()->add('day', 'Day order does not match the Academic Calendar for the selected date.');
                    }
                }
            }
        });
    }

    public function messages(): array
    {
        return [
            'resource_type.required' => 'Resource type is required.',
            'resource_unit_ids.required' => 'At least one resource unit must be selected.',
            'resource_unit_ids.min' => 'At least one resource unit must be selected.',
            'resource_unit_ids.*.exists' => 'Selected resource unit is invalid.',
            'day.required' => 'Day order is required.',
            'day.in' => 'Invalid day order.',
            'period.required' => 'Period is required.',
            'period.in' => 'Invalid period.',
            'period_to.in' => 'Invalid end period.',
            'date.required' => 'Booking date is required.',
            'date.after_or_equal' => 'Booking date must be tomorrow or later.',
            'start_time.required' => 'Start time is required.',
            'end_time.required' => 'End time is required.',
            'end_time.after' => 'End time must be after start time.',
            'purpose.required' => 'Purpose is required.',
        ];
    }
}
