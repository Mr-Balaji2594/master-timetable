<?php

namespace App\Models;

use App\Services\ReferenceCache;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class Employee extends Authenticatable
{
    use HasApiTokens, HasFactory;

    protected static function booted(): void
    {
        static::saved(function (self $employee) {
            if ($employee->wasRecentlyCreated || $employee->wasChanged(['name', 'emp_id', 'designation', 'department_id', 'role', 'is_active'])) {
                ReferenceCache::forget(ReferenceCache::KEY_ACTIVE_EMPLOYEES);
            }
        });
        static::deleted(fn () => ReferenceCache::forget(ReferenceCache::KEY_ACTIVE_EMPLOYEES));
    }

    /**
     * Ordered role hierarchy. Higher number == more authority.
     * Used to stop a lower-privileged actor from granting, changing or
     * acting upon an account at or above their own level.
     */
    public const ROLE_LEVELS = [
        'staff' => 1,
        'office_admin' => 2,
        'hod' => 2,
        'vice_principal' => 3,
        'principal' => 4,
        'admin' => 5,
    ];

    public const DEFAULT_ROLE_LABELS = [
        'staff' => 'Staff',
        'office_admin' => 'Office Admin',
        'hod' => 'HOD',
        'vice_principal' => 'Vice Principal',
        'principal' => 'Principal',
        'admin' => 'Admin',
    ];

    public $timestamps = false;

    protected $fillable = [
        'emp_id', 'department_id', 'name', 'designation', 'mode',
        'email', 'phone', 'photo_path', 'bio', 'research_interests', 'skills',
        'qualifications', 'experience', 'publications',
        'total_leave_per_year', 'casual_leave_limit', 'medical_leave_limit',
        'onduty_leave_limit', 'early_permission_limit', 'late_permission_limit', 'deputation_limit',
        'casual_leave_availed', 'medical_leave_availed', 'onduty_leave_availed',
        'early_permission_availed', 'late_permission_availed', 'deputation_availed',
        'earned_leave_limit', 'earned_leave_availed',
        'loss_of_pay_availed',
        'role', 'password', 'is_active', 'must_change_password',
    ];

    public function safeTotpSecret(): ?string
    {
        try {
            $secret = $this->totp_secret;

            return is_string($secret) && $secret !== '' ? $secret : null;
        } catch (\Illuminate\Contracts\Encryption\DecryptException) {
            return null;
        }
    }

    public function hasTotpConfigured(): bool
    {
        return $this->totp_confirmed_at !== null && $this->safeTotpSecret() !== null;
    }

    protected $hidden = ['password', 'remember_token', 'totp_secret'];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'must_change_password' => 'boolean',
            'totp_secret' => 'encrypted',
            'totp_confirmed_at' => 'datetime',
            'total_leave_per_year' => 'integer',
            'casual_leave_limit' => 'integer',
            'medical_leave_limit' => 'integer',
            'onduty_leave_limit' => 'integer',
            'early_permission_limit' => 'integer',
            'late_permission_limit' => 'integer',
            'deputation_limit' => 'integer',
            'casual_leave_availed' => 'decimal:1',
            'medical_leave_availed' => 'integer',
            'onduty_leave_availed' => 'integer',
            'early_permission_availed' => 'decimal:1',
            'late_permission_availed' => 'decimal:1',
            'deputation_availed' => 'integer',
            'earned_leave_limit' => 'integer',
            'earned_leave_availed' => 'integer',
            'loss_of_pay_availed' => 'decimal:1',
            'qualifications' => 'array',
            'experience' => 'array',
            'publications' => 'array',
        ];
    }

    public function department()
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    public function subjects()
    {
        return $this->belongsToMany(Subject::class, 'employee_subjects', 'employee_id', 'subject_id');
    }

    public function timetableSlots()
    {
        return $this->hasMany(TimetableSlot::class, 'employee_id');
    }

    public function lessonPlans()
    {
        return $this->hasMany(LessonPlan::class, 'employee_id');
    }

    public function leaveRequests()
    {
        return $this->hasMany(LeaveRequest::class, 'employee_id');
    }

    public function salaryStructure()
    {
        return $this->hasOne(SalaryStructure::class, 'employee_id');
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function isPrincipal(): bool
    {
        return $this->role === 'principal';
    }

    public function isVicePrincipal(): bool
    {
        return $this->role === 'vice_principal';
    }

    public function isHOD(): bool
    {
        return $this->role === 'hod';
    }

    /**
     * All department IDs managed by this employee: their own department_id plus
     * any department where hod_id points to them (e.g. a shared HOD for UG & PG).
     *
     * @return list<int>
     */
    public function managedDepartmentIds(): array
    {
        $ids = [];
        if ($this->department_id !== null) {
            $ids[] = (int) $this->department_id;
        }

        if ($this->isHOD()) {
            foreach (\App\Services\ReferenceCache::departments() as $dept) {
                if (isset($dept['hod_id']) && (int) $dept['hod_id'] === (int) $this->id) {
                    $ids[] = (int) $dept['id'];
                }
            }
        }

        // Include departments temporarily delegated to this employee as Acting HOD.
        foreach ($this->activeDelegatedDepartmentIds() as $deptId) {
            $ids[] = $deptId;
        }

        $ids = array_values(array_unique($ids));
        sort($ids);

        return $ids;
    }

    /** @var list<int>|null */
    private ?array $cachedDelegatedDeptIds = null;

    /**
     * @return list<int>
     */
    public function activeDelegatedDepartmentIds(): array
    {
        if ($this->cachedDelegatedDeptIds !== null) {
            return $this->cachedDelegatedDeptIds;
        }

        // Only staff, HOD, or VP can act as delegated HOD; skip query for admin/principal/office_admin.
        if (! in_array($this->role, ['staff', 'hod', 'vice_principal'], true)) {
            return $this->cachedDelegatedDeptIds = [];
        }

        try {
            $cacheKey = 'emp.delegated_depts.' . $this->id;
            $this->cachedDelegatedDeptIds = \Illuminate\Support\Facades\Cache::remember(
                $cacheKey,
                60,
                function () {
                    $hasTable = \Illuminate\Support\Facades\Cache::remember(
                        'schema.exists.approval_delegations',
                        600,
                        fn () => \Illuminate\Support\Facades\Schema::hasTable('approval_delegations')
                    );
                    if (! $hasTable) {
                        return [];
                    }

                    $today = now()->toDateString();
                    $rows = ApprovalDelegation::query()
                        ->with('fromEmployee:id,department_id')
                        ->where('to_employee_id', $this->id)
                        ->where('is_active', true)
                        ->where('starts_on', '<=', $today)
                        ->where('ends_on', '>=', $today)
                        ->get(['id', 'from_employee_id', 'department_id']);

                    $ids = [];
                    foreach ($rows as $row) {
                        if ($row->department_id) {
                            $ids[] = (int) $row->department_id;
                        } elseif ($row->fromEmployee?->department_id) {
                            $ids[] = (int) $row->fromEmployee->department_id;
                        }
                    }

                    return array_values(array_unique($ids));
                }
            );

            return $this->cachedDelegatedDeptIds;
        } catch (\Throwable) {
            return $this->cachedDelegatedDeptIds = [];
        }
    }

    public function hasActiveDelegation(): bool
    {
        return $this->activeDelegatedDepartmentIds() !== [];
    }

    public function actsAsHOD(): bool
    {
        return $this->isHOD() || $this->hasActiveDelegation();
    }

    public function managesDepartment(?int $departmentId): bool
    {
        if ($departmentId === null) {
            return false;
        }

        return in_array((int) $departmentId, $this->managedDepartmentIds(), true);
    }

    public function isOfficeAdmin(): bool
    {
        return $this->role === 'office_admin';
    }

    public function isManagement(): bool
    {
        return in_array($this->role, ['admin', 'principal', 'vice_principal', 'hod']);
    }

    public function isStaff(): bool
    {
        return ! $this->isManagement();
    }

    /**
     * Configured employee roles from Settings, merged with built-in defaults.
     *
     * @return list<array{key: string, label: string, level: int, enabled: bool}>
     */
    public static function configuredRoles(): array
    {
        $defaults = [];
        foreach (self::ROLE_LEVELS as $key => $level) {
            $defaults[$key] = [
                'key' => $key,
                'label' => self::DEFAULT_ROLE_LABELS[$key] ?? ucwords(str_replace('_', ' ', $key)),
                'level' => $level,
                'enabled' => true,
            ];
        }

        $raw = setting('employee_roles', '');
        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
        } elseif (is_array($raw)) {
            $decoded = $raw;
        } else {
            $decoded = null;
        }

        if (! is_array($decoded) || $decoded === []) {
            return array_values($defaults);
        }

        $out = [];
        foreach ($decoded as $item) {
            if (! is_array($item)) {
                continue;
            }
            $key = strtolower(trim((string) ($item['key'] ?? '')));
            if ($key === '' || $key === 'super_admin' || ! preg_match('/^[a-z][a-z0-9_]{0,19}$/', $key)) {
                continue;
            }
            $label = trim((string) ($item['label'] ?? ''));
            $level = max(1, min(5, (int) ($item['level'] ?? ($defaults[$key]['level'] ?? 1))));
            $enabled = array_key_exists('enabled', $item) ? (bool) $item['enabled'] : true;
            if ($key === 'admin') {
                $enabled = true;
            }

            $out[$key] = [
                'key' => $key,
                'label' => $label !== '' ? $label : ($defaults[$key]['label'] ?? ucwords(str_replace('_', ' ', $key))),
                'level' => $defaults[$key]['level'] ?? $level,
                'enabled' => $enabled,
            ];
        }

        // Ensure built-in roles always exist even if omitted from saved JSON.
        foreach ($defaults as $key => $def) {
            if (! isset($out[$key])) {
                $out[$key] = $def;
            }
        }

        return array_values($out);
    }

    /**
     * Configured employee designations from Settings, falling back to defaults.
     *
     * @return list<array{name: string, enabled: bool}>
     */
    public static function configuredDesignations(): array
    {
        $defaults = [
            ['name' => 'Assistant Professor', 'enabled' => true],
            ['name' => 'Associate Professor', 'enabled' => true],
            ['name' => 'Professor', 'enabled' => true],
            ['name' => 'Head of Department', 'enabled' => true],
            ['name' => 'Lab Assistant', 'enabled' => true],
            ['name' => 'Office Admin', 'enabled' => true],
        ];

        $raw = setting('employee_designations', '');
        $decoded = is_string($raw) && $raw !== ''
            ? json_decode($raw, true)
            : (is_array($raw) ? $raw : null);

        if (! is_array($decoded) || $decoded === []) {
            return $defaults;
        }

        $out = [];
        $seen = [];
        foreach ($decoded as $item) {
            if (! is_array($item)) {
                continue;
            }
            $name = trim((string) ($item['name'] ?? ''));
            if ($name === '' || mb_strlen($name) > 50) {
                continue;
            }
            $lower = mb_strtolower($name);
            if (isset($seen[$lower])) {
                continue;
            }
            $seen[$lower] = true;
            $out[] = [
                'name' => $name,
                'enabled' => array_key_exists('enabled', $item) ? (bool) $item['enabled'] : true,
            ];
        }

        return $out !== [] ? $out : $defaults;
    }

    /**
     * @return array<string, int>
     */
    public static function allRoleLevels(): array
    {
        $levels = self::ROLE_LEVELS;
        foreach (self::configuredRoles() as $role) {
            if (! isset($levels[$role['key']])) {
                $levels[$role['key']] = $role['level'];
            }
        }

        return $levels;
    }

    public function roleLevel(): int
    {
        $levels = self::allRoleLevels();

        return $levels[$this->role] ?? 0;
    }

    public function outranks(string $role): bool
    {
        $levels = self::allRoleLevels();

        return $this->roleLevel() > ($levels[$role] ?? PHP_INT_MAX);
    }

    public function outranksEmployee(?self $other): bool
    {
        if ($other === null) {
            return false;
        }

        return $this->roleLevel() > $other->roleLevel();
    }

    /**
     * Is this account allowed to grant $role to somebody else?
     *
     * - admin: everything.
     * - everyone else: strictly below their own rank.
     */
    public function canAssignRole(string $role): bool
    {
        $levels = self::allRoleLevels();

        if (! array_key_exists($role, $levels)) {
            return false;
        }

        if ($this->isAdmin()) {
            return true;
        }

        return $this->outranks($role);
    }

    /**
     * Is this account allowed to edit / deactivate / reset / delete $other?
     * The same ladder as canAssignRole(), so nobody can act on an account
     * with more authority than themselves.
     */
    public function canManageAccount(?self $other): bool
    {
        if ($other === null) {
            return false;
        }

        if ($this->isAdmin()) {
            return true;
        }

        return $this->outranksEmployee($other);
    }

    /**
     * Every enabled role this account is allowed to grant.
     *
     * @return list<string>
     */
    public function assignableRoles(): array
    {
        $enabledKeys = [];
        foreach (self::configuredRoles() as $role) {
            if ($role['enabled'] && $this->canAssignRole($role['key'])) {
                $enabledKeys[] = $role['key'];
            }
        }

        return $enabledKeys;
    }
}
