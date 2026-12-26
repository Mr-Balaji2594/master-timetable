<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SalaryStructure extends Model
{
    protected $table = 'salary_structures';

    protected $fillable = [
        'employee_id',
        'basic_pay',
        'hra',
        'da',
        'ta',
        'special_allowance',
        'pf_percent',
        'esi_percent',
        'professional_tax',
        'tds_amount',
        'other_deductions',
        'bank_name',
        'bank_account_no',
        'ifsc_code',
        'pan_number',
        'effective_from',
    ];

    protected function casts(): array
    {
        return [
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
            'effective_from' => 'date',
        ];
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }
}
