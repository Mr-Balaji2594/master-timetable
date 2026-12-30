<?php

namespace App\Http\Middleware;

use App\Services\AbacService;
use App\Services\SettingsService;
use App\Services\UserAlertService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    /** Per-request cache so a single flash gets a stable id. */
    protected array $flashIds = [];

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'auth' => [
                'user' => $request->user()
                    ? array_merge(
                        $request->user()->only(['id', 'emp_id', 'name', 'role', 'department_id', 'is_active', 'must_change_password', 'photo_path']),
                        [
                            'managed_department_ids' => $request->user()->managedDepartmentIds(),
                            'acts_as_hod' => $request->user()->actsAsHOD(),
                        ]
                    )
                    : null,
                'impersonating' => $request->session()->has('impersonator_id'),
                'permissions' => fn () => $request->user()
                    ? AbacService::permissionsFor($request->user())
                    : [],
            ],
            'settings' => fn () => app(SettingsService::class)->frontend(),
            'flash' => [
                'success' => fn () => $this->flash($request, 'success'),
                'error' => fn () => $this->flash($request, 'error'),
                'bulkResult' => fn () => $request->session()->get('bulkResult'),
            ],
            'loginAlerts' => fn () => ($request->user() && $request->session()->get('show_login_alerts'))
                ? app(UserAlertService::class)->forUser($request->user())
                : [],
            'unreadNotificationsCount' => fn () => $request->user()
                ? \App\Services\NotificationService::unreadCount((int) $request->user()->id)
                : 0,
        ];
    }

    /**
     * Return the flash as an object with a unique id so the client can tell
     * every new flash apart — even when two consecutive actions produce the
     * exact same message text (e.g. editing two staff in a row).
     */
    protected function flash(Request $request, string $key): ?array
    {
        $message = $request->session()->get($key);
        if ($message === null) {
            return null;
        }

        if (!isset($this->flashIds[$key])) {
            $this->flashIds[$key] = Str::uuid()->toString();
        }

        return ['message' => $message, 'id' => $this->flashIds[$key]];
    }
}
