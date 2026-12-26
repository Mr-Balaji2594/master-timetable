<?php

namespace App\Models;

use App\Services\ReportCache;
use Illuminate\Database\Eloquent\Model;

class ProgramOutcome extends Model
{
    protected $table = 'program_outcomes';

    protected $fillable = [
        'department_id',
        'outcome_type',
        'code',
        'statement',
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

    public function department()
    {
        return $this->belongsTo(Department::class, 'department_id');
    }
}
