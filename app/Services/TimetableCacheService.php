<?php

namespace App\Services;

use App\Models\TimetableSlot;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Versioned file-cache service for Master Timetable queries.
 *
 * Keys are strictly isolated by role, user/department scope, active semester,
 * and filter parameters to prevent cross-user or cross-department data leakage.
 */
class TimetableCacheService
{
    private const VERSION_KEY = 'tt.cache.version';
    private const LOCK_KEY = 'tt.cache.version.lock';

    /** TTL in seconds: 2 minutes for faculty-scoped views, 3 minutes for master/department views. */
    private const TTL_FACULTY = 120;
    private const TTL_MASTER = 180;

    public static function version(): int
    {
        return (int) Cache::rememberForever(self::VERSION_KEY, fn () => 1);
    }

    /**
     * Concurrency-safe version bump executed after any active DB transaction commits.
     */
    public static function invalidate(): void
    {
        $bump = static function (): void {
            try {
                Cache::lock(self::LOCK_KEY, 5)->block(2, function () {
                    $next = ((int) Cache::get(self::VERSION_KEY, 1)) + 1;
                    Cache::forever(self::VERSION_KEY, $next);
                });
            } catch (\Throwable) {
                // Fallback atomic-style increment if lock cannot be acquired
                $next = ((int) Cache::get(self::VERSION_KEY, 1)) + 1;
                Cache::forever(self::VERSION_KEY, $next);
            }
        };

        if (DB::transactionLevel() > 0) {
            DB::afterCommit($bump);
        } else {
            $bump();
        }
    }

