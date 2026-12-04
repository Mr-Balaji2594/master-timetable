<?php

namespace App\Models;

use App\Services\ReferenceCache;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;

class Employee extends Authenticatable
{
    use HasFactory;

    protected static function booted(): void
    {
        static::saved(function (self $employee) {
            if ($employee->wasRecentlyCreated || $employee->wasChanged(['name', 'emp_id', 'designation', 'department_id', 'is_active'])) {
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
        'hod' => 2,
        'vice_principal' => 3,
        'principal' => 4,
        'admin' => 5,
        'super_admin' => 6,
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

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'must_change_password' => 'boolean',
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

    public function isSuperAdmin(): bool
    {
        return $this->role === 'super_admin';
    }

    public function isAdmin(): bool
    {
        return in_array($this->role, ['admin', 'super_admin']);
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

    public function isManagement(): bool
    {
        return in_array($this->role, ['admin', 'super_admin', 'principal', 'vice_principal', 'hod']);
    }

    public function isStaff(): bool
    {
        return $this->role === 'staff';
    }

    public function roleLevel(): int
    {
        return self::ROLE_LEVELS[$this->role] ?? 0;
    }

    public function outranks(string $role): bool
    {
        return $this->roleLevel() > (self::ROLE_LEVELS[$role] ?? PHP_INT_MAX);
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
     * - super_admin: everything.
     * - admin: every account except super_admin (so a compromised admin
     *   cannot mint a super_admin, but administrators stay manageable).
     * - everyone else: strictly below their own rank.
     */
    public function canAssignRole(string $role): bool
    {
        if (! array_key_exists($role, self::ROLE_LEVELS)) {
            return false;
        }

        if ($this->isSuperAdmin()) {
            return true;
        }

        if ($this->isAdmin()) {
            return $role !== 'super_admin';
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

        if ($this->isSuperAdmin()) {
            return true;
        }

        if ($this->isAdmin()) {
            return ! $other->isSuperAdmin();
        }

        return $this->outranksEmployee($other);
    }

    /**
     * Every role this account is allowed to grant.
     *
     * @return list<string>
     */
    public function assignableRoles(): array
    {
        return array_keys(array_filter(
            self::ROLE_LEVELS,
            fn (string $role) => $this->canAssignRole($role),
            ARRAY_FILTER_USE_KEY
        ));
    }
}
