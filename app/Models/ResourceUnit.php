<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ResourceUnit extends Model
{
    use HasFactory;

    protected $table = 'resource_units';
    public $timestamps = true;

    protected $fillable = [
        'resource_id',
        'unit_number',
        'status',
        'maintenance_since',
        'maintenance_until',
    ];

    protected function casts(): array
    {
        return [
            'maintenance_since' => 'datetime',
            'maintenance_until' => 'datetime',
        ];
    }

    public function resource()
    {
        return $this->belongsTo(Resource::class, 'resource_id');
    }

    public function bookingItems()
    {
        return $this->hasMany(BookingRequestItem::class, 'resource_unit_id');
    }

    public function isAvailable(): bool
    {
        return $this->status === 'available';
    }

    public function isBooked(): bool
    {
        return $this->status === 'booked';
    }

    public function isUnderMaintenance(): bool
    {
        return $this->status === 'maintenance';
    }

    public function isUnavailable(): bool
    {
        return $this->status === 'unavailable';
    }
}