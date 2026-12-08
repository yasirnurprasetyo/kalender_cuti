<?php

namespace App\Models;

use App\Models\Concerns\HasLeavePeriodDates;
use Database\Factories\LeavePeriodFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class LeavePeriod extends Model
{
    /** @use HasFactory<LeavePeriodFactory> */
    use HasFactory, HasLeavePeriodDates;

    protected $fillable = [
        'leave_type_id',
        'max_days',
        'issued_date',
        'period_start',
        'period_end',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'max_days' => 'integer',
            'issued_date' => 'date:Y-m-d',
            'period_start' => 'date:Y-m-d',
            'period_end' => 'date:Y-m-d',
        ];
    }

    public function leaveType(): BelongsTo
    {
        return $this->belongsTo(LeaveType::class);
    }

    public function leaveBalances(): HasMany
    {
        return $this->hasMany(LeaveBalance::class);
    }
}
