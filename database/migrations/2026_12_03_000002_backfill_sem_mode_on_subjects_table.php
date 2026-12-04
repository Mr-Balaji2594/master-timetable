<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('subjects')) {
            return;
        }

        if (!Schema::hasColumn('subjects', 'sem_mode')) {
            Schema::table('subjects', function (Blueprint $table) {
                $table->string('sem_mode', 10)->nullable()->after('sem');
            });
        }

        DB::table('subjects')
            ->where(fn ($q) => $q->whereNull('sem_mode')->orWhere('sem_mode', ''))
            ->whereIn('sem', ['I', 'III', 'V', '1', '3', '5'])
            ->update(['sem_mode' => 'Odd']);

        DB::table('subjects')
            ->where(fn ($q) => $q->whereNull('sem_mode')->orWhere('sem_mode', ''))
            ->whereIn('sem', ['II', 'IV', 'VI', '2', '4', '6'])
            ->update(['sem_mode' => 'Even']);
    }

    public function down(): void
    {
        // Data backfill only; keep existing sem_mode column.
    }
};
