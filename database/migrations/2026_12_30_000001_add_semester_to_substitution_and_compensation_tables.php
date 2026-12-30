<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['substitution_duties', 'compensation'] as $tableName) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            if (! Schema::hasColumn($tableName, 'semester')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->string('semester', 10)->nullable()->index();
                });

                // Backfill from linked subject's sem_mode where available.
                if (Schema::hasTable('subjects') && Schema::hasColumn($tableName, 'subject_id')) {
                    DB::table($tableName)
                        ->whereNull('semester')
                        ->whereNotNull('subject_id')
                        ->orderBy('id')
                        ->chunkById(500, function ($rows) use ($tableName) {
                            $subjectIds = $rows->pluck('subject_id')->unique()->values()->all();
                            $semModes = DB::table('subjects')
                                ->whereIn('id', $subjectIds)
                                ->pluck('sem_mode', 'id');

                            foreach ($rows as $row) {
                                $mode = trim((string) ($semModes[$row->subject_id] ?? ''));
                                $semester = $mode !== '' ? ucfirst(strtolower($mode)) : 'Odd';
                                DB::table($tableName)
                                    ->where('id', $row->id)
                                    ->update(['semester' => $semester]);
                            }
                        });
                }
            }
        }
    }

    public function down(): void
    {
        foreach (['substitution_duties', 'compensation'] as $tableName) {
            if (Schema::hasTable($tableName) && Schema::hasColumn($tableName, 'semester')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->dropIndex(['semester']);
                    $table->dropColumn('semester');
                });
            }
        }
    }
};
