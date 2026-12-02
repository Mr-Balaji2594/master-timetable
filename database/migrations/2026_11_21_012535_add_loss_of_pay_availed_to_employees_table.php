<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            if (! Schema::hasColumn('employees', 'loss_of_pay_availed')) {
                $table->decimal('loss_of_pay_availed', 5, 1)->default(0)->after('earned_leave_availed');
            }
        });
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            if (Schema::hasColumn('employees', 'loss_of_pay_availed')) {
                $table->dropColumn('loss_of_pay_availed');
            }
        });
    }
};
