<?php

$providers = [
    App\Providers\AppServiceProvider::class,
    App\Providers\AuthServiceProvider::class,
];

// Telescope is a require-dev dependency; registering it unconditionally makes
// `composer install --no-dev` deployments fatal on every request.
if (class_exists(\Laravel\Telescope\Telescope::class)) {
    $providers[] = App\Providers\TelescopeServiceProvider::class;
}

return $providers;
