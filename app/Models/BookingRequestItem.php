<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BookingRequestItem extends Model
{
    protected $table = 'booking_request_items';
    public $timestamps = true;

    protected $fillable = [
        'booking_request_id',
        'resource_unit_id',
        'booking_start',
        'booking_end',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'booking_start' => 'datetime',
            'booking_end' => 'datetime',
        ];
    }

    public function bookingRequest()
    {
        return $this->belongsTo(BookingRequest::class, 'booking_request_id');
    }

    public function resourceUnit()
    {
        return $this->belongsTo(ResourceUnit::class, 'resource_unit_id');
    }

    public function isPending(): bool
    {
        return $this->status === 'pending';
    }

    public function isAllocated(): bool
    {
        return $this->status === 'allocated';
    }

    public function isReleased(): bool
    {
        return $this->status === 'released';
    }
}