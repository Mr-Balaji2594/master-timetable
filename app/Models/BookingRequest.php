<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class BookingRequest extends Model
{
    use HasFactory;

    protected $table = 'booking_requests';
    public $timestamps = true;

    protected $fillable = [
        'uuid',
        'request_number',
        'employee_id',
        'department_id',
        'purpose',
        'description',
        'status',
        'requested_at',
        'approved_at',
        'rejected_at',
        'cancelled_at',
        'completed_at',
        'admin_id',
        'remarks',
        'expires_at',
    ];

    protected function casts(): array
    {
        return [
            'approved_at' => 'datetime',
            'rejected_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'completed_at' => 'datetime',
            'requested_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function department()
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    public function admin()
    {
        return $this->belongsTo(Employee::class, 'admin_id');
    }

    public function items()
    {
        return $this->hasMany(BookingRequestItem::class, 'booking_request_id');
    }

    public function isPending(): bool
    {
        return $this->status === 'pending_approval';
    }

    public function isApproved(): bool
    {
        return $this->status === 'approved';
    }

    public function isRejected(): bool
    {
        return $this->status === 'rejected';
    }

    public function isCancelled(): bool
    {
        return $this->status === 'cancelled';
    }

    public function isCompleted(): bool
    {
        return $this->status === 'completed';
    }

    public function isExpired(): bool
    {
        return $this->status === 'expired';
    }

    public function canBeCancelledBy($user): bool
    {
        return $user->id === $this->employee_id || $user->isAdmin() || $user->isOfficeAdmin();
    }

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->uuid)) {
                $model->uuid = (string) Str::uuid();
            }
        });
    }

    public function getRouteKeyName(): string
    {
        return 'uuid';
    }

    public function resolveRouteBinding($value, $field = null)
    {
        if ($field === null && is_numeric($value)) {
            return $this->where('id', $value)->firstOrFail();
        }

        return $this->where($field ?? $this->getRouteKeyName(), $value)->firstOrFail();
    }

    public function canBeApprovedBy($user): bool
    {
        return $user->isAdmin() || $user->isOfficeAdmin();
    }
}