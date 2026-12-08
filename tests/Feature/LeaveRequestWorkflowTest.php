<?php

namespace Tests\Feature;

use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LeaveRequestWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_employee_can_submit_and_manager_can_approve_a_leave_request(): void
    {
        $employee = User::factory()->create(['leave_balance' => 12]);
        $manager = User::factory()->create(['role' => 'manager']);
        $leaveType = LeaveType::create([
            'name' => 'Cuti Tahunan',
            'color' => '#5b7cfa',
            'deducts_balance' => true,
        ]);
        $start = now()->next('Monday')->toDateString();
        $end = now()->next('Tuesday')->toDateString();

        $submission = $this->actingAs($employee)->postJson('/api/leave-requests', [
            'leave_type_id' => $leaveType->id,
            'start_date' => $start,
            'end_date' => $end,
            'reason' => 'Liburan keluarga',
        ]);

        $submission->assertCreated()->assertJsonPath('leaveRequest.total_days', 2);
        $leave = LeaveRequest::firstOrFail();
        $this->assertSame(12, $employee->fresh()->leave_balance);

        $this->actingAs($manager)
            ->patchJson("/api/leave-requests/{$leave->id}/review", ['status' => 'approved'])
            ->assertOk()
            ->assertJsonPath('leaveRequest.status', 'approved');

        $this->assertSame(10, $employee->fresh()->leave_balance);
    }

    public function test_employee_cannot_submit_overlapping_active_leave_dates(): void
    {
        $employee = User::factory()->create();
        $leaveType = LeaveType::create([
            'name' => 'Cuti Tahunan',
            'color' => '#5b7cfa',
            'deducts_balance' => true,
        ]);
        $start = now()->next('Monday')->toDateString();
        LeaveRequest::create([
            'user_id' => $employee->id,
            'leave_type_id' => $leaveType->id,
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
        $employee = User::factory()->create(['leave_balance' => 1]);
        $leaveType = LeaveType::create([
            'name' => 'Cuti Tahunan',
            'color' => '#5b7cfa',
            'deducts_balance' => true,
        ]);
        $start = now()->next('Monday')->toDateString();
        $end = now()->next('Tuesday')->toDateString();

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

    public function test_employee_cannot_review_another_leave_request(): void
    {
        $employee = User::factory()->create();
        $otherEmployee = User::factory()->create();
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
