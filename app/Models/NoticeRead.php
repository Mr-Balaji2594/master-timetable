<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class NoticeRead extends Model
{
    protected $table = 'notice_reads';

    public $timestamps = false;

    protected $fillable = [
        'notice_id',
        'employee_id',
        'read_at',
    ];

    protected function casts(): array
    {
        return [
            'read_at' => 'datetime',
            'notice_id' => 'integer',
            'employee_id' => 'integer',
        ];
    }

    public function notice()
    {
        return $this->belongsTo(Notice::class, 'notice_id');
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }
}
