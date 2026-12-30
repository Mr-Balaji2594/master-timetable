<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['leave_requests', 'lesson_plans', 'timetable'] as $tableName) {
            if (Schema::hasTable($tableName) && ! Schema::hasColumn($tableName, 'rejection_reason')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->string('rejection_reason', 500)->nullable()->after('status');
                });
            }
        }
    }

    public function down(): void
    {
        foreach (['leave_requests', 'lesson_plans', 'timetable'] as $tableName) {
            if (Schema::hasTable($tableName) && Schema::hasColumn($tableName, 'rejection_reason')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->dropColumn('rejection_reason');
                });
            }
        }
    }
};
