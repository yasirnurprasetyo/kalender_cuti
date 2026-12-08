<?php

namespace Tests\Feature;

use App\Models\LeaveBalance;
use App\Models\LeavePeriod;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminModuleTest extends TestCase
{
    use RefreshDatabase;

    public function test_non_admin_cannot_access_admin_endpoints(): void
    {
        $employee = User::factory()->create(['role' => 'employee']);

        $this->actingAs($employee)->getJson('/api/admin/employees')->assertForbidden();
        $this->actingAs($employee)->postJson('/api/admin/employees', [])->assertForbidden();
        $this->actingAs($employee)->getJson('/api/admin/leave-periods')->assertForbidden();
        $this->actingAs($employee)->postJson('/api/admin/leave-periods', [])->assertForbidden();
        $this->actingAs($employee)->getJson('/api/admin/leave-balances')->assertForbidden();
        $this->actingAs($employee)->postJson('/api/admin/leave-balances', [])->assertForbidden();
        $this->actingAs($employee)->getJson('/api/admin/leave-requests')->assertForbidden();
    }

    public function test_admin_can_list_create_and_update_employees(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);

        $createResponse = $this->actingAs($admin)->postJson('/api/admin/employees', [
            'name' => 'Budi Santoso',
            'email' => 'budi@cuti.test',
            'role' => 'employee',
            'password' => 'secret123',
        ]);

        $createResponse->assertCreated()
            ->assertJsonPath('employee.name', 'Budi Santoso')
            ->assertJsonPath('employee.role', 'employee');

        $employee = User::where('email', 'budi@cuti.test')->firstOrFail();

        $this->actingAs($admin)->putJson("/api/admin/employees/{$employee->id}", [
            'name' => 'Budi Wijaya',
            'email' => 'budi.wijaya@cuti.test',
            'role' => 'admin',
        ])->assertOk()
            ->assertJsonPath('employee.name', 'Budi Wijaya')
            ->assertJsonPath('employee.role', 'admin');

        $this->actingAs($admin)->getJson('/api/admin/employees?search=Wijaya')
            ->assertOk()
            ->assertJsonCount(1, 'employees')
            ->assertJsonPath('employees.0.email', 'budi.wijaya@cuti.test');

        $this->actingAs($admin)->putJson("/api/admin/employees/{$admin->id}", [
            'name' => $admin->name,
            'email' => $admin->email,
            'role' => 'employee',
        ])->assertUnprocessable()->assertJsonValidationErrors('role');
    }

    public function test_admin_can_create_update_and_monitor_leave_balances_with_period_statuses(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $employee = User::factory()->create(['role' => 'employee']);

        $activeResponse = $this->actingAs($admin)->postJson('/api/admin/leave-balances', [
            'user_id' => $employee->id,
            'leave_type_id' => null,
            'max_days' => 12,
            'issued_date' => now()->subDay()->toDateString(),
            'period_start' => now()->subDay()->toDateString(),
            'period_end' => now()->addDays(30)->toDateString(),
        ]);

        $activeResponse->assertCreated()
            ->assertJsonPath('leaveBalance.remaining_days', 12)
            ->assertJsonPath('leaveBalance.status', 'Aktif');

        LeaveBalance::factory()->create([
            'user_id' => $employee->id,
            'issued_date' => now()->addDays(10)->toDateString(),
            'period_start' => now()->addDays(10)->toDateString(),
            'period_end' => now()->addDays(60)->toDateString(),
        ]);

        LeaveBalance::factory()->create([
            'user_id' => $employee->id,
            'issued_date' => now()->subDays(60)->toDateString(),
            'period_start' => now()->subDays(60)->toDateString(),
            'period_end' => now()->subDays(2)->toDateString(),
        ]);

        $this->actingAs($admin)->getJson('/api/admin/leave-balances?status=active')
            ->assertOk()
            ->assertJsonCount(1, 'balances')
            ->assertJsonPath('balances.0.status', 'Aktif');

        $this->actingAs($admin)->getJson('/api/admin/leave-balances?status=upcoming')
            ->assertOk()
            ->assertJsonCount(1, 'balances')
            ->assertJsonPath('balances.0.status', 'Belum Berlaku');

        $this->actingAs($admin)->getJson('/api/admin/leave-balances?status=expired')
            ->assertOk()
            ->assertJsonCount(1, 'balances')
            ->assertJsonPath('balances.0.status', 'Kedaluwarsa');

        $activeBalance = LeaveBalance::findOrFail($activeResponse->json('leaveBalance.id'));
        $activeBalance->update(['used_days' => 4, 'remaining_days' => 8]);

        $this->actingAs($admin)->putJson("/api/admin/leave-balances/{$activeBalance->id}", [
            'user_id' => $employee->id,
            'leave_type_id' => null,
            'max_days' => 15,
            'issued_date' => $activeBalance->issued_date->toDateString(),
            'period_start' => $activeBalance->period_start->toDateString(),
            'period_end' => $activeBalance->period_end->toDateString(),
        ])->assertOk()
            ->assertJsonPath('leaveBalance.max_days', 15)
            ->assertJsonPath('leaveBalance.used_days', 4)
            ->assertJsonPath('leaveBalance.remaining_days', 11);

        $this->actingAs($admin)->putJson("/api/admin/leave-balances/{$activeBalance->id}", [
            'user_id' => $employee->id,
            'leave_type_id' => null,
            'max_days' => 2,
            'issued_date' => $activeBalance->issued_date->toDateString(),
            'period_start' => $activeBalance->period_start->toDateString(),
            'period_end' => $activeBalance->period_end->toDateString(),
        ])->assertUnprocessable()->assertJsonValidationErrors('max_days');
    }

    public function test_admin_approval_panel_updates_balance_on_approve_and_preserves_on_reject(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $employee = User::factory()->create(['role' => 'employee']);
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

        $firstLeave = LeaveRequest::create([
            'user_id' => $employee->id,
            'leave_type_id' => $leaveType->id,
            'leave_balance_id' => $balance->id,
            'start_date' => now()->next('Monday')->toDateString(),
            'end_date' => now()->next('Monday')->addDays(2)->toDateString(),
            'total_days' => 3,
            'reason' => 'Urusan keluarga',
            'status' => 'pending',
        ]);

        $secondLeave = LeaveRequest::create([
            'user_id' => $employee->id,
            'leave_type_id' => $leaveType->id,
            'leave_balance_id' => $balance->id,
            'start_date' => now()->addDays(14)->next('Monday')->toDateString(),
            'end_date' => now()->addDays(14)->next('Monday')->toDateString(),
            'total_days' => 1,
            'reason' => 'Keperluan pribadi',
            'status' => 'pending',
        ]);

        $this->actingAs($admin)->getJson('/api/admin/leave-requests?status=pending')
            ->assertOk()
            ->assertJsonPath('counts.pending', 2)
            ->assertJsonCount(2, 'requests');

        $this->actingAs($admin)->patchJson("/api/admin/leave-requests/{$firstLeave->id}/review", [
            'status' => 'approved',
        ])->assertOk()->assertJsonPath('leaveRequest.status', 'approved');

        $this->assertSame(3, $balance->fresh()->used_days);
        $this->assertSame(9, $balance->fresh()->remaining_days);

        $this->actingAs($admin)->patchJson("/api/admin/leave-requests/{$secondLeave->id}/review", [
            'status' => 'rejected',
        ])->assertOk()->assertJsonPath('leaveRequest.status', 'rejected');

        $this->assertSame(3, $balance->fresh()->used_days);
        $this->assertSame(9, $balance->fresh()->remaining_days);
    }

    public function test_employee_calendar_endpoint_exposes_balance_and_period_dates(): void
    {
        $employee = User::factory()->create(['role' => 'employee']);
        LeaveBalance::factory()->create([
            'user_id' => $employee->id,
            'max_days' => 14,
            'used_days' => 2,
            'remaining_days' => 12,
            'issued_date' => now()->subDay()->toDateString(),
            'period_start' => now()->startOfMonth()->toDateString(),
            'period_end' => now()->endOfMonth()->toDateString(),
        ]);

        $this->actingAs($employee)->getJson('/api/leave-requests')
            ->assertOk()
            ->assertJsonPath('user.leave_balance', 12)
            ->assertJsonPath('activeBalance.remaining_days', 12)
            ->assertJsonPath('activeBalance.period_start', now()->startOfMonth()->toDateString())
            ->assertJsonPath('activeBalance.period_end', now()->endOfMonth()->toDateString())
            ->assertJsonPath('activeBalance.status', 'Aktif');
    }

    public function test_admin_can_manage_global_leave_periods_and_provision_all_employees(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $employeeOne = User::factory()->create(['role' => 'employee']);

        $createPeriod = $this->actingAs($admin)->postJson('/api/admin/leave-periods', [
            'leave_type_id' => null,
            'max_days' => 12,
            'issued_date' => now()->subDay()->toDateString(),
            'period_start' => now()->subDay()->toDateString(),
            'period_end' => now()->addDays(60)->toDateString(),
        ]);

        $createPeriod->assertCreated()
            ->assertJsonPath('leavePeriod.max_days', 12)
            ->assertJsonPath('leavePeriod.status', 'Aktif')
            ->assertJsonPath('leavePeriod.employees_count', 2);

        $period = LeavePeriod::findOrFail($createPeriod->json('leavePeriod.id'));

        $this->assertDatabaseHas('leave_balances', [
            'leave_period_id' => $period->id,
            'user_id' => $employeeOne->id,
            'max_days' => 12,
            'remaining_days' => 12,
        ]);

        // Adding a new employee automatically provisions existing global periods
        $this->actingAs($admin)->postJson('/api/admin/employees', [
            'name' => 'Sari Baru',
            'email' => 'sari@cuti.test',
            'role' => 'employee',
            'password' => 'secret123',
        ])->assertCreated();

        $employeeTwo = User::where('email', 'sari@cuti.test')->firstOrFail();

        $this->assertDatabaseHas('leave_balances', [
            'leave_period_id' => $period->id,
            'user_id' => $employeeTwo->id,
            'max_days' => 12,
            'remaining_days' => 12,
        ]);

        // Simulate employeeOne already used 4 days in this global period
        LeaveBalance::where('leave_period_id', $period->id)
            ->where('user_id', $employeeOne->id)
            ->update(['used_days' => 4, 'remaining_days' => 8]);

        // Updating global max_days below highest used_days is rejected
        $this->actingAs($admin)->putJson("/api/admin/leave-periods/{$period->id}", [
            'leave_type_id' => null,
            'max_days' => 3,
            'issued_date' => $period->issued_date->toDateString(),
            'period_start' => $period->period_start->toDateString(),
            'period_end' => $period->period_end->toDateString(),
        ])->assertUnprocessable()->assertJsonValidationErrors('max_days');

        // Updating global max_days to 15 recalculates remaining_days for every employee
        $this->actingAs($admin)->putJson("/api/admin/leave-periods/{$period->id}", [
            'leave_type_id' => null,
            'max_days' => 15,
            'issued_date' => $period->issued_date->toDateString(),
            'period_start' => $period->period_start->toDateString(),
            'period_end' => $period->period_end->toDateString(),
        ])->assertOk()->assertJsonPath('leavePeriod.max_days', 15);

        $this->assertDatabaseHas('leave_balances', [
            'leave_period_id' => $period->id,
            'user_id' => $employeeOne->id,
            'max_days' => 15,
            'used_days' => 4,
            'remaining_days' => 11,
        ]);
        $this->assertDatabaseHas('leave_balances', [
            'leave_period_id' => $period->id,
            'user_id' => $employeeTwo->id,
            'max_days' => 15,
            'used_days' => 0,
            'remaining_days' => 15,
        ]);
    }
}
