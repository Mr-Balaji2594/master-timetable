<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class ApprovalDelegation extends Model
{
    protected $table = 'approval_delegations';

    protected static function booted(): void
    {
        $flush = static function (self $delegation): void {
            if ($delegation->to_employee_id) {
                Cache::forget('emp.delegated_depts.' . $delegation->to_employee_id);
                \App\Services\UserAlertService::forget((int) $delegation->to_employee_id);
            }
            $originalTo = $delegation->getOriginal('to_employee_id');
            if ($originalTo && (int) $originalTo !== (int) $delegation->to_employee_id) {
                Cache::forget('emp.delegated_depts.' . $originalTo);
                \App\Services\UserAlertService::forget((int) $originalTo);
            }
        };

        static::saved($flush);
        static::deleted($flush);
    }

    protected $fillable = [
        'from_employee_id', 'to_employee_id', 'department_id',
        'starts_on', 'ends_on', 'reason', 'is_active', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'from_employee_id' => 'integer',
            'to_employee_id' => 'integer',
            'department_id' => 'integer',
            'starts_on' => 'date',
            'ends_on' => 'date',
            'is_active' => 'boolean',
            'created_by' => 'integer',
        ];
    }

    public function fromEmployee()
    {
        return $this->belongsTo(Employee::class, 'from_employee_id');
    }

    public function toEmployee()
    {
        return $this->belongsTo(Employee::class, 'to_employee_id');
    }

    public function department()
    {
        return $this->belongsTo(Department::class, 'department_id');
    }
}
