<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('employee_subjects') && !Schema::hasColumn('employee_subjects', 'semester')) {
            Schema::table('employee_subjects', function (Blueprint $table) {
                $table->string('semester', 20)->nullable()->after('subject_id');
                $table->index('semester', 'employee_subjects_semester_index');
            });

            DB::table('employee_subjects')
                ->where(fn ($q) => $q->whereNull('semester')->orWhere('semester', ''))
                ->update(['semester' => 'Odd']);
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('employee_subjects') && Schema::hasColumn('employee_subjects', 'semester')) {
            Schema::table('employee_subjects', function (Blueprint $table) {
                $table->dropIndex('employee_subjects_semester_index');
                $table->dropColumn('semester');
            });
        }
    }
};
