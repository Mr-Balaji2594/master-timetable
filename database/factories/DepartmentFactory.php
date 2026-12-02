<?php

namespace Database\Factories;

use App\Models\Department;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Department>
 */
class DepartmentFactory extends Factory
{
    protected $model = Department::class;

    public function definition(): array
    {
        return [
            'name' => fake()->unique()->words(2, true) . ' Department',
            'code' => strtoupper(fake()->unique()->bothify('DEPT-###')),
            'branch_code' => strtoupper(fake()->bothify('BR-##')),
            'staff_count' => 0,
        ];
    }
}