    /**
     * Fetch cached timetable slots for the authenticated user and filters.
     *
     * @param  \App\Models\Employee  $user
     * @param  array{employee_id?: mixed, class_id?: mixed, day_of_week?: mixed}  $filters
     * @return array<int, array<string, mixed>>
     */
    public static function getSlotsForUser($user, array $filters = []): array
    {
        $semester = (string) setting('academic_semester', 'Odd');
        $isFullAccess = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin();
        $isStaff = ! $isFullAccess && $user->isStaff();
        $isHod = ! $isFullAccess && ! $isStaff;

        $empFilter = ! empty($filters['employee_id']) ? (int) $filters['employee_id'] : 0;
        $clsFilter = ! empty($filters['class_id']) ? (int) $filters['class_id'] : 0;
        $dayFilter = ! empty($filters['day_of_week']) ? (int) $filters['day_of_week'] : 0;

        $hodDeptIds = $isHod ? $user->managedDepartmentIds() : [];
        $scopeKey = $isStaff
            ? "staff_{$user->id}"
            : ($isHod ? 'dept_' . implode('_', $hodDeptIds) : 'all');

        $version = self::version();
        $cacheKey = "tt.v{$version}.sem_{$semester}.{$scopeKey}.e{$empFilter}.c{$clsFilter}.d{$dayFilter}";
        $ttl = ($isStaff || $empFilter > 0) ? self::TTL_FACULTY : self::TTL_MASTER;

        return Cache::remember($cacheKey, $ttl, function () use ($user, $isStaff, $isHod, $hodDeptIds, $empFilter, $clsFilter, $dayFilter, $semester) {
            return TimetableSlot::query()
                ->leftJoin('classes as cls', 'cls.id', '=', 'timetable.class_id')
                ->leftJoin('departments as cls_dept', 'cls_dept.id', '=', 'cls.department_id')
                ->leftJoin('subjects as sub', 'sub.id', '=', 'timetable.subject_id')
                ->leftJoin('employees as emp', 'emp.id', '=', 'timetable.employee_id')
                ->leftJoin('employees as hod_emp', 'hod_emp.id', '=', 'timetable.hod_approved_by')
                ->leftJoin('employees as pri_emp', 'pri_emp.id', '=', 'timetable.principal_approved_by')
                ->when($isStaff, fn ($q) => $q->where('timetable.employee_id', $user->id))
                ->when($isHod, fn ($q) => $q->where(function ($sub) use ($hodDeptIds) {
                    if ($hodDeptIds === []) {
                        $sub->whereRaw('1 = 0');
                        return;
                    }
                    $sub->whereIn('emp.department_id', $hodDeptIds)
                        ->orWhereIn('cls.department_id', $hodDeptIds);
                }))
                ->forActiveSemester($semester)
                ->when($empFilter > 0, fn ($q) => $q->where('timetable.employee_id', $empFilter))
                ->when($clsFilter > 0, fn ($q) => $q->where('timetable.class_id', $clsFilter))
                ->when($dayFilter > 0, fn ($q) => $q->where('timetable.day_of_week', $dayFilter))
                ->orderBy('timetable.day_of_week')
                ->orderBy('timetable.period_no')
                ->orderBy('timetable.class_id')
                ->toBase()
                ->get([
                    'timetable.id',
                    'timetable.class_id',
                    'timetable.subject_id',
                    'timetable.employee_id',
                    'timetable.day_of_week',
                    'timetable.period_no',
                    'timetable.semester',
                    'timetable.room_no',
                    'timetable.combined_group_id',
                    'timetable.is_split',
                    'timetable.status',
                    'timetable.hod_approved_by',
                    'timetable.hod_approved_at',
                    'timetable.principal_approved_by',
                    'timetable.principal_approved_at',
                    'cls.name as class_name',
                    'cls.year as class_year',
                    'cls_dept.code as class_dept_code',
                    'cls_dept.name as class_dept_name',
                    'sub.name as subject_name',
                    'sub.code as subject_code',
                    'emp.emp_id as emp_code',
                    'emp.name as emp_name',
                    'hod_emp.name as hod_name',
                    'pri_emp.name as pri_name',
                ])
                ->map(fn ($s) => [
                    'id' => (int) $s->id,
                    'class_id' => $s->class_id !== null ? (int) $s->class_id : null,
                    'subject_id' => $s->subject_id !== null ? (int) $s->subject_id : null,
                    'employee_id' => $s->employee_id !== null ? (int) $s->employee_id : null,
                    'day_of_week' => (int) $s->day_of_week,
                    'period_no' => (int) $s->period_no,
                    'semester' => $s->semester,
                    'room_no' => $s->room_no,
                    'combined_group_id' => $s->combined_group_id !== null ? (int) $s->combined_group_id : null,
                    'is_split' => (bool) ($s->is_split ?? false),
                    'status' => $s->status,
                    'hod_approved_by' => $s->hod_approved_by !== null ? (int) $s->hod_approved_by : null,
                    'hod_approved_at' => $s->hod_approved_at ? date('d/m/Y H:i:s', strtotime((string) $s->hod_approved_at)) : null,
                    'principal_approved_by' => $s->principal_approved_by !== null ? (int) $s->principal_approved_by : null,
                    'principal_approved_at' => $s->principal_approved_at ? date('d/m/Y H:i:s', strtotime((string) $s->principal_approved_at)) : null,
                    'class' => $s->class_name !== null ? [
                        'id' => (int) $s->class_id,
                        'name' => $s->class_name,
                        'year' => $s->class_year,
                        'dept_code' => $s->class_dept_code,
                        'department' => $s->class_dept_name,
                    ] : null,
                    'subject' => $s->subject_name !== null ? [
                        'id' => (int) $s->subject_id,
                        'name' => $s->subject_name,
                        'code' => $s->subject_code,
                    ] : null,
                    'employee' => $s->emp_name !== null ? [
                        'id' => (int) $s->employee_id,
                        'emp_id' => $s->emp_code,
                        'name' => $s->emp_name,
                    ] : null,
                    'hod_approver' => $s->hod_name !== null ? ['id' => (int) $s->hod_approved_by, 'name' => $s->hod_name] : null,
                    'principal_approver' => $s->pri_name !== null ? ['id' => (int) $s->principal_approved_by, 'name' => $s->pri_name] : null,
                ])
                ->all();
        });
    }
}
