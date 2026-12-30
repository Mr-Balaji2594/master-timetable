<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureApiAccountStatus
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return $this->applySecurityHeaders($next($request));
        }

        // Deactivated accounts have their current Sanctum token revoked immediately.
        if ($user->is_active === false) {
            $user->currentAccessToken()?->delete();

            return response()->json([
                'success' => false,
                'code' => 'account_deactivated',
                'message' => 'Your account has been deactivated. Please contact the administrator.',
            ], 403);
        }

        // During maintenance mode, only admins may use the API.
        if (! $user->isAdmin() && setting('maintenance_mode_enabled', false)) {
            $msg = (string) setting('maintenance_mode_message', 'System is currently under maintenance. Please try again later.');

            return response()->json([
                'success' => false,
                'code' => 'maintenance_mode',
                'message' => $msg !== '' ? $msg : 'System is currently under maintenance. Please try again later.',
            ], 503);
        }

        // Force password change before accessing feature endpoints.
        $allowedWhenMustChange = [
            'api/v1/auth/me',
            'api/v1/auth/change-password',
            'api/v1/auth/logout',
        ];

        if ($user->must_change_password && ! in_array($request->path(), $allowedWhenMustChange, true)) {
            return response()->json([
                'success' => false,
                'code' => 'must_change_password',
                'message' => 'You must change your password before continuing.',
            ], 403);
        }

        return $this->applySecurityHeaders($next($request));
    }

    private function applySecurityHeaders(Response $response): Response
    {
        // Enforce strict API response security & non-caching headers.
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'no-referrer');
        if (! $response->headers->has('ETag')) {
            $response->headers->set('Cache-Control', 'no-store, private');
        }

        return $response;
    }
}
