<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('lesson_plans')) {
            DB::table('lesson_plans')
                ->where(fn ($q) => $q->whereNull('semester')->orWhere('semester', ''))
                ->update(['semester' => 'Odd']);
        }

        if (Schema::hasTable('timetable')) {
            DB::table('timetable')
                ->where(fn ($q) => $q->whereNull('semester')->orWhere('semester', ''))
                ->update(['semester' => 'Odd']);
        }
    }

    public function down(): void
    {
        // Data backfill only; no destructive rollback.
    }
};
