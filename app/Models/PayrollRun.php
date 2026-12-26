<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PayrollRun extends Model
{
    protected $table = 'payroll_runs';

    protected $fillable = [
        'month',
        'month_label',
        'working_days',
        'status',
        'total_gross',
        'total_deductions',
        'total_net',
        'employee_count',
        'generated_by',
        'finalized_at',
        'paid_at',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'working_days' => 'integer',
            'total_gross' => 'float',
            'total_deductions' => 'float',
            'total_net' => 'float',
            'employee_count' => 'integer',
            'finalized_at' => 'datetime',
            'paid_at' => 'datetime',
        ];
    }

    public function items()
    {
        return $this->hasMany(PayrollItem::class, 'payroll_run_id');
    }

    public function generator()
    {
        return $this->belongsTo(Employee::class, 'generated_by');
    }
}
