<?php

namespace Database\Factories;

use App\Models\MaintenanceChange;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<MaintenanceChange>
 */
class MaintenanceChangeFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory()->specialist(),
            'subject' => 'Maximum Quantity per Item',
            'before' => '50 pieces',
            'after' => '100 pieces',
        ];
    }
}
