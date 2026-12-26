<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TimetableDraftSlot extends Model
{
    protected $table = 'timetable_draft_slots';

    protected $fillable = [
        'draft_id',
        'class_id',
        'subject_id',
        'employee_id',
        'day_of_week',
        'period_no',
        'room_no',
    ];

    protected function casts(): array
    {
        return [
            'day_of_week' => 'integer',
            'period_no' => 'integer',
        ];
    }

    public function draft()
    {
        return $this->belongsTo(TimetableDraft::class, 'draft_id');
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
}
