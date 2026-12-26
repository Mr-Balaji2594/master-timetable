<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SalaryRevision extends Model
{
    protected $table = 'salary_revisions';

    protected $fillable = [
        'employee_id', 'basic_pay', 'hra', 'da', 'ta', 'special_allowance',
        'pf_percent', 'esi_percent', 'professional_tax', 'tds_amount', 'other_deductions',
        'gross_monthly', 'net_monthly', 'effective_from', 'reason', 'changed_by',
    ];

    protected function casts(): array
    {
        return [
            'employee_id' => 'integer',
            'basic_pay' => 'float',
            'hra' => 'float',
            'da' => 'float',
            'ta' => 'float',
            'special_allowance' => 'float',
            'pf_percent' => 'float',
            'esi_percent' => 'float',
            'professional_tax' => 'float',
            'tds_amount' => 'float',
            'other_deductions' => 'float',
            'gross_monthly' => 'float',
            'net_monthly' => 'float',
            'effective_from' => 'date',
            'changed_by' => 'integer',
        ];
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function changer()
    {
        return $this->belongsTo(Employee::class, 'changed_by');
    }
}
