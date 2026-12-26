<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TimetableDraft extends Model
{
    protected $table = 'timetable_drafts';

    protected $fillable = [
        'name',
        'semester',
        'department_id',
        'status',
        'notes',
        'created_by',
        'published_by',
        'published_at',
    ];

    protected function casts(): array
    {
        return [
            'published_at' => 'datetime',
        ];
    }

    public function department()
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    public function creator()
    {
        return $this->belongsTo(Employee::class, 'created_by');
    }

    public function slots()
    {
        return $this->hasMany(TimetableDraftSlot::class, 'draft_id');
    }
}
