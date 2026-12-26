<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ExamInvigilation extends Model
{
    protected $table = 'exam_invigilations';

    protected $fillable = [
        'exam_schedule_id', 'employee_id', 'room_no', 'duty_role', 'status', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'exam_schedule_id' => 'integer',
            'employee_id' => 'integer',
        ];
    }

    public function schedule()
    {
        return $this->belongsTo(ExamSchedule::class, 'exam_schedule_id');
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }
}
