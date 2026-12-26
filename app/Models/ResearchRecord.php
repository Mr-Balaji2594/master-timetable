<?php

namespace App\Models;

use App\Services\ReportCache;
use Illuminate\Database\Eloquent\Model;

class ResearchRecord extends Model
{
    protected $table = 'research_records';

    protected $fillable = [
        'employee_id',
        'record_type',
        'title',
        'publication_name',
        'indexing',
        'issn_isbn_doi',
        'publication_date',
        'volume_issue_pages',
        'author_position',
        'grant_amount',
        'url',
        'document_path',
        'document_name',
        'status',
        'verified_by',
        'verified_at',
        'review_remarks',
    ];

    protected function casts(): array
    {
        return [
            'publication_date' => 'date',
            'grant_amount' => 'decimal:2',
            'verified_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::saved(fn () => ReportCache::bump());
        static::deleted(fn () => ReportCache::bump());
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function verifier()
    {
        return $this->belongsTo(Employee::class, 'verified_by');
    }
}
