<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PayrollItem extends Model
{
    protected $table = 'payroll_items';

    protected $fillable = [
        'payroll_run_id',
        'employee_id',
        'basic_pay',
        'hra',
        'da',
        'ta',
        'special_allowance',
        'substitution_bonus',
        'other_earnings',
        'gross_earnings',
        'working_days',
        'payable_days',
        'paid_leave_days',
        'lop_days',
        'lop_deduction',
        'pf_deduction',
        'esi_deduction',
        'professional_tax',
        'tds_amount',
        'other_deductions',
        'total_deductions',
        'net_pay',
        'subs_covered',
        'status',
        'remarks',
    ];

    protected function casts(): array
    {
        return [
            'basic_pay' => 'float',
            'hra' => 'float',
            'da' => 'float',
            'ta' => 'float',
            'special_allowance' => 'float',
            'substitution_bonus' => 'float',
            'other_earnings' => 'float',
            'gross_earnings' => 'float',
            'working_days' => 'integer',
            'payable_days' => 'float',
            'paid_leave_days' => 'float',
            'lop_days' => 'float',
            'lop_deduction' => 'float',
            'pf_deduction' => 'float',
            'esi_deduction' => 'float',
            'professional_tax' => 'float',
            'tds_amount' => 'float',
            'other_deductions' => 'float',
            'total_deductions' => 'float',
            'net_pay' => 'float',
            'subs_covered' => 'integer',
        ];
    }

    public function run()
    {
        return $this->belongsTo(PayrollRun::class, 'payroll_run_id');
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }
}
