<?php

namespace App\Services;

use App\Models\LeaveBalance;
use App\Models\LeavePeriod;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class LeaveBalanceService
{
    public function syncPeriodToAllUsers(LeavePeriod $period): void
    {
        DB::transaction(function () use ($period): void {
            $userIds = User::query()->pluck('id');
            $existingByUser = LeaveBalance::query()
                ->where('leave_period_id', $period->id)
                ->lockForUpdate()
                ->get()
                ->keyBy('user_id');

            foreach ($userIds as $userId) {
                $balance = $existingByUser->get($userId);

                if ($balance) {
                    $balance->update([
                        'leave_type_id' => $period->leave_type_id,
                        'max_days' => $period->max_days,
                        'remaining_days' => max(0, $period->max_days - $balance->used_days),
                        'issued_date' => $period->issued_date,
                        'period_start' => $period->period_start,
                        'period_end' => $period->period_end,
                    ]);
                } else {
                    LeaveBalance::create([
                        'leave_period_id' => $period->id,
                        'user_id' => $userId,
                        'leave_type_id' => $period->leave_type_id,
                        'max_days' => $period->max_days,
                        'used_days' => 0,
                        'remaining_days' => $period->max_days,
                        'issued_date' => $period->issued_date,
                        'period_start' => $period->period_start,
                        'period_end' => $period->period_end,
                    ]);
                }

                $this->syncUserLeaveBalance((int) $userId);
            }
        });
    }

    public function provisionMissingGlobalBalancesForUser(User $user): void
    {
        $periods = LeavePeriod::query()->get();

        if ($periods->isEmpty()) {
            return;
        }

        $existingPeriodIds = LeaveBalance::query()
            ->where('user_id', $user->id)
            ->whereNotNull('leave_period_id')
            ->pluck('leave_period_id')
            ->all();

        $created = false;

        foreach ($periods as $period) {
            if (in_array($period->id, $existingPeriodIds, true)) {
                continue;
            }

            LeaveBalance::firstOrCreate(
                [
                    'leave_period_id' => $period->id,
                    'user_id' => $user->id,
                ],
                [
                    'leave_type_id' => $period->leave_type_id,
                    'max_days' => $period->max_days,
                    'used_days' => 0,
                    'remaining_days' => $period->max_days,
                    'issued_date' => $period->issued_date,
                    'period_start' => $period->period_start,
                    'period_end' => $period->period_end,
                ],
            );

            $created = true;
        }

        if ($created) {
            $this->syncUserLeaveBalance($user->id);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function serializePeriod(LeavePeriod $period, ?CarbonInterface $referenceDate = null): array
    {
        return [
            'id' => $period->id,
            'leave_type_id' => $period->leave_type_id,
            'leave_type_name' => $period->leaveType?->name ?? 'Semua Jenis Cuti',
            'max_days' => $period->max_days,
            'issued_date' => $period->issued_date->toDateString(),
            'period_start' => $period->period_start->toDateString(),
            'period_end' => $period->period_end->toDateString(),
            'status' => $period->periodStatus($referenceDate),
            'status_code' => $period->periodStatusCode($referenceDate),
            'employees_count' => $period->leaveBalances->count(),
            'total_used_days' => (int) $period->leaveBalances->sum('used_days'),
        ];
    }

    public function pendingDaysForBalance(LeaveBalance $balance): int
    {
        return (int) LeaveRequest::query()
            ->where('user_id', $balance->user_id)
            ->where('status', 'pending')
            ->whereHas('leaveType', fn ($query) => $query->where('deducts_balance', true))
            ->where(function ($query) use ($balance) {
                $query->where('leave_balance_id', $balance->id)
                    ->orWhere(function ($legacyQuery) use ($balance) {
                        $legacyQuery->whereNull('leave_balance_id')
                            ->whereDate('start_date', '>=', $balance->period_start->toDateString())
                            ->whereDate('end_date', '<=', $balance->period_end->toDateString())
                            ->when(
                                $balance->leave_type_id !== null,
                                fn ($q) => $q->where('leave_type_id', $balance->leave_type_id),
                            );
                    });
            })
            ->sum('total_days');
    }

    public function resolveBalanceForSubmission(
        User $user,
        LeaveType $leaveType,
        CarbonInterface $start,
        CarbonInterface $end,
        int $requestedDays,
        ?CarbonInterface $referenceDate = null,
    ): LeaveBalance {
        $today = ($referenceDate ?? Carbon::today())->copy()->startOfDay();

        $balances = LeaveBalance::query()
            ->where('user_id', $user->id)
            ->where(function ($query) use ($leaveType) {
                $query->where('leave_type_id', $leaveType->id)
                    ->orWhereNull('leave_type_id');
            })
            ->orderByRaw('CASE WHEN leave_type_id IS NULL THEN 1 ELSE 0 END')
            ->orderBy('period_end')
            ->lockForUpdate()
            ->get();

        if ($balances->isEmpty()) {
            throw ValidationException::withMessages([
                'leave_type_id' => ['Anda belum memiliki saldo cuti aktif. Silakan hubungi Admin.'],
            ]);
        }

        $covering = $balances->filter(fn (LeaveBalance $balance) => $balance->coversDates($start, $end));

        if ($covering->isEmpty()) {
            $activeOrIssued = $balances->first(
                fn (LeaveBalance $balance) => $balance->isIssued($today) && ! $balance->isExpired($today),
            );

            if ($activeOrIssued) {
                throw ValidationException::withMessages([
                    'start_date' => [
                        sprintf(
                            'Tanggal cuti harus berada dalam periode saldo cuti aktif (%s s.d. %s).',
                            $activeOrIssued->period_start->format('d M Y'),
                            $activeOrIssued->period_end->format('d M Y'),
                        ),
                    ],
                ]);
            }

            $unissued = $balances->first(
                fn (LeaveBalance $balance) => ! $balance->isIssued($today) && ! $balance->isExpired($today),
            );

            if ($unissued) {
                throw ValidationException::withMessages([
                    'start_date' => [
                        sprintf(
                            'Saldo cuti belum terbit (terbit pada %s).',
                            $unissued->issued_date->format('d M Y'),
                        ),
                    ],
                ]);
            }

            throw ValidationException::withMessages([
                'start_date' => ['Periode saldo cuti Anda sudah kedaluwarsa.'],
            ]);
        }

        $usable = $covering->filter(
            fn (LeaveBalance $balance) => $balance->isIssued($today) && ! $balance->isExpired($today),
        );

        if ($usable->isEmpty()) {
            $unissued = $covering->first(fn (LeaveBalance $balance) => ! $balance->isIssued($today));
            if ($unissued) {
                throw ValidationException::withMessages([
                    'start_date' => [
                        sprintf(
                            'Saldo cuti untuk periode tersebut belum terbit (terbit pada %s).',
                            $unissued->issued_date->format('d M Y'),
                        ),
                    ],
                ]);
            }

            throw ValidationException::withMessages([
                'start_date' => ['Periode saldo cuti untuk tanggal tersebut sudah kedaluwarsa.'],
            ]);
        }

        foreach ($usable as $candidate) {
            $available = max(0, $candidate->remaining_days - $this->pendingDaysForBalance($candidate));
            if ($requestedDays <= $available) {
                return $candidate;
            }
        }

        $primary = $usable->first();
        $available = max(0, $primary->remaining_days - $this->pendingDaysForBalance($primary));

        throw ValidationException::withMessages([
            'leave_type_id' => [
                sprintf(
                    'Jumlah hari melebihi sisa saldo cuti yang tersedia (%d hari tersisa setelah pengajuan menunggu).',
                    $available,
                ),
            ],
        ]);
    }

    public function reviewLeaveRequest(LeaveRequest $leaveRequest, User $reviewer, string $status): LeaveRequest
    {
        return DB::transaction(function () use ($leaveRequest, $reviewer, $status) {
            $leave = LeaveRequest::query()
                ->lockForUpdate()
                ->with(['leaveType', 'user'])
                ->findOrFail($leaveRequest->id);

            if ($leave->status !== 'pending') {
                throw ValidationException::withMessages([
                    'status' => ['Pengajuan ini sudah ditinjau.'],
                ]);
            }

            if ($status === 'approved' && $leave->leaveType->deducts_balance) {
                $balance = $this->resolveBalanceForApproval($leave);

                if ($balance->remaining_days < $leave->total_days) {
                    throw ValidationException::withMessages([
                        'status' => ['Sisa saldo cuti karyawan tidak lagi mencukupi untuk menyetujui pengajuan ini.'],
                    ]);
                }

                $balance->used_days += $leave->total_days;
                $balance->remaining_days = max(0, $balance->remaining_days - $leave->total_days);
                $balance->save();

                if ($leave->leave_balance_id !== $balance->id) {
                    $leave->leave_balance_id = $balance->id;
                }

                $this->syncUserLeaveBalance($leave->user_id);
            }

            $leave->update([
                'status' => $status,
                'leave_balance_id' => $leave->leave_balance_id,
                'reviewed_by' => $reviewer->id,
                'reviewed_at' => now(),
            ]);

            return $leave->fresh(['user:id,name,email', 'leaveType:id,name,color,deducts_balance', 'reviewer:id,name', 'leaveBalance']);
        });
    }

    public function syncUserLeaveBalance(int $userId): void
    {
        $today = Carbon::today()->toDateString();

        $activeRemaining = (int) LeaveBalance::query()
            ->where('user_id', $userId)
            ->whereDate('issued_date', '<=', $today)
            ->whereDate('period_start', '<=', $today)
            ->whereDate('period_end', '>=', $today)
            ->sum('remaining_days');

        User::query()->where('id', $userId)->update(['leave_balance' => $activeRemaining]);
    }

    /**
     * @param  Collection<int, LeaveBalance>  $balances
     * @return array<int, array<string, mixed>>
     */
    public function serializeBalances(Collection $balances, ?CarbonInterface $referenceDate = null): array
    {
        if ($balances->isEmpty()) {
            return [];
        }

        $userIds = $balances->pluck('user_id')->unique()->values();
        $pendingRequests = LeaveRequest::query()
            ->whereIn('user_id', $userIds)
            ->where('status', 'pending')
            ->whereHas('leaveType', fn ($query) => $query->where('deducts_balance', true))
            ->get(['id', 'user_id', 'leave_type_id', 'leave_balance_id', 'start_date', 'end_date', 'total_days']);

        return $balances->map(function (LeaveBalance $balance) use ($pendingRequests, $referenceDate): array {
            $pendingDays = $pendingRequests
                ->where('user_id', $balance->user_id)
                ->filter(function (LeaveRequest $request) use ($balance): bool {
                    if ($request->leave_balance_id !== null) {
                        return $request->leave_balance_id === $balance->id;
                    }

                    $matchesType = $balance->leave_type_id === null
                        || $request->leave_type_id === $balance->leave_type_id;

                    return $matchesType && $balance->coversDates($request->start_date, $request->end_date);
                })
                ->sum('total_days');

            return $this->formatBalancePayload($balance, (int) $pendingDays, $referenceDate);
        })->values()->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeBalance(LeaveBalance $balance, ?CarbonInterface $referenceDate = null): array
    {
        $pendingDays = $this->pendingDaysForBalance($balance);

        return $this->formatBalancePayload($balance, $pendingDays, $referenceDate);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatBalancePayload(
        LeaveBalance $balance,
        int $pendingDays,
        ?CarbonInterface $referenceDate = null,
    ): array {
        return [
            'id' => $balance->id,
            'user_id' => $balance->user_id,
            'user_name' => $balance->user?->name,
            'user_email' => $balance->user?->email,
            'leave_type_id' => $balance->leave_type_id,
            'leave_type_name' => $balance->leaveType?->name ?? 'Semua Jenis Cuti',
            'max_days' => $balance->max_days,
            'used_days' => $balance->used_days,
            'remaining_days' => $balance->remaining_days,
            'pending_days' => $pendingDays,
            'available_days' => max(0, $balance->remaining_days - $pendingDays),
            'issued_date' => $balance->issued_date->toDateString(),
            'period_start' => $balance->period_start->toDateString(),
            'period_end' => $balance->period_end->toDateString(),
            'status' => $balance->periodStatus($referenceDate),
            'status_code' => $balance->periodStatusCode($referenceDate),
        ];
    }

    private function resolveBalanceForApproval(LeaveRequest $leave): LeaveBalance
    {
        $today = Carbon::today()->startOfDay();

        if ($leave->leave_balance_id !== null) {
            $balance = LeaveBalance::query()->lockForUpdate()->find($leave->leave_balance_id);

            if (! $balance) {
                throw ValidationException::withMessages([
                    'status' => ['Periode saldo cuti untuk pengajuan ini tidak ditemukan.'],
                ]);
            }

            if (! $balance->isIssued($today) || $balance->isExpired($today)) {
                throw ValidationException::withMessages([
                    'status' => ['Periode saldo cuti untuk pengajuan ini belum terbit atau sudah kedaluwarsa.'],
                ]);
            }

            if (! $balance->coversDates($leave->start_date, $leave->end_date)) {
                throw ValidationException::withMessages([
                    'status' => ['Tanggal pengajuan berada di luar periode saldo cuti yang berlaku.'],
                ]);
            }

            return $balance;
        }

        return $this->resolveBalanceForSubmission(
            $leave->user,
            $leave->leaveType,
            $leave->start_date,
            $leave->end_date,
            $leave->total_days,
            $today,
        );
    }
}
