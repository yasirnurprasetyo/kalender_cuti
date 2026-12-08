<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\LeaveBalance;
use App\Models\LeaveType;
use App\Models\User;
use App\Services\LeaveBalanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class LeaveBalanceController extends Controller
{
    public function __construct(private readonly LeaveBalanceService $balanceService) {}

    public function index(Request $request): JsonResponse
    {
        $userId = $request->query('user_id');
        $statusFilter = $request->query('status');

        $balances = LeaveBalance::query()
            ->with(['user:id,name,email,role', 'leaveType:id,name,color,deducts_balance'])
            ->when($userId, fn ($query) => $query->where('user_id', $userId))
            ->orderByDesc('period_start')
            ->orderBy('user_id')
            ->get();

        $serialized = collect($this->balanceService->serializeBalances($balances))
            ->when(
                in_array($statusFilter, ['active', 'upcoming', 'expired'], true),
                fn ($collection) => $collection->where('status_code', $statusFilter)->values(),
            )
            ->values();

        return response()->json([
            'balances' => $serialized,
            'employees' => User::query()->orderBy('name')->get(['id', 'name', 'email', 'role']),
            'leaveTypes' => LeaveType::query()->where('deducts_balance', true)->orderBy('name')->get(['id', 'name', 'color', 'deducts_balance']),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'leave_type_id' => ['nullable', 'integer', 'exists:leave_types,id'],
            'max_days' => ['required', 'integer', 'min:0', 'max:365'],
            'used_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'issued_date' => ['required', 'date_format:Y-m-d'],
            'period_start' => ['required', 'date_format:Y-m-d'],
            'period_end' => ['required', 'date_format:Y-m-d', 'after_or_equal:period_start'],
        ]);

        $usedDays = (int) ($data['used_days'] ?? 0);

        if ($usedDays > (int) $data['max_days']) {
            throw ValidationException::withMessages([
                'used_days' => ['Cuti terpakai tidak boleh melebihi jumlah maksimal cuti.'],
            ]);
        }

        $balance = LeaveBalance::create([
            'user_id' => $data['user_id'],
            'leave_type_id' => $data['leave_type_id'] ?? null,
            'max_days' => (int) $data['max_days'],
            'used_days' => $usedDays,
            'remaining_days' => (int) $data['max_days'] - $usedDays,
            'issued_date' => $data['issued_date'],
            'period_start' => $data['period_start'],
            'period_end' => $data['period_end'],
        ]);

        $this->balanceService->syncUserLeaveBalance($balance->user_id);

        return response()->json([
            'message' => 'Saldo dan periode cuti berhasil ditetapkan.',
            'leaveBalance' => $this->balanceService->serializeBalance($balance->load(['user:id,name,email', 'leaveType:id,name'])),
        ], 201);
    }

    public function update(Request $request, LeaveBalance $leaveBalance): JsonResponse
    {
        $data = $request->validate([
            'user_id' => ['sometimes', 'integer', 'exists:users,id'],
            'leave_type_id' => ['nullable', 'integer', 'exists:leave_types,id'],
            'max_days' => ['required', 'integer', 'min:0', 'max:365'],
            'used_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'issued_date' => ['required', 'date_format:Y-m-d'],
            'period_start' => ['required', 'date_format:Y-m-d'],
            'period_end' => ['required', 'date_format:Y-m-d', 'after_or_equal:period_start'],
        ]);

        $usedDays = array_key_exists('used_days', $data) && $data['used_days'] !== null
            ? (int) $data['used_days']
            : $leaveBalance->used_days;

        if ((int) $data['max_days'] < $usedDays) {
            throw ValidationException::withMessages([
                'max_days' => ["Jumlah maksimal cuti tidak boleh lebih kecil dari cuti yang sudah terpakai ({$usedDays} hari)."],
            ]);
        }

        $previousUserId = $leaveBalance->user_id;
        $newUserId = (int) ($data['user_id'] ?? $leaveBalance->user_id);

        $leaveBalance->update([
            'user_id' => $newUserId,
            'leave_type_id' => array_key_exists('leave_type_id', $data) ? $data['leave_type_id'] : $leaveBalance->leave_type_id,
            'max_days' => (int) $data['max_days'],
            'used_days' => $usedDays,
            'remaining_days' => (int) $data['max_days'] - $usedDays,
            'issued_date' => $data['issued_date'],
            'period_start' => $data['period_start'],
            'period_end' => $data['period_end'],
        ]);

        $this->balanceService->syncUserLeaveBalance($newUserId);
        if ($previousUserId !== $newUserId) {
            $this->balanceService->syncUserLeaveBalance($previousUserId);
        }

        return response()->json([
            'message' => 'Saldo dan periode cuti berhasil diperbarui.',
            'leaveBalance' => $this->balanceService->serializeBalance($leaveBalance->fresh(['user:id,name,email', 'leaveType:id,name'])),
        ]);
    }
}
