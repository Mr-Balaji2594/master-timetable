<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Notice extends Model
{
    protected $table = 'notices';

    protected $fillable = [
        'title',
        'body',
        'category',
        'priority',
        'target_role',
        'target_department_id',
        'is_pinned',
        'expires_at',
        'attachment_path',
        'attachment_name',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'is_pinned' => 'boolean',
            'expires_at' => 'date',
            'target_department_id' => 'integer',
            'created_by' => 'integer',
        ];
    }

    public function creator()
    {
        return $this->belongsTo(Employee::class, 'created_by');
    }

    public function department()
    {
        return $this->belongsTo(Department::class, 'target_department_id');
    }

    public function reads()
    {
        return $this->hasMany(NoticeRead::class, 'notice_id');
    }
}
