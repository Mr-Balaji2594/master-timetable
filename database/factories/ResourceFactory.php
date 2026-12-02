<?php

namespace Database\Factories;

use App\Models\Resource;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Resource>
 */
class ResourceFactory extends Factory
{
    protected $model = Resource::class;

    public function definition(): array
    {
        return [
            'name' => fake()->unique()->words(2, true) . ' Resource',
            'resource_type' => fake()->randomElement(['auditorium', 'smart_room', 'handheld_projector']),
            'description' => fake()->sentence(),
            'is_active' => true,
            'quantity' => 1,
        ];
    }
}
