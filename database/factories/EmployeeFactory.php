<?php

namespace Database\Factories;

use App\Models\Department;
use App\Models\Employee;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;

/**
 * @extends Factory<Employee>
 */
class EmployeeFactory extends Factory
{
    protected $model = Employee::class;

    protected static ?string $password;

    public function definition(): array
    {
        return [
            'emp_id' => strtoupper(fake()->unique()->bothify('EMP-####')),
            'department_id' => Department::factory(),
            'name' => fake()->name(),
            'designation' => fake()->randomElement(['Assistant Professor', 'Associate Professor', 'Professor']),
            'mode' => 'regular',
            'email' => fake()->unique()->safeEmail(),
            'phone' => fake()->numerify('9#########'),
            'password' => static::$password ??= Hash::make('password'),
            'role' => 'staff',
            'is_active' => true,
            'must_change_password' => false,
        ];
    }

    public function admin(): static
    {
        return $this->state(fn () => ['role' => 'admin']);
    }

    public function principal(): static
    {
        return $this->state(fn () => ['role' => 'principal']);
    }

    public function hod(): static
    {
        return $this->state(fn () => ['role' => 'hod']);
    }

    public function inactive(): static
    {
        return $this->state(fn () => ['is_active' => false]);
    }
}
