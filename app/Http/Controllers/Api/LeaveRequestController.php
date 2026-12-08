<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\LeaveBalance;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\User;
use App\Services\LeaveBalanceService;
use App\Support\LeaveDayCalculator;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class LeaveRequestController extends Controller
{
    public function __construct(private readonly LeaveBalanceService $balanceService) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $this->balanceService->provisionMissingGlobalBalancesForUser($user);
        $isAdmin = $user->isAdmin();

        $requests = LeaveRequest::query()
            ->with(['user:id,name', 'leaveType:id,name,color,deducts_balance', 'reviewer:id,name'])
            ->when(! $isAdmin, fn ($query) => $query
                ->where(fn ($query) => $query
                    ->where('user_id', $user->id)
                    ->orWhere('status', 'approved')))
            ->orderByDesc('start_date')
            ->get();

        $calendarRequests = $requests->map(function (LeaveRequest $leave) use ($user, $isAdmin) {
            $isOwnRequest = $leave->user_id === $user->id;
            $showEmployee = $isAdmin || $isOwnRequest;

            return [
                'id' => $leave->id,
                'title' => $showEmployee
                    ? $leave->user->name.' · '.$leave->leaveType->name
                    : 'Cuti disetujui',
                'start' => $leave->start_date->toDateString(),
                'end' => Carbon::parse($leave->end_date)->addDay()->toDateString(),
                'status' => $leave->status,
                'color' => $this->statusColor($leave->status),
                'allDay' => true,
                'extendedProps' => [
                    'userId' => $leave->user_id,
                    'userName' => $showEmployee ? $leave->user->name : null,
                    'leaveType' => $leave->leaveType->name,
                    'totalDays' => $leave->total_days,
                    'reason' => $showEmployee ? $leave->reason : null,
                    'canReview' => $isAdmin && $leave->status === 'pending',
                ],
            ];
        });

        $history = $requests
            ->filter(fn (LeaveRequest $leave) => $isAdmin || $leave->user_id === $user->id)
            ->map(fn (LeaveRequest $leave) => [
                'id' => $leave->id,
                'userId' => $leave->user_id,
                'employee' => $leave->user->name,
                'leaveType' => $leave->leaveType->name,
                'startDate' => $leave->start_date->toDateString(),
                'endDate' => $leave->end_date->toDateString(),
                'totalDays' => $leave->total_days,
                'reason' => $leave->reason,
                'status' => $leave->status,
                'reviewedBy' => $leave->reviewer?->name,
                'canReview' => $isAdmin && $leave->status === 'pending',
            ])->values();

        $userBalances = LeaveBalance::query()
            ->with(['user:id,name,email', 'leaveType:id,name,color,deducts_balance'])
            ->where('user_id', $user->id)
            ->orderBy('period_start')
            ->get();

        $serializedBalances = collect($this->balanceService->serializeBalances($userBalances));
        $activeBalances = $serializedBalances->where('status_code', 'active')->values();
        $usableBalances = $serializedBalances->filter(function (array $balance): bool {
            return $balance['status_code'] === 'active'
                || ($balance['status_code'] === 'upcoming' && $balance['issued_date'] <= Carbon::today()->toDateString());
        })->values();

        $remainingDays = (int) $activeBalances->sum('remaining_days');
        $availableDays = (int) $activeBalances->sum('available_days');

        return response()->json([
            'user' => [
                ...$user->only(['id', 'name', 'email', 'role']),
                'is_admin' => $isAdmin,
                'leave_balance' => $remainingDays,
                'available_balance' => $availableDays,
            ],
            'leaveBalances' => $serializedBalances->values(),
            'activeBalance' => $activeBalances->first() ?? $usableBalances->first(),
            'leaveTypes' => LeaveType::query()->orderBy('name')->get(['id', 'name', 'color', 'deducts_balance']),
            'events' => $calendarRequests,
            'history' => $history,
            'pendingCount' => LeaveRequest::where('status', 'pending')->count(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'leave_type_id' => ['required', 'integer', 'exists:leave_types,id'],
            'start_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:today'],
            'end_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date'],
            'reason' => ['required', 'string', 'min:5', 'max:2000'],
        ]);

        $leave = DB::transaction(function () use ($data, $request) {
            /** @var User $user */
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            $this->balanceService->provisionMissingGlobalBalancesForUser($user);
            $start = Carbon::createFromFormat('Y-m-d', $data['start_date']);
            $end = Carbon::createFromFormat('Y-m-d', $data['end_date']);
            $totalDays = LeaveDayCalculator::weekdays($start, $end);
            $leaveType = LeaveType::findOrFail($data['leave_type_id']);

            if ($totalDays < 1) {
                throw ValidationException::withMessages([
                    'end_date' => ['Rentang tanggal harus memuat setidaknya satu hari kerja.'],
                ]);
            }

            $overlap = LeaveRequest::query()
                ->where('user_id', $user->id)
                ->whereIn('status', ['pending', 'approved'])
                ->whereDate('start_date', '<=', $data['end_date'])
                ->whereDate('end_date', '>=', $data['start_date'])
                ->exists();

            if ($overlap) {
                throw ValidationException::withMessages([
                    'start_date' => ['Tanggal tersebut bertumpang tindih dengan pengajuan cuti aktif Anda.'],
                ]);
            }

            $leaveBalanceId = null;

            if ($leaveType->deducts_balance) {
                $balance = $this->balanceService->resolveBalanceForSubmission(
                    $user,
                    $leaveType,
                    $start,
                    $end,
                    $totalDays,
                );
                $leaveBalanceId = $balance->id;
            }

            return LeaveRequest::create([
                ...$data,
                'user_id' => $user->id,
                'leave_balance_id' => $leaveBalanceId,
                'total_days' => $totalDays,
                'status' => 'pending',
            ]);
        });

        return response()->json([
            'message' => 'Pengajuan cuti berhasil dikirim.',
            'leaveRequest' => $leave->load(['user:id,name', 'leaveType:id,name,color', 'leaveBalance']),
        ], 201);
    }

    public function review(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        abort_unless($request->user()->isAdmin(), 403, 'Hanya admin yang dapat meninjau pengajuan.');

        $data = $request->validate([
            'status' => ['required', 'in:approved,rejected'],
        ]);

        $reviewed = $this->balanceService->reviewLeaveRequest($leaveRequest, $request->user(), $data['status']);

        return response()->json([
            'message' => $reviewed->status === 'approved' ? 'Pengajuan disetujui.' : 'Pengajuan ditolak.',
            'leaveRequest' => $reviewed,
        ]);
    }

    private function statusColor(string $status): string
    {
        return match ($status) {
            'pending' => '#e9a23b',
            'approved' => '#26a269',
            'rejected' => '#d84a4a',
            default => '#64748b',
        };
    }
}
