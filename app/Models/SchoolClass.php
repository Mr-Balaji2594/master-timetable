<?php

namespace App\Models;

use App\Services\ReferenceCache;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class SchoolClass extends Model
{
    protected $table = 'classes';
    public $timestamps = false;

    protected $fillable = ['name', 'department_id', 'program_type', 'batch_year', 'year', 'block', 'floor'];

    protected static function booted(): void
    {
        static::saved(fn () => ReferenceCache::forget(ReferenceCache::KEY_CLASSES));
        static::deleted(fn () => ReferenceCache::forget(ReferenceCache::KEY_CLASSES));
    }

    /**
     * Academic year starts in the configured start month (default June = 6).
     */
    public static function academicStartYear(?CarbonInterface $date = null, ?int $startMonth = null): int
    {
        $d = $date ?? now();
        $month = $startMonth ?? max(1, min(12, (int) setting('academic_year_start_month', 6)));

        return $d->month >= $month ? $d->year : $d->year - 1;
    }

    /**
     * Compute the academic year label ('I', 'II', 'III', or 'Passed Out') from batch_year (e.g. '2024-2027').
     */
    public static function resolveAcademicYear(?string $batchYear, ?string $programType = 'UG', ?int $academicStartYear = null): ?string
    {
        if (! $batchYear || ! preg_match('/^(\d{4})-(\d{4})$/', trim($batchYear), $m)) {
            return null;
        }

        $start = (int) $m[1];
        $end = (int) $m[2];
        $duration = $programType === 'PG' ? 2 : 3;
        if ($end > $start) {
            $duration = $end - $start;
        }

        $refStart = $academicStartYear ?? self::academicStartYear();

        if ($refStart >= $end) {
            return 'Passed Out';
        }

        $yearNumber = $refStart - $start + 1;
        if ($yearNumber < 1) {
            return 'I';
        }

        $roman = [1 => 'I', 2 => 'II', 3 => 'III', 4 => 'IV', 5 => 'V'];

        return $yearNumber <= $duration
            ? ($roman[$yearNumber] ?? (string) $yearNumber)
            : 'Passed Out';
    }

    /**
     * Automatically promote active batches and mark completed batches as 'Passed Out'.
     */
    public static function syncBatchPromotions(?int $academicStartYear = null): int
    {
        $refStart = $academicStartYear ?? self::academicStartYear();
        $rows = self::query()->select(['id', 'program_type', 'batch_year', 'year'])->get();
        $updated = 0;

        DB::transaction(function () use ($rows, $refStart, &$updated) {
            foreach ($rows as $row) {
                $expected = self::resolveAcademicYear($row->batch_year, $row->program_type, $refStart);
                if ($expected !== null && $row->year !== $expected) {
                    self::where('id', $row->id)->update(['year' => $expected]);
                    $updated++;
                }
            }
        });

        if ($updated > 0) {
            ReferenceCache::forget(ReferenceCache::KEY_CLASSES);
        }

        return $updated;
    }

    /**
     * Run batch promotion once per academic start year when enabled in Settings.
     */
    public static function syncBatchPromotionsIfNeeded(): void
    {
        if (! (bool) setting('auto_promote_batches', true)) {
            return;
        }

        $startMonth = max(1, min(12, (int) setting('academic_year_start_month', 6)));
        $refStart = self::academicStartYear(null, $startMonth);
        $cacheKey = "classes.batch_promoted.{$refStart}.m{$startMonth}";

        if (Cache::has($cacheKey)) {
            return;
        }

        self::syncBatchPromotions($refStart);
        Cache::put($cacheKey, true, now()->addDay());
    }

    public function department()
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    public function timetableSlots()
    {
        return $this->hasMany(TimetableSlot::class, 'class_id');
    }

    public function lessonPlans()
    {
        return $this->hasMany(LessonPlan::class, 'class_id');
    }
}
