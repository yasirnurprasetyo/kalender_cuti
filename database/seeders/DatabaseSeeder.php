<?php

namespace Database\Seeders;

use App\Models\LeavePeriod;
use App\Models\LeaveType;
use App\Models\User;
use App\Services\LeaveBalanceService;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        LeaveType::upsert([
            ['name' => 'Cuti Tahunan', 'color' => '#5b7cfa', 'deducts_balance' => true],
            ['name' => 'Cuti Sakit', 'color' => '#e67e53', 'deducts_balance' => true],
            ['name' => 'Cuti Darurat', 'color' => '#a855f7', 'deducts_balance' => true],
            ['name' => 'Izin Khusus', 'color' => '#64748b', 'deducts_balance' => false],
        ], ['name'], ['color', 'deducts_balance']);

        User::firstOrCreate(
            ['email' => 'admin@cuti.test'],
            ['name' => 'Rina Admin', 'password' => 'password', 'role' => 'admin', 'leave_balance' => 12],
        );

        User::firstOrCreate(
            ['email' => 'manager@cuti.test'],
            ['name' => 'Rina Manager', 'password' => 'password', 'role' => 'manager', 'leave_balance' => 12],
        );

        User::firstOrCreate(
            ['email' => 'employee@cuti.test'],
            ['name' => 'Andi Karyawan', 'password' => 'password', 'role' => 'employee', 'leave_balance' => 12],
        );

        $period = LeavePeriod::firstOrCreate(
            [
                'leave_type_id' => null,
                'period_start' => now()->startOfYear()->toDateString(),
                'period_end' => now()->endOfYear()->toDateString(),
            ],
            [
                'max_days' => 12,
                'issued_date' => now()->startOfYear()->toDateString(),
            ],
        );

        app(LeaveBalanceService::class)->syncPeriodToAllUsers($period);
    }
}
