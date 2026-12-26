<?php

namespace App\Providers;

use App\Models\BiometricAttendance;
use App\Models\BookingRequest;
use App\Models\Compensation;
use App\Models\ExamInvigilation;
use App\Models\ExamSchedule;
use App\Models\HelpdeskTicket;
use App\Models\LeaveRequest;
use App\Models\LessonPlan;
use App\Models\Notice;
use App\Models\NoticeRead;
use App\Models\PayrollRun;
use App\Models\SubstitutionDuty;
use App\Models\TimetableSlot;
use App\Observers\TimetableSlotObserver;
use App\Services\DashboardCacheService;
use App\Services\ReportCache;
use App\Services\SettingsService;
use Carbon\Carbon;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Throwable;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(SettingsService::class);
    }

    public function boot(): void
    {
        $bumpReports = static function (): void {
            ReportCache::bump();
        };

        $bumpDashboardAndReports = static function (): void {
            DashboardCacheService::invalidate();
            ReportCache::bump();
        };

        TimetableSlot::observe(TimetableSlotObserver::class);
        TimetableSlot::saved($bumpReports);
        TimetableSlot::deleted($bumpReports);
        LeaveRequest::saved($bumpDashboardAndReports);
        LeaveRequest::deleted($bumpDashboardAndReports);
        LessonPlan::saved($bumpDashboardAndReports);
        LessonPlan::deleted($bumpDashboardAndReports);
        BookingRequest::saved($bumpDashboardAndReports);
        BookingRequest::deleted($bumpDashboardAndReports);
        foreach ([
            \App\Models\Employee::class,
            \App\Models\Department::class,
            \App\Models\SchoolClass::class,
            \App\Models\Subject::class,
            SubstitutionDuty::class,
            Compensation::class,
            ExamSchedule::class,
            ExamInvigilation::class,
            Notice::class,
            NoticeRead::class,
            BiometricAttendance::class,
            HelpdeskTicket::class,
            PayrollRun::class,
        ] as $modelClass) {
            $modelClass::saved($bumpReports);
            $modelClass::deleted($bumpReports);
        }
        Carbon::serializeUsing(fn (Carbon $date) => $date->format('d/m/Y'));

        // Settings drive the application name and timezone. Guarded because
        // the table does not exist yet during install/migrate or in tests.
        try {
            app(SettingsService::class)->applyToConfig();
        } catch (Throwable) {
            // Fall back to config defaults.
        }

        if ($this->app->environment('production') && str_starts_with((string) config('app.url'), 'https://')) {
            URL::forceScheme('https');
        }

        // Trust X-Forwarded-* ONLY from explicitly configured proxies.
        // Trusting every RFC1918 range let any client on an internal network
        // forge the left-most X-Forwarded-For entry (spoofing the IP recorded
        // in login_attempts / audit_logs and rotating past the throttle key),
        // and trusting X-Forwarded-Host let them poison absolute URLs.
        $proxies = array_values(array_filter(array_map(
            'trim',
            explode(',', (string) config('app.trusted_proxies'))
        )));

        if ($proxies !== []) {
            $this->app['request']->setTrustedProxies(
                $proxies,
                \Illuminate\Http\Request::HEADER_X_FORWARDED_FOR
                    | \Illuminate\Http\Request::HEADER_X_FORWARDED_PROTO
            );
        }
    }
}
