<?php

namespace App\Models;

use App\Services\ReportCache;
use Illuminate\Database\Eloquent\Model;

class FacultyFdp extends Model
{
    protected $table = 'faculty_fdps';

    protected $fillable = [
        'employee_id',
        'event_type',
        'role_type',
        'title',
        'organizer',
        'mode',
        'start_date',
        'end_date',
        'duration_days',
        'financial_support_amount',
        'funding_source',
        'certificate_path',
        'certificate_name',
        'status',
        'verified_by',
        'verified_at',
        'review_remarks',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
            'duration_days' => 'integer',
            'financial_support_amount' => 'decimal:2',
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
