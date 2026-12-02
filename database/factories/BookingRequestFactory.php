<?php

namespace Database\Factories;

use App\Models\BookingRequest;
use App\Models\Employee;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<BookingRequest>
 */
class BookingRequestFactory extends Factory
{
    protected $model = BookingRequest::class;

    public function definition(): array
    {
        return [
            'request_number' => strtoupper(fake()->unique()->bothify('BR-####-????')),
            'employee_id' => Employee::factory(),
            'purpose' => fake()->sentence(4),
            'description' => fake()->paragraph(),
            'status' => 'pending_approval',
            'requested_at' => now(),
        ];
    }
}
