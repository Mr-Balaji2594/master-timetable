<?php

namespace App\Http\Middleware;

use App\Services\AbacService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class CheckRbac
{
    public function handle(Request $request, Closure $next, string $module): Response
    {
        if (! Auth::check()) {
            return redirect()->route('login');
        }

        if (! AbacService::allows(Auth::user(), $module)) {
            abort(403, 'Access denied.');
        }

        return $next($request);
    }
}
