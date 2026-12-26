<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureModuleEnabled
{
    public function handle(Request $request, Closure $next, string $settingKey, string $label = 'This module'): Response
    {
        if (! (bool) setting($settingKey, true)) {
            abort(403, "{$label} is currently disabled in Settings.");
        }

        return $next($request);
    }
}
