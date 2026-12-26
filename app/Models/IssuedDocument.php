<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class IssuedDocument extends Model
{
    public $timestamps = false;

    protected $table = 'issued_documents';

    protected $fillable = [
        'doc_type',
        'employee_id',
        'reference_no',
        'title',
        'checksum',
        'payload_json',
        'issued_by',
        'issued_at',
    ];

    protected function casts(): array
    {
        return [
            'issued_at' => 'datetime',
        ];
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function issuer()
    {
        return $this->belongsTo(Employee::class, 'issued_by');
    }
}
