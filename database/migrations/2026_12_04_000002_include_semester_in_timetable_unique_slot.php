<?php

use Illuminate\Database\Migrations\Migration;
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
        if ($this->isSqlite()) {
            DB::statement('DROP INDEX IF EXISTS "unique_slot"');
            DB::statement('CREATE UNIQUE INDEX "unique_slot" ON "timetable" ("class_id", "day_of_week", "period_no", "semester")');

            return;
        }

        DB::statement('ALTER TABLE `timetable` DROP INDEX `unique_slot`, ADD UNIQUE KEY `unique_slot` (`class_id`, `day_of_week`, `period_no`, `semester`)');
    }

    public function down(): void
    {
        if ($this->isSqlite()) {
            DB::statement('DROP INDEX IF EXISTS "unique_slot"');
            DB::statement('CREATE UNIQUE INDEX "unique_slot" ON "timetable" ("class_id", "day_of_week", "period_no")');

            return;
        }

        DB::statement('ALTER TABLE `timetable` DROP INDEX `unique_slot`, ADD UNIQUE KEY `unique_slot` (`class_id`, `day_of_week`, `period_no`)');
    }
};
