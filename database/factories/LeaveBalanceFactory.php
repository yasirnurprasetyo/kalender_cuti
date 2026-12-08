<?php

namespace Database\Factories;

use App\Models\LeaveBalance;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<LeaveBalance>
 */
class LeaveBalanceFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $maxDays = 12;

        return [
            'user_id' => User::factory(),
            'leave_type_id' => null,
            'max_days' => $maxDays,
            'used_days' => 0,
            'remaining_days' => $maxDays,
            'issued_date' => now()->startOfYear()->toDateString(),
            'period_start' => now()->startOfYear()->toDateString(),
            'period_end' => now()->endOfYear()->toDateString(),
        ];
    }
}
