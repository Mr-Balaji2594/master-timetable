<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE `timetable` DROP INDEX `unique_slot`, ADD UNIQUE KEY `unique_slot` (`class_id`, `day_of_week`, `period_no`, `semester`)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE `timetable` DROP INDEX `unique_slot`, ADD UNIQUE KEY `unique_slot` (`class_id`, `day_of_week`, `period_no`)');
    }
};
