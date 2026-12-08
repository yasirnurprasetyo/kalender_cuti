<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\LeaveBalanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class EmployeeController extends Controller
{
    public function __construct(private readonly LeaveBalanceService $balanceService) {}

    public function index(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('search', ''));
        $role = $request->query('role');

        $employees = User::query()
            ->with(['leaveBalances' => fn ($query) => $query->with('leaveType:id,name')->orderByDesc('period_end')])
            ->when($search !== '', fn ($query) => $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            }))
            ->when(in_array($role, ['admin', 'employee', 'manager'], true), fn ($query) => $query->where('role', $role))
            ->orderBy('name')
            ->get();

        $data = $employees->map(function (User $employee): array {
            $activeBalances = $employee->leaveBalances->filter(
                fn ($balance) => $balance->periodStatusCode() === 'active',
            );

            return [
                'id' => $employee->id,
                'name' => $employee->name,
                'email' => $employee->email,
                'role' => $employee->role,
                'is_admin' => $employee->isAdmin(),
                'active_remaining_days' => (int) $activeBalances->sum('remaining_days'),
                'active_max_days' => (int) $activeBalances->sum('max_days'),
                'active_used_days' => (int) $activeBalances->sum('used_days'),
                'balances_count' => $employee->leaveBalances->count(),
                'created_at' => $employee->created_at?->toDateString(),
            ];
        })->values();

        return response()->json([
            'employees' => $data,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')],
            'role' => ['required', Rule::in(['admin', 'employee'])],
            'password' => ['required', 'string', 'min:6', 'max:255'],
        ]);

        $employee = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'role' => $data['role'],
            'password' => $data['password'],
            'leave_balance' => 0,
        ]);

        $this->balanceService->provisionMissingGlobalBalancesForUser($employee);

        return response()->json([
            'message' => 'Karyawan berhasil ditambahkan.',
            'employee' => $employee->fresh()->only(['id', 'name', 'email', 'role']),
        ], 201);
    }

    public function update(Request $request, User $employee): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($employee->id)],
            'role' => ['required', Rule::in(['admin', 'employee'])],
            'password' => ['nullable', 'string', 'min:6', 'max:255'],
        ]);

        if ($employee->id === $request->user()->id && $data['role'] !== 'admin') {
            throw ValidationException::withMessages([
                'role' => ['Anda tidak dapat mengubah peran akun admin Anda sendiri menjadi karyawan.'],
            ]);
        }

        $payload = [
            'name' => $data['name'],
            'email' => $data['email'],
            'role' => $data['role'],
        ];

        if (! empty($data['password'])) {
            $payload['password'] = $data['password'];
        }

        $employee->update($payload);

        return response()->json([
            'message' => 'Data karyawan berhasil diperbarui.',
            'employee' => $employee->only(['id', 'name', 'email', 'role']),
        ]);
    }
}
