<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ExamSchedule extends Model
{
    protected $table = 'exam_schedules';

    protected $fillable = [
        'exam_name', 'exam_date', 'session', 'start_time', 'end_time',
        'semester', 'class_id', 'subject_id', 'room_no', 'notes', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'exam_date' => 'date',
            'class_id' => 'integer',
            'subject_id' => 'integer',
            'created_by' => 'integer',
        ];
    }

    public function schoolClass()
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function subject()
    {
        return $this->belongsTo(Subject::class, 'subject_id');
    }

    public function invigilations()
    {
        return $this->hasMany(ExamInvigilation::class, 'exam_schedule_id');
    }
}
