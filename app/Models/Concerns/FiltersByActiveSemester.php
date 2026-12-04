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

        $column = $query->qualifyColumn($this->getSemesterColumn());

        $lower = strtolower($semester);
        $variants = array_values(array_unique([$semester, $lower, ucfirst($lower)]));

        // Legacy untagged rows (NULL / empty) belong to Odd until backfilled.
        if ($lower === 'odd') {
            return $query->where(function (Builder $q) use ($column, $variants) {
                $q->whereNull($column)
                    ->orWhere($column, '')
                    ->orWhereIn($column, $variants);
            });
        }

        return $query->whereIn($column, $variants);
    }

    protected function getSemesterColumn(): string
    {
        return 'semester';
    }
}
