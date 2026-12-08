<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\LeaveRequest;
use App\Services\LeaveBalanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LeaveApprovalController extends Controller
{
    public function __construct(private readonly LeaveBalanceService $balanceService) {}

    public function index(Request $request): JsonResponse
    {
        $statusFilter = $request->query('status', 'all');

        $allRequests = LeaveRequest::query()
            ->with([
                'user:id,name,email,role',
                'leaveType:id,name,color,deducts_balance',
                'reviewer:id,name',
                'leaveBalance',
            ])
            ->orderByRaw("CASE WHEN status = 'pending' THEN 0 ELSE 1 END")
            ->orderByDesc('created_at')
            ->get();

        $counts = [
            'all' => $allRequests->count(),
            'pending' => $allRequests->where('status', 'pending')->count(),
            'approved' => $allRequests->where('status', 'approved')->count(),
            'rejected' => $allRequests->where('status', 'rejected')->count(),
        ];

        $filtered = in_array($statusFilter, ['pending', 'approved', 'rejected'], true)
            ? $allRequests->where('status', $statusFilter)->values()
            : $allRequests->values();

        $items = $filtered->map(function (LeaveRequest $leave): array {
            $balance = $leave->leaveBalance;

            return [
                'id' => $leave->id,
                'user_id' => $leave->user_id,
                'employee_name' => $leave->user?->name,
                'employee_email' => $leave->user?->email,
                'leave_type_id' => $leave->leave_type_id,
                'leave_type_name' => $leave->leaveType?->name,
                'leave_type_color' => $leave->leaveType?->color,
                'deducts_balance' => (bool) $leave->leaveType?->deducts_balance,
                'start_date' => $leave->start_date->toDateString(),
                'end_date' => $leave->end_date->toDateString(),
                'total_days' => $leave->total_days,
                'reason' => $leave->reason,
                'status' => $leave->status,
                'reviewed_by' => $leave->reviewer?->name,
                'reviewed_at' => $leave->reviewed_at?->toDateTimeString(),
                'can_review' => $leave->status === 'pending',
                'balance' => $balance ? [
                    'id' => $balance->id,
                    'remaining_days' => $balance->remaining_days,
                    'used_days' => $balance->used_days,
                    'max_days' => $balance->max_days,
                    'period_start' => $balance->period_start->toDateString(),
                    'period_end' => $balance->period_end->toDateString(),
                    'status' => $balance->periodStatus(),
                ] : null,
            ];
        })->values();

        return response()->json([
            'requests' => $items,
            'counts' => $counts,
        ]);
    }

    public function review(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', 'in:approved,rejected'],
        ]);

        $reviewed = $this->balanceService->reviewLeaveRequest($leaveRequest, $request->user(), $data['status']);

        return response()->json([
            'message' => $reviewed->status === 'approved' ? 'Pengajuan disetujui.' : 'Pengajuan ditolak.',
            'leaveRequest' => $reviewed,
        ]);
    }
}
