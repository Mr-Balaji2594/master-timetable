<?php

use App\Http\Middleware\CheckRole;
use App\Http\Middleware\EnsureAccountStatus;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->web(append: [
            \Illuminate\Foundation\Http\Middleware\ConvertEmptyStringsToNull::class,
            SecurityHeaders::class,
            EnsureAccountStatus::class,
            HandleInertiaRequests::class,
        ]);

        $middleware->alias([
            'role' => CheckRole::class,
            'throttle' => \Illuminate\Routing\Middleware\ThrottleRequests::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*'),
        );

        // QueryException messages embed the full SQL *with bindings*, which has
        // included bcrypt hashes (INSERT INTO employees ... password) in
        // storage/logs. Log the driver error plus the placeholder SQL only.
        $exceptions->report(function (\Illuminate\Database\QueryException $e) {
            \Illuminate\Support\Facades\Log::error(
                'Database query failed: ' . ($e->getPrevious()?->getMessage() ?? 'unknown error'),
                [
                    'sql' => $e->getSql(),
                    'exception' => \Illuminate\Database\QueryException::class,
                ]
            );

            return false;
        });
    })->create();
