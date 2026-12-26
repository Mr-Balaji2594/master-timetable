<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('employees')) {
            Schema::table('employees', function (Blueprint $table) {
                if (! Schema::hasColumn('employees', 'totp_secret')) {
                    $table->text('totp_secret')->nullable()->after('remember_token');
                }
                if (! Schema::hasColumn('employees', 'totp_confirmed_at')) {
                    $table->timestamp('totp_confirmed_at')->nullable()->after('totp_secret');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('employees')) {
            Schema::table('employees', function (Blueprint $table) {
                $drops = [];
                if (Schema::hasColumn('employees', 'totp_confirmed_at')) {
                    $drops[] = 'totp_confirmed_at';
                }
                if (Schema::hasColumn('employees', 'totp_secret')) {
                    $drops[] = 'totp_secret';
                }
                if ($drops !== []) {
                    $table->dropColumn($drops);
                }
            });
        }
    }
};
