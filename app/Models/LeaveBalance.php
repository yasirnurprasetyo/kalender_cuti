<?php

namespace App\Models;

use App\Models\Concerns\HasLeavePeriodDates;
use Database\Factories\LeaveBalanceFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class LeaveBalance extends Model
{
    /** @use HasFactory<LeaveBalanceFactory> */
    use HasFactory, HasLeavePeriodDates;

    protected $fillable = [
        'leave_period_id',
        'user_id',
        'leave_type_id',
        'max_days',
        'used_days',
        'remaining_days',
        'issued_date',
        'period_start',
        'period_end',
    ];

    protected $attributes = [
        'used_days' => 0,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'max_days' => 'integer',
            'used_days' => 'integer',
            'remaining_days' => 'integer',
            'issued_date' => 'date:Y-m-d',
            'period_start' => 'date:Y-m-d',
            'period_end' => 'date:Y-m-d',
        ];
    }

    public function leavePeriod(): BelongsTo
    {
        return $this->belongsTo(LeavePeriod::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function leaveType(): BelongsTo
    {
        return $this->belongsTo(LeaveType::class);
    }

    public function leaveRequests(): HasMany
    {
        return $this->hasMany(LeaveRequest::class);
    }
}
