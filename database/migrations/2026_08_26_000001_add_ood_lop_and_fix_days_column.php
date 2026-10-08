<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('leave_requests', function (Blueprint $table) {
            if (Schema::hasColumn('leave_requests', 'days')) {
                $table->decimal('days', 5, 1)->default(1)->change();
            }
        });

        Schema::table('employees', function (Blueprint $table) {
            if (!Schema::hasColumn('employees', 'ood_leave_limit')) {
                $table->integer('ood_leave_limit')->default(0)->after('onduty_leave_limit');
            }
            if (!Schema::hasColumn('employees', 'ood_leave_availed')) {
                $table->decimal('ood_leave_availed', 5, 1)->default(0)->after('ood_leave_limit');
            }
            if (!Schema::hasColumn('employees', 'lop_availed')) {
                $table->decimal('lop_availed', 5, 1)->default(0)->after('earned_leave_availed');
            }
        });
    }

    public function down(): void
    {
        Schema::table('leave_requests', function (Blueprint $table) {
            $table->integer('days')->default(1)->change();
        });

        Schema::table('employees', function (Blueprint $table) {
            $table->dropColumn(['ood_leave_limit', 'ood_leave_availed', 'lop_availed']);
        });
    }
};
