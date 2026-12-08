<?php

namespace Database\Factories;

use App\Models\LeavePeriod;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<LeavePeriod>
 */
class LeavePeriodFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'leave_type_id' => null,
            'max_days' => 12,
            'issued_date' => now()->startOfYear()->toDateString(),
            'period_start' => now()->startOfYear()->toDateString(),
            'period_end' => now()->endOfYear()->toDateString(),
        ];
    }
}
