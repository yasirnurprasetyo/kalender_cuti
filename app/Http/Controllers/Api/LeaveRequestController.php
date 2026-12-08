<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\User;
use App\Support\LeaveDayCalculator;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class LeaveRequestController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $requests = LeaveRequest::query()
            ->with(['user:id,name', 'leaveType:id,name,color,deducts_balance', 'reviewer:id,name'])
            ->when(! $user->isManager(), fn ($query) => $query
                ->where(fn ($query) => $query
                    ->where('user_id', $user->id)
                    ->orWhere('status', 'approved')))
            ->orderByDesc('start_date')
            ->get();

        $calendarRequests = $requests->map(function (LeaveRequest $leave) use ($user) {
            $isOwnRequest = $leave->user_id === $user->id;
            $showEmployee = $user->isManager() || $isOwnRequest;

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
                    'canReview' => $user->isManager() && $leave->status === 'pending',
                ],
            ];
        });

        $history = $requests
            ->filter(fn (LeaveRequest $leave) => $user->isManager() || $leave->user_id === $user->id)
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
                'canReview' => $user->isManager() && $leave->status === 'pending',
            ])->values();
        $reservedDays = LeaveRequest::query()
            ->where('user_id', $user->id)
            ->where('status', 'pending')
            ->whereHas('leaveType', fn ($query) => $query->where('deducts_balance', true))
            ->sum('total_days');

        return response()->json([
            'user' => [
                ...$user->only(['id', 'name', 'email', 'role', 'leave_balance']),
                'available_balance' => max(0, $user->leave_balance - $reservedDays),
            ],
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

            $pendingDays = LeaveRequest::query()
                ->where('user_id', $user->id)
                ->where('status', 'pending')
                ->whereHas('leaveType', fn ($query) => $query->where('deducts_balance', true))
                ->sum('total_days');

            if ($leaveType->deducts_balance && $totalDays > $user->leave_balance - $pendingDays) {
                throw ValidationException::withMessages([
                    'leave_type_id' => ['Jumlah hari melebihi sisa kuota setelah memperhitungkan pengajuan yang menunggu.'],
                ]);
            }

            return LeaveRequest::create([
                ...$data,
                'user_id' => $user->id,
                'total_days' => $totalDays,
                'status' => 'pending',
            ]);
        });

        return response()->json([
            'message' => 'Pengajuan cuti berhasil dikirim.',
            'leaveRequest' => $leave->load(['user:id,name', 'leaveType:id,name,color']),
        ], 201);
    }

    public function review(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        abort_unless($request->user()->isManager(), 403, 'Hanya manager yang dapat meninjau pengajuan.');

        $data = $request->validate([
            'status' => ['required', 'in:approved,rejected'],
        ]);

        $reviewed = DB::transaction(function () use ($data, $leaveRequest, $request) {
            $leave = LeaveRequest::query()->lockForUpdate()->with('leaveType')->findOrFail($leaveRequest->id);

            if ($leave->status !== 'pending') {
                throw ValidationException::withMessages([
                    'status' => ['Pengajuan ini sudah ditinjau.'],
                ]);
            }

            if ($data['status'] === 'approved' && $leave->leaveType->deducts_balance) {
                $employee = User::query()->lockForUpdate()->findOrFail($leave->user_id);

                if ($employee->leave_balance < $leave->total_days) {
                    throw ValidationException::withMessages([
                        'status' => ['Kuota karyawan tidak lagi mencukupi untuk menyetujui pengajuan ini.'],
                    ]);
                }

                $employee->decrement('leave_balance', $leave->total_days);
            }

            $leave->update([
                'status' => $data['status'],
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
            ]);

            return $leave;
        });

        return response()->json([
            'message' => $reviewed->status === 'approved' ? 'Pengajuan disetujui.' : 'Pengajuan ditolak.',
            'leaveRequest' => $reviewed->load(['user:id,name', 'leaveType:id,name,color']),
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
