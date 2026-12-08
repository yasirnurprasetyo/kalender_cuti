<?php

namespace Tests\Feature;

use App\Models\LeaveBalance;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LeaveRequestWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_employee_can_submit_and_admin_can_approve_a_leave_request_and_update_balance(): void
    {
        $employee = User::factory()->create(['role' => 'employee', 'leave_balance' => 12]);
        $admin = User::factory()->create(['role' => 'admin']);
        $leaveType = LeaveType::create([
            'name' => 'Cuti Tahunan',
            'color' => '#5b7cfa',
            'deducts_balance' => true,
        ]);

        $balance = LeaveBalance::factory()->create([
            'user_id' => $employee->id,
            'max_days' => 12,
            'used_days' => 0,
            'remaining_days' => 12,
            'issued_date' => now()->subDay()->toDateString(),
            'period_start' => now()->toDateString(),
            'period_end' => now()->addDays(60)->toDateString(),
        ]);

        $start = now()->next('Monday')->toDateString();
        $end = now()->next('Monday')->addDay()->toDateString();

        $submission = $this->actingAs($employee)->postJson('/api/leave-requests', [
            'leave_type_id' => $leaveType->id,
            'start_date' => $start,
            'end_date' => $end,
            'reason' => 'Liburan keluarga',
        ]);

        $submission->assertCreated()
            ->assertJsonPath('leaveRequest.total_days', 2)
            ->assertJsonPath('leaveRequest.leave_balance_id', $balance->id);

        $leave = LeaveRequest::firstOrFail();
        $this->assertSame(0, $balance->fresh()->used_days);
        $this->assertSame(12, $balance->fresh()->remaining_days);

        $this->actingAs($admin)
            ->patchJson("/api/leave-requests/{$leave->id}/review", ['status' => 'approved'])
            ->assertOk()
            ->assertJsonPath('leaveRequest.status', 'approved');

        $this->assertSame(2, $balance->fresh()->used_days);
        $this->assertSame(10, $balance->fresh()->remaining_days);
        $this->assertSame(10, $employee->fresh()->leave_balance);
    }

    public function test_employee_cannot_submit_overlapping_active_leave_dates(): void
    {
        $employee = User::factory()->create(['role' => 'employee']);
        $leaveType = LeaveType::create([
            'name' => 'Cuti Tahunan',
            'color' => '#5b7cfa',
            'deducts_balance' => true,
        ]);
        $balance = LeaveBalance::factory()->create([
            'user_id' => $employee->id,
            'issued_date' => now()->subDay()->toDateString(),
            'period_start' => now()->toDateString(),
            'period_end' => now()->addDays(60)->toDateString(),
        ]);
        $start = now()->next('Monday')->toDateString();
        LeaveRequest::create([
            'user_id' => $employee->id,
            'leave_type_id' => $leaveType->id,
            'leave_balance_id' => $balance->id,
            'start_date' => $start,
            'end_date' => $start,
            'total_days' => 1,
            'reason' => 'Agenda keluarga',
            'status' => 'pending',
        ]);

        $this->actingAs($employee)
            ->postJson('/api/leave-requests', [
                'leave_type_id' => $leaveType->id,
                'start_date' => $start,
                'end_date' => $start,
                'reason' => 'Agenda lain',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('start_date');
    }

    public function test_employee_cannot_reserve_more_leave_days_than_the_available_balance(): void
    {
        $employee = User::factory()->create(['role' => 'employee']);
        $leaveType = LeaveType::create([
            'name' => 'Cuti Tahunan',
            'color' => '#5b7cfa',
            'deducts_balance' => true,
        ]);
        LeaveBalance::factory()->create([
            'user_id' => $employee->id,
            'max_days' => 1,
            'used_days' => 0,
            'remaining_days' => 1,
            'issued_date' => now()->subDay()->toDateString(),
            'period_start' => now()->toDateString(),
            'period_end' => now()->addDays(60)->toDateString(),
        ]);
        $start = now()->next('Monday')->toDateString();
        $end = now()->next('Monday')->addDay()->toDateString();

        $this->actingAs($employee)
            ->postJson('/api/leave-requests', [
                'leave_type_id' => $leaveType->id,
                'start_date' => $start,
                'end_date' => $end,
                'reason' => 'Liburan keluarga',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('leave_type_id');

        $this->assertDatabaseCount('leave_requests', 0);
    }

    public function test_employee_cannot_submit_leave_outside_balance_period(): void
    {
        $employee = User::factory()->create(['role' => 'employee']);
        $leaveType = LeaveType::create([
            'name' => 'Cuti Tahunan',
            'color' => '#5b7cfa',
            'deducts_balance' => true,
        ]);
        LeaveBalance::factory()->create([
            'user_id' => $employee->id,
            'max_days' => 12,
            'used_days' => 0,
            'remaining_days' => 12,
            'issued_date' => now()->subDay()->toDateString(),
            'period_start' => now()->toDateString(),
            'period_end' => now()->addDays(3)->toDateString(),
        ]);

        $start = now()->addDays(20)->next('Monday')->toDateString();

        $this->actingAs($employee)
            ->postJson('/api/leave-requests', [
                'leave_type_id' => $leaveType->id,
                'start_date' => $start,
                'end_date' => $start,
                'reason' => 'Cuti di luar periode',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('start_date');
    }

    public function test_employee_cannot_submit_leave_when_balance_is_not_issued_yet(): void
    {
        $employee = User::factory()->create(['role' => 'employee']);
        $leaveType = LeaveType::create([
            'name' => 'Cuti Tahunan',
            'color' => '#5b7cfa',
            'deducts_balance' => true,
        ]);
        LeaveBalance::factory()->create([
            'user_id' => $employee->id,
            'max_days' => 12,
            'used_days' => 0,
            'remaining_days' => 12,
            'issued_date' => now()->addDays(5)->toDateString(),
            'period_start' => now()->toDateString(),
            'period_end' => now()->addDays(60)->toDateString(),
        ]);

        $start = now()->next('Monday')->toDateString();

        $this->actingAs($employee)
            ->postJson('/api/leave-requests', [
                'leave_type_id' => $leaveType->id,
                'start_date' => $start,
                'end_date' => $start,
                'reason' => 'Cuti sebelum terbit',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('start_date');
    }

    public function test_employee_cannot_submit_leave_when_balance_period_is_expired(): void
    {
        $employee = User::factory()->create(['role' => 'employee']);
        $leaveType = LeaveType::create([
            'name' => 'Cuti Tahunan',
            'color' => '#5b7cfa',
            'deducts_balance' => true,
        ]);
        LeaveBalance::factory()->create([
            'user_id' => $employee->id,
            'max_days' => 12,
            'used_days' => 0,
            'remaining_days' => 12,
            'issued_date' => now()->subDays(30)->toDateString(),
            'period_start' => now()->subDays(30)->toDateString(),
            'period_end' => now()->subDay()->toDateString(),
        ]);

        $start = now()->next('Monday')->toDateString();

        $this->actingAs($employee)
            ->postJson('/api/leave-requests', [
                'leave_type_id' => $leaveType->id,
                'start_date' => $start,
                'end_date' => $start,
                'reason' => 'Cuti saldo kedaluwarsa',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('start_date');
    }

    public function test_employee_cannot_review_another_leave_request(): void
    {
        $employee = User::factory()->create(['role' => 'employee']);
        $otherEmployee = User::factory()->create(['role' => 'employee']);
        $leaveType = LeaveType::create([
            'name' => 'Cuti Tahunan',
            'color' => '#5b7cfa',
            'deducts_balance' => true,
        ]);
        $leave = LeaveRequest::create([
            'user_id' => $otherEmployee->id,
            'leave_type_id' => $leaveType->id,
            'start_date' => now()->addDays(4)->toDateString(),
            'end_date' => now()->addDays(4)->toDateString(),
            'total_days' => 1,
            'reason' => 'Agenda keluarga',
            'status' => 'pending',
        ]);

        $this->actingAs($employee)
            ->patchJson("/api/leave-requests/{$leave->id}/review", ['status' => 'approved'])
            ->assertForbidden();
    }
}
