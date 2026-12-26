<?php

namespace App\Models;

use App\Services\ReportCache;
use Illuminate\Database\Eloquent\Model;

class CourseOutcome extends Model
{
    protected $table = 'course_outcomes';

    protected $fillable = [
        'subject_id',
        'code',
        'statement',
        'bloom_level',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::saved(fn () => ReportCache::bump());
        static::deleted(fn () => ReportCache::bump());
    }

    public function subject()
    {
        return $this->belongsTo(Subject::class, 'subject_id');
    }

    public function mappings()
    {
        return $this->hasMany(CoPoMapping::class, 'course_outcome_id');
    }
}
