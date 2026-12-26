<?php

use App\Services\ResourceBookingService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('bookings:release-expired', function () {
    $released = ResourceBookingService::releaseExpiredBookings();
    $this->info("Released {$released} expired resource unit(s).");
})->purpose('Release booked resource units whose booking_end has passed');

Schedule::command('bookings:release-expired')->everyFiveMinutes();
Schedule::command('approvals:check-deadlines')->dailyAt('09:00')->withoutOverlapping();
Schedule::command('digest:daily')->dailyAt('08:30')->withoutOverlapping();
Schedule::command('backups:database')->dailyAt('02:00')->withoutOverlapping();
