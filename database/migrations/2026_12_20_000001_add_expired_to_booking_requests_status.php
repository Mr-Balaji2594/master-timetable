<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('booking_requests')) {
            return;
        }

        $driver = DB::getDriverName();
        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            DB::statement(
                "ALTER TABLE booking_requests MODIFY status ENUM('pending_approval', 'approved', 'rejected', 'cancelled', 'completed', 'expired') NOT NULL DEFAULT 'pending_approval'"
            );
        } else {
            Schema::table('booking_requests', function (Blueprint $table) {
                $table->string('status', 32)->default('pending_approval')->change();
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('booking_requests')) {
            return;
        }

        $driver = DB::getDriverName();
        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            DB::table('booking_requests')->where('status', 'expired')->update(['status' => 'cancelled']);
            DB::statement(
                "ALTER TABLE booking_requests MODIFY status ENUM('pending_approval', 'approved', 'rejected', 'cancelled', 'completed') NOT NULL DEFAULT 'pending_approval'"
            );
        }
    }
};
