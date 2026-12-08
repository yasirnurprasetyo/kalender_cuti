<?php

namespace App\Models\Concerns;

use Carbon\Carbon;
use Carbon\CarbonInterface;

trait HasLeavePeriodDates
{
    public function isIssued(?CarbonInterface $referenceDate = null): bool
    {
        $today = ($referenceDate ?? Carbon::today())->copy()->startOfDay();

        return $this->issued_date->copy()->startOfDay()->lte($today);
    }

    public function isExpired(?CarbonInterface $referenceDate = null): bool
    {
        $today = ($referenceDate ?? Carbon::today())->copy()->startOfDay();

        return $this->period_end->copy()->startOfDay()->lt($today);
    }

    public function coversDates(CarbonInterface $start, CarbonInterface $end): bool
    {
        $periodStart = $this->period_start->copy()->startOfDay();
        $periodEnd = $this->period_end->copy()->startOfDay();

        return $start->copy()->startOfDay()->gte($periodStart)
            && $end->copy()->startOfDay()->lte($periodEnd);
    }

    public function periodStatusCode(?CarbonInterface $referenceDate = null): string
    {
        $today = ($referenceDate ?? Carbon::today())->copy()->startOfDay();

        if ($this->isExpired($today)) {
            return 'expired';
        }

        if (! $this->isIssued($today) || $this->period_start->copy()->startOfDay()->gt($today)) {
            return 'upcoming';
        }

        return 'active';
    }

    public function periodStatus(?CarbonInterface $referenceDate = null): string
    {
        return match ($this->periodStatusCode($referenceDate)) {
            'expired' => 'Kedaluwarsa',
            'upcoming' => 'Belum Berlaku',
            default => 'Aktif',
        };
    }
}
