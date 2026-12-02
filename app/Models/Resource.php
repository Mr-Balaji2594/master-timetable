<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Resource extends Model
{
    use HasFactory;

    protected $table = 'resources';
    public $timestamps = true;

    protected $fillable = [
        'name',
        'resource_type',
        'description',
        'is_active',
        'quantity',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'quantity' => 'integer',
        ];
    }

    public function units()
    {
        return $this->hasMany(ResourceUnit::class, 'resource_id');
    }

    public function scopeActive($query)
    {
        return $query->where('is_active', true);
    }

    public function scopeByType($query, string $type)
    {
        return $query->where('resource_type', $type);
    }
}