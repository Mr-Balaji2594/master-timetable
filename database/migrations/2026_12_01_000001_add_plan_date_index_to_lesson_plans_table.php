<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('lesson_plans') && !Schema::hasIndex('lesson_plans', 'lesson_plans_plan_date_idx')) {
            Schema::table('lesson_plans', fn (Blueprint $t) => $t->index(['plan_date'], 'lesson_plans_plan_date_idx'));
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('lesson_plans') && Schema::hasIndex('lesson_plans', 'lesson_plans_plan_date_idx')) {
            Schema::table('lesson_plans', fn (Blueprint $t) => $t->dropIndex('lesson_plans_plan_date_idx'));
        }
    }
};
