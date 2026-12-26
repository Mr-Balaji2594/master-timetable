const CACHE_NAME = "master-timetable-static-v1";
const STATIC_ASSETS = ["/images/favicon.png", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(CACHE_NAME)
            .then((cache) => cache.addAll(STATIC_ASSETS))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key !== CACHE_NAME)
                        .map((key) => caches.delete(key)),
                ),
            )
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    // Never cache authenticated pages, Inertia JSON, APIs, or backups/exports.
    const isStaticAsset =
        url.pathname.startsWith("/build/") ||
        url.pathname.startsWith("/images/") ||
        url.pathname.startsWith("/fonts/") ||
        url.pathname === "/manifest.webmanifest";

    if (isStaticAsset) {
        event.respondWith(
            caches.match(req).then(
                (cached) =>
                    cached ||
                    fetch(req).then((res) => {
                        if (res && res.ok) {
                            const copy = res.clone();
                            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                        }
                        return res;
                    }),
            ),
        );
        return;
    }

    if (req.mode === "navigate") {
        event.respondWith(
            fetch(req).catch(
                () =>
                    new Response(
                        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — Master Timetable</title><style>body{font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;text-align:center;padding:24px}.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px;max-width:400px;box-shadow:0 4px 12px rgba(0,0,0,.05)}h1{font-size:1.25rem;margin:0 0 8px}p{color:#475569;font-size:.9rem;margin:0 0 20px}button{background:#4f46e5;color:#fff;border:0;border-radius:8px;padding:10px 20px;font-weight:600;cursor:pointer}</style></head><body><div class="card"><h1>You are offline</h1><p>Please check your internet connection and try again.</p><button onclick="location.reload()">Retry</button></div></body></html>',
                        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
                    ),
            ),
        );
    }
});
