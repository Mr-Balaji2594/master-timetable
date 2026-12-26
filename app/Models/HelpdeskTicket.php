<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HelpdeskTicket extends Model
{
    protected $table = 'helpdesk_tickets';

    protected $fillable = [
        'ticket_number', 'employee_id', 'category', 'location', 'priority',
        'subject', 'description', 'status', 'assigned_to', 'resolution_note', 'resolved_at',
    ];

    protected function casts(): array
    {
        return [
            'employee_id' => 'integer',
            'assigned_to' => 'integer',
            'resolved_at' => 'datetime',
        ];
    }

    public function reporter()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function assignee()
    {
        return $this->belongsTo(Employee::class, 'assigned_to');
    }
}
