<?php

namespace App\Providers;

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
        Carbon::serializeUsing(fn (Carbon $date) => $date->format('d/m/Y'));

        // Settings drive the application name and timezone. Guarded because
        // the table does not exist yet during install/migrate or in tests.
        try {
            app(SettingsService::class)->applyToConfig();
        } catch (Throwable) {
            // Fall back to config defaults.
        }

        if ($this->app->environment('production')) {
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
