<?php

namespace Database\Factories;

use App\Models\Resource;
use App\Models\ResourceUnit;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ResourceUnit>
 */
class ResourceUnitFactory extends Factory
{
    protected $model = ResourceUnit::class;

    public function definition(): array
    {
        return [
            'resource_id' => Resource::factory(),
            'unit_number' => strtoupper(fake()->unique()->bothify('UNIT-###')),
            'status' => 'available',
        ];
    }
}
