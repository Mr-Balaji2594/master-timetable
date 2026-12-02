<?php

namespace App\Models\Concerns;

use Illuminate\Database\Eloquent\Builder;

trait FiltersByActiveSemester
{
    protected static function bootFiltersByActiveSemester(): void
    {
        static::creating(function ($model) {
            $column = $model->getSemesterColumn();
            if (empty($model->{$column})) {
                $model->{$column} = setting('academic_semester', 'Odd');
            }
        });
    }

    /**
     * Scope records to the active academic semester.
     */
    public function scopeForActiveSemester(Builder $query, ?string $semester = null): Builder
    {
        $semester = $semester ?? setting('academic_semester', 'Odd');

        if (! $semester) {
            return $query;
        }

        $column = $this->getSemesterColumn();

        // Legacy untagged rows (NULL / empty) belong to Odd until backfilled.
        if (strtolower($semester) === 'odd') {
            return $query->where(function (Builder $q) use ($column) {
                $q->whereNull($column)
                    ->orWhere($column, '')
                    ->orWhereRaw("LOWER({$column}) = 'odd'");
            });
        }

        return $query->whereRaw("LOWER({$column}) = ?", [strtolower($semester)]);
    }

    protected function getSemesterColumn(): string
    {
        return 'semester';
    }
}
