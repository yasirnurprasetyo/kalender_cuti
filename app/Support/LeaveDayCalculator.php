<?php

namespace App\Support;

use Carbon\CarbonInterface;

class LeaveDayCalculator
{
    public static function weekdays(CarbonInterface $start, CarbonInterface $end): int
    {
        $days = 0;
        $date = $start->copy()->startOfDay();
        $lastDate = $end->copy()->startOfDay();

        while ($date->lte($lastDate)) {
            if ($date->isWeekday()) {
                $days++;
            }

            $date->addDay();
        }

        return $days;
    }
}
