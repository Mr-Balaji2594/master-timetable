<?php

namespace App\Observers;

use App\Models\TimetableSlot;
use App\Services\DashboardCacheService;
use App\Services\TimetableCacheService;

class TimetableSlotObserver
{
    public function created(TimetableSlot $slot): void
    {
        TimetableCacheService::invalidate();
        DashboardCacheService::invalidate();
    }

    public function updated(TimetableSlot $slot): void
    {
        TimetableCacheService::invalidate();
        DashboardCacheService::invalidate();
    }

    public function deleted(TimetableSlot $slot): void
    {
        TimetableCacheService::invalidate();
        DashboardCacheService::invalidate();
    }
}
