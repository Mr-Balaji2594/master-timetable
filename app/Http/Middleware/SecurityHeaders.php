<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Vite;
use Symfony\Component\HttpFoundation\Response;

class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $this->dropCrossOriginReferer($request);

        $nonce = null;
        if (app()->environment('production')) {
            $nonce = Vite::useCspNonce();
        }

        $response = $next($request);

        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
        $response->headers->set('X-Permitted-Cross-Domain-Policies', 'none');

        // Every page behind auth carries staff PII; keep it out of the
        // browser and any shared/proxy cache entirely rather than relying
        // on the default `no-cache, private` revalidation semantics.
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('Pragma', 'no-cache');

        if (app()->environment('production')) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
            if (! $response->headers->has('Content-Security-Policy')) {
                $scriptSrc = $nonce
                    ? "'self' 'nonce-{$nonce}' 'wasm-unsafe-eval'"
                    : "'self' 'wasm-unsafe-eval'";
                $response->headers->set(
                    'Content-Security-Policy',
                    "default-src 'self'; "
                    . "script-src {$scriptSrc}; "
                    . "style-src 'self' 'unsafe-inline'; "
                    . "img-src 'self' data: blob:; "
                    . "font-src 'self' data:; "
                    . "connect-src 'self' data: blob:; "
                    . "worker-src 'self' blob:; "
                    . "object-src 'none'; "
                    . "frame-src 'self' blob:; "
                    . "frame-ancestors 'none'; "
                    . "base-uri 'self'; "
                    . "form-action 'self'"
                );
            }
        } elseif (! $response->headers->has('Content-Security-Policy')) {
            // Relaxed policy for local development (Vite HMR uses ws: and eval).
            // Vite is pinned to 127.0.0.1 in vite.config.js; IPv6 literals
            // (e.g. [::1]) are not valid CSP sources in Chromium.
            $vite = 'http://localhost:5173 http://127.0.0.1:5173';
            $viteWs = 'ws://localhost:5173 ws://127.0.0.1:5173';
            $response->headers->set(
                'Content-Security-Policy',
                "default-src 'self' 'unsafe-inline' 'unsafe-eval'; "
                . "script-src 'self' 'unsafe-inline' 'unsafe-eval' {$vite}; "
                . "style-src 'self' 'unsafe-inline' {$vite}; "
                . "img-src 'self' data: blob:; "
                . "font-src 'self' data:; "
                . "connect-src 'self' data: blob: ws: wss: {$vite} {$viteWs}; "
                .                 "worker-src 'self' blob:; "
                . "object-src 'none'; "
                . "frame-src 'self' blob:; "
                . "frame-ancestors 'none'; "
                . "base-uri 'self'; "
                . "form-action 'self'"
            );
        }

        return $response;
    }

    /**
     * redirect()->back() resolves its target from the Referer header first
     * (UrlGenerator::previous()), so an attacker-controlled cross-origin
     * Referer turns every `->back()` into an open redirect. Only a referer
     * pointing back at this host is usable anyway, so drop the rest before
     * the controller runs.
     */
    private function dropCrossOriginReferer(Request $request): void
    {
        $referer = $request->headers->get('referer');

        if ($referer === null || $referer === '') {
            return;
        }

        $scheme = parse_url($referer, PHP_URL_SCHEME);
        $host = parse_url($referer, PHP_URL_HOST);

        $sameOrigin = is_string($scheme)
            && in_array($scheme, ['http', 'https'], true)
            && is_string($host)
            && strcasecmp($host, $request->getHost()) === 0;

        if (! $sameOrigin) {
            $request->headers->remove('referer');
        }
    }
}
