<?php

namespace App\Models;

use App\Services\ReportCache;
use Illuminate\Database\Eloquent\Model;

class FeedbackCampaign extends Model
{
    protected $table = 'feedback_campaigns';

    protected $fillable = [
        'token',
        'title',
        'semester',
        'academic_year',
        'class_id',
        'subject_id',
        'employee_id',
        'is_active',
        'expires_at',
        'max_responses',
        'atr_notes',
        'atr_status',
        'atr_by',
        'atr_at',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'expires_at' => 'date',
            'max_responses' => 'integer',
            'atr_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::saved(fn () => ReportCache::bump());
        static::deleted(fn () => ReportCache::bump());
    }

    public function schoolClass()
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function subject()
    {
        return $this->belongsTo(Subject::class, 'subject_id');
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function atrReviewer()
    {
        return $this->belongsTo(Employee::class, 'atr_by');
    }

    public function responses()
    {
        return $this->hasMany(FeedbackResponse::class, 'campaign_id');
    }
}
