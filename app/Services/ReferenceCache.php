<?php

namespace App\Services;

use App\Models\Department;
use App\Models\Employee;
use App\Models\SchoolClass;
use App\Models\Subject;
use Illuminate\Support\Facades\Cache;

/**
 * Caches small, frequently read reference lists (departments, classes,
 * subjects, active employees) with explicit invalidation on model writes.
 */
class ReferenceCache
{
    public const KEY_DEPARTMENTS = 'ref.departments.v2';

    public const KEY_CLASSES = 'ref.classes.v1';

    public const KEY_SUBJECTS = 'ref.subjects.v2';

    public const KEY_ACTIVE_EMPLOYEES = 'ref.active_employees.v2';

    private const TTL_DEPARTMENTS = 43200; // 12 hours
    private const TTL_CLASSES = 43200;     // 12 hours
    private const TTL_SUBJECTS = 21600;    // 6 hours
    private const TTL_EMPLOYEES = 7200;    // 2 hours

    /**
     * @return list<array{id: int, name: string, code: ?string, hod_id: ?int}>
     */
    public static function departments(): array
    {
        return Cache::remember(self::KEY_DEPARTMENTS, self::TTL_DEPARTMENTS, function () {
            return Department::query()
                ->toBase()
                ->orderBy('name')
                ->get(['id', 'name', 'code', 'hod_id'])
                ->map(fn ($d) => [
                    'id' => (int) $d->id,
                    'name' => $d->name,
                    'code' => $d->code,
                    'hod_id' => $d->hod_id !== null ? (int) $d->hod_id : null,
                ])
                ->all();
        });
    }

    /**
     * @return list<array<string, mixed>>
     */
    public static function classes(): array
    {
        return Cache::remember(self::KEY_CLASSES, self::TTL_CLASSES, function () {
            return SchoolClass::query()
                ->leftJoin('departments', 'departments.id', '=', 'classes.department_id')
                ->orderBy('classes.name')
                ->toBase()
                ->get([
                    'classes.id',
                    'classes.name',
                    'classes.department_id',
                    'classes.year',
                    'departments.name as dept_name',
                    'departments.code as dept_code',
                ])
                ->map(fn ($c) => [
                    'id' => (int) $c->id,
                    'name' => $c->name,
                    'department_id' => $c->department_id !== null ? (int) $c->department_id : null,
                    'year' => $c->year,
                    'department' => $c->department_id !== null ? [
                        'id' => (int) $c->department_id,
                        'name' => $c->dept_name,
                        'code' => $c->dept_code,
                    ] : null,
                ])
                ->all();
        });
    }

    /**
     * @return list<array<string, mixed>>
     */
    public static function subjects(): array
    {
        return Cache::remember(self::KEY_SUBJECTS, self::TTL_SUBJECTS, function () {
            return Subject::query()
                ->leftJoin('departments', 'departments.id', '=', 'subjects.department_id')
                ->orderBy('subjects.name')
                ->toBase()
                ->get([
                    'subjects.id',
                    'subjects.name',
                    'subjects.code',
                    'subjects.department_id',
                    'subjects.year',
                    'subjects.sem_mode',
                    'subjects.is_common',
                    'departments.name as dept_name',
                    'departments.code as dept_code',
                ])
                ->map(fn ($s) => [
                    'id' => (int) $s->id,
                    'name' => $s->name,
                    'code' => $s->code,
                    'department_id' => $s->department_id !== null ? (int) $s->department_id : null,
                    'year' => $s->year,
                    'sem_mode' => $s->sem_mode,
                    'is_common' => (bool) $s->is_common,
                    'department' => $s->department_id !== null ? [
                        'id' => (int) $s->department_id,
                        'name' => $s->dept_name,
                        'code' => $s->dept_code,
                    ] : null,
                ])
                ->all();
        });
    }

    /**
     * @return list<array<string, mixed>>
     */
    public static function activeEmployees(): array
    {
        return Cache::remember(self::KEY_ACTIVE_EMPLOYEES, self::TTL_EMPLOYEES, function () {
            return Employee::query()
                ->leftJoin('departments', 'departments.id', '=', 'employees.department_id')
                ->where('employees.is_active', true)
                ->orderBy('employees.name')
                ->toBase()
                ->get([
                    'employees.id',
                    'employees.emp_id',
                    'employees.name',
                    'employees.role',
                    'employees.designation',
                    'employees.department_id',
                    'departments.name as dept_name',
                    'departments.code as dept_code',
                ])
                ->map(fn ($e) => [
                    'id' => (int) $e->id,
                    'emp_id' => $e->emp_id,
                    'name' => $e->name,
                    'role' => $e->role,
                    'designation' => $e->designation,
                    'department_id' => $e->department_id !== null ? (int) $e->department_id : null,
                    'department' => $e->department_id !== null ? [
                        'id' => (int) $e->department_id,
                        'name' => $e->dept_name,
                        'code' => $e->dept_code,
                    ] : null,
                ])
                ->all();
        });
    }

    public static function forget(string ...$keys): void
    {
        foreach ($keys as $key) {
            Cache::forget($key);
        }
        TimetableCacheService::invalidate();
        DashboardCacheService::invalidate();
    }

    public static function flushAll(): void
    {
        self::forget(
            self::KEY_DEPARTMENTS,
            self::KEY_CLASSES,
            self::KEY_SUBJECTS,
            self::KEY_ACTIVE_EMPLOYEES
        );
    }
}
