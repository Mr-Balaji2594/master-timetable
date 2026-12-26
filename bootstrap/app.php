<?php

use App\Http\Middleware\CheckRbac;
use App\Http\Middleware\CheckRole;
use App\Http\Middleware\EnsureAccountStatus;
use App\Http\Middleware\EnsureApiAccountStatus;
use App\Http\Middleware\EnsureModuleEnabled;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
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
            'rbac' => CheckRbac::class,
            'module' => EnsureModuleEnabled::class,
            'api.active' => EnsureApiAccountStatus::class,
            'throttle' => \Illuminate\Routing\Middleware\ThrottleRequests::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*'),
        );

        // brotherBot Telegram alert for every reported exception. Must be
        // registered BEFORE the QueryException callback below: a report
        // callback returning false stops the whole chain (Handler.php loop).
        $exceptions->report(function (\Throwable $e): void {
            app(\App\Services\TelegramNotifier::class)->report($e);
        });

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

        $exceptions->render(function (\Throwable $e, Request $request) {
            if (
                $e instanceof \Illuminate\Validation\ValidationException
                || $e instanceof \Illuminate\Auth\AuthenticationException
                || $e instanceof \Illuminate\Auth\Access\AuthorizationException
                || $e instanceof \Symfony\Component\HttpKernel\Exception\HttpExceptionInterface
            ) {
                return null;
            }

            if ($request->is('api/*') || ($request->expectsJson() && ! $request->header('X-Inertia'))) {
                return response()->json([
                    'success' => false,
                    'message' => 'Something went wrong. The administrator has been notified.',
                ], 500);
            }

            if ($request->header('X-Inertia') && ! $request->isMethod('GET')) {
                return redirect()->back()->with(
                    'error',
                    'Something went wrong while processing your request. The administrator has been notified.'
                );
            }

            return response()->view('errors.500', [], 500);
        });
    })->create();
