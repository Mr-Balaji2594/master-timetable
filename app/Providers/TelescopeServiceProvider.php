<?php

namespace App\Providers;

use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Support\Facades\Gate;
use Laravel\Telescope\IncomingEntry;
use Laravel\Telescope\Telescope;
use Laravel\Telescope\TelescopeApplicationServiceProvider;

class TelescopeServiceProvider extends TelescopeApplicationServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Telescope::night();

        $this->hideSensitiveRequestDetails();

        $isLocal = $this->app->environment('local');

        Telescope::filter(function (IncomingEntry $entry) use ($isLocal) {
            return $isLocal ||
                   $entry->isReportableException() ||
                   $entry->isFailedRequest() ||
                   $entry->isFailedJob() ||
                   $entry->isScheduledTask() ||
                   $entry->hasMonitoredTag();
        });
    }

    /**
     * Telescope must never record credentials or session material, in any
     * environment. The previous implementation skipped redaction entirely on
     * `local`, which is also the environment the app ships configured as.
     */
    protected function hideSensitiveRequestDetails(): void
    {
        Telescope::hideRequestParameters([
            '_token',
            'password',
            'password_confirmation',
            'current_password',
            'temp_password',
            'token',
            'secret',
        ]);

        Telescope::hideRequestHeaders([
            'cookie',
            'authorization',
            'x-csrf-token',
            'x-xsrf-token',
        ]);
    }

    /**
     * Telescope is always gated on a logged-in administrator. The upstream
     * provider short-circuits to "allow" when APP_ENV=local and type-hinted a
     * non-existent App\Models\User, so nobody could ever pass the gate.
     */
    protected function authorization(): void
    {
        $this->gate();

        Telescope::auth(function ($request) {
            $user = $request->user();

            return $user !== null && method_exists($user, 'isAdmin') && $user->isAdmin();
        });
    }

    protected function gate(): void
    {
        Gate::define('viewTelescope', function (Authenticatable $user) {
            return method_exists($user, 'isAdmin') && $user->isAdmin();
        });
    }
}
