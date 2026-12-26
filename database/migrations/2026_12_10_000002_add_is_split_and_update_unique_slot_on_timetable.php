<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private function isSqlite(): bool
    {
        return Schema::getConnection()->getDriverName() === 'sqlite';
    }

    public function up(): void
    {
        if (Schema::hasTable('timetable') && ! Schema::hasColumn('timetable', 'is_split')) {
            Schema::table('timetable', function (Blueprint $table) {
                $table->boolean('is_split')->default(false)->after('combined_group_id');
            });
        }

        if ($this->isSqlite()) {
            DB::statement('DROP INDEX IF EXISTS "unique_slot"');
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS "unique_slot_v2" ON "timetable" ("class_id", "subject_id", "day_of_week", "period_no", "semester")');

            return;
        }

        $hasOld = Schema::hasIndex('timetable', 'unique_slot');
        $hasNew = Schema::hasIndex('timetable', 'unique_slot_v2');

        if (! $hasNew) {
            DB::statement('ALTER TABLE `timetable` ADD UNIQUE KEY `unique_slot_v2` (`class_id`, `subject_id`, `day_of_week`, `period_no`, `semester`)');
        }
        if ($hasOld) {
            DB::statement('ALTER TABLE `timetable` DROP INDEX `unique_slot`');
        }
    }

    public function down(): void
    {
        if ($this->isSqlite()) {
            DB::statement('DROP INDEX IF EXISTS "unique_slot_v2"');
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS "unique_slot" ON "timetable" ("class_id", "day_of_week", "period_no", "semester")');
        } else {
            $hasOld = Schema::hasIndex('timetable', 'unique_slot');
            $hasNew = Schema::hasIndex('timetable', 'unique_slot_v2');

            if (! $hasOld) {
                DB::statement('ALTER TABLE `timetable` ADD UNIQUE KEY `unique_slot` (`class_id`, `day_of_week`, `period_no`, `semester`)');
            }
            if ($hasNew) {
                DB::statement('ALTER TABLE `timetable` DROP INDEX `unique_slot_v2`');
            }
        }

        if (Schema::hasTable('timetable') && Schema::hasColumn('timetable', 'is_split')) {
            Schema::table('timetable', function (Blueprint $table) {
                $table->dropColumn('is_split');
            });
        }
    }
};
