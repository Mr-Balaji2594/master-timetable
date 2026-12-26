<?php

namespace App\Models;

use App\Services\ReportCache;
use Illuminate\Database\Eloquent\Model;

class CoPoMapping extends Model
{
    protected $table = 'co_po_mappings';

    protected $fillable = [
        'course_outcome_id',
        'program_outcome_id',
        'level',
    ];

    protected function casts(): array
    {
        return [
            'level' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::saved(fn () => ReportCache::bump());
        static::deleted(fn () => ReportCache::bump());
    }
}
