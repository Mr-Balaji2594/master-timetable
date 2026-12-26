<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Meeting extends Model
{
    protected $fillable = [
        'title',
        'meeting_type',
        'department_id',
        'meeting_date',
        'start_time',
        'end_time',
        'venue',
        'chairperson_id',
        'attendee_ids',
        'agenda',
        'minutes',
        'attachment_path',
        'attachment_name',
        'status',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'meeting_date' => 'date',
            'attendee_ids' => 'array',
        ];
    }

    public function department()
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    public function chairperson()
    {
        return $this->belongsTo(Employee::class, 'chairperson_id');
    }

    public function creator()
    {
        return $this->belongsTo(Employee::class, 'created_by');
    }

    public function actionItems()
    {
        return $this->hasMany(MeetingActionItem::class, 'meeting_id');
    }
}
