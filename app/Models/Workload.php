<?php

namespace App\Models;

use App\Models\Concerns\FiltersByActiveSemester;
use Illuminate\Database\Eloquent\Model;

class Workload extends Model
{
    use FiltersByActiveSemester;

    protected $table = 'workload';
    public $timestamps = false;

    protected function getSemesterColumn(): string
    {
        return 'sem_mode';
    }

    protected $fillable = ['year', 'sem_mode', 'department_id', 'subject_name', 'total_hours'];

    protected function casts(): array
    {
        return [
            'total_hours' => 'decimal:1',
        ];
    }

    public function department()
    {
        return $this->belongsTo(Department::class, 'department_id');
    }
}
