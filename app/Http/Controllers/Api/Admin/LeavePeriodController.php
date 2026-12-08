<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\LeaveBalance;
use App\Models\LeavePeriod;
use App\Models\LeaveType;
use App\Models\User;
use App\Services\LeaveBalanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class LeavePeriodController extends Controller
{
    public function __construct(private readonly LeaveBalanceService $balanceService) {}

    public function index(Request $request): JsonResponse
    {
        $userId = $request->query('user_id');
        $statusFilter = $request->query('status');
        $periodId = $request->query('leave_period_id');

        $periods = LeavePeriod::query()
            ->with(['leaveType:id,name,color,deducts_balance', 'leaveBalances:id,leave_period_id,used_days'])
            ->orderByDesc('period_start')
            ->get();

        $serializedPeriods = $periods->map(
            fn (LeavePeriod $period): array => $this->balanceService->serializePeriod($period),
        )->values();

        $balances = LeaveBalance::query()
            ->with(['user:id,name,email,role', 'leaveType:id,name,color,deducts_balance'])
            ->when($userId, fn ($query) => $query->where('user_id', $userId))
            ->when($periodId, fn ($query) => $query->where('leave_period_id', $periodId))
            ->orderByDesc('period_start')
            ->orderBy('user_id')
            ->get();

        $serializedBalances = collect($this->balanceService->serializeBalances($balances))
            ->when(
                in_array($statusFilter, ['active', 'upcoming', 'expired'], true),
                fn ($collection) => $collection->where('status_code', $statusFilter)->values(),
            )
            ->values();

        return response()->json([
            'periods' => $serializedPeriods,
            'balances' => $serializedBalances,
            'employees' => User::query()->orderBy('name')->get(['id', 'name', 'email', 'role']),
            'leaveTypes' => LeaveType::query()->where('deducts_balance', true)->orderBy('name')->get(['id', 'name', 'color', 'deducts_balance']),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'leave_type_id' => ['nullable', 'integer', 'exists:leave_types,id'],
            'max_days' => ['required', 'integer', 'min:0', 'max:365'],
            'issued_date' => ['required', 'date_format:Y-m-d'],
            'period_start' => ['required', 'date_format:Y-m-d'],
            'period_end' => ['required', 'date_format:Y-m-d', 'after_or_equal:period_start'],
        ]);

        $period = LeavePeriod::create([
            'leave_type_id' => $data['leave_type_id'] ?? null,
            'max_days' => (int) $data['max_days'],
            'issued_date' => $data['issued_date'],
            'period_start' => $data['period_start'],
            'period_end' => $data['period_end'],
        ]);

        $this->balanceService->syncPeriodToAllUsers($period);

        return response()->json([
            'message' => 'Saldo dan periode cuti global berhasil ditetapkan untuk seluruh karyawan.',
            'leavePeriod' => $this->balanceService->serializePeriod(
                $period->fresh(['leaveType:id,name,color,deducts_balance', 'leaveBalances:id,leave_period_id,used_days']),
            ),
        ], 201);
    }

    public function update(Request $request, LeavePeriod $leavePeriod): JsonResponse
    {
        $data = $request->validate([
            'leave_type_id' => ['nullable', 'integer', 'exists:leave_types,id'],
            'max_days' => ['required', 'integer', 'min:0', 'max:365'],
            'issued_date' => ['required', 'date_format:Y-m-d'],
            'period_start' => ['required', 'date_format:Y-m-d'],
            'period_end' => ['required', 'date_format:Y-m-d', 'after_or_equal:period_start'],
        ]);

        $maxUsed = (int) $leavePeriod->leaveBalances()->max('used_days');

        if ((int) $data['max_days'] < $maxUsed) {
            throw ValidationException::withMessages([
                'max_days' => ["Jumlah maksimal cuti tidak boleh lebih kecil dari pemakaian tertinggi karyawan pada periode ini ({$maxUsed} hari)."],
            ]);
        }

        $leavePeriod->update([
            'leave_type_id' => array_key_exists('leave_type_id', $data) ? $data['leave_type_id'] : $leavePeriod->leave_type_id,
            'max_days' => (int) $data['max_days'],
            'issued_date' => $data['issued_date'],
            'period_start' => $data['period_start'],
            'period_end' => $data['period_end'],
        ]);

        $this->balanceService->syncPeriodToAllUsers($leavePeriod->fresh());

        return response()->json([
            'message' => 'Saldo dan periode cuti global berhasil diperbarui untuk seluruh karyawan.',
            'leavePeriod' => $this->balanceService->serializePeriod(
                $leavePeriod->fresh(['leaveType:id,name,color,deducts_balance', 'leaveBalances:id,leave_period_id,used_days']),
            ),
        ]);
    }
}
