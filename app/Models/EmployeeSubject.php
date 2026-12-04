<?php

namespace App\Models;

use App\Models\Concerns\FiltersByActiveSemester;
use Illuminate\Database\Eloquent\Model;

class EmployeeSubject extends Model
{
    use FiltersByActiveSemester;

    protected $table = 'employee_subjects';
    public $timestamps = false;

    protected $fillable = ['employee_id', 'subject_id', 'semester'];

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function subject()
    {
        return $this->belongsTo(Subject::class, 'subject_id');
    }
}
