<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('booking_requests') && ! Schema::hasColumn('booking_requests', 'uuid')) {
            Schema::table('booking_requests', function (Blueprint $table) {
                $table->uuid('uuid')->nullable()->unique()->after('id');
            });

            DB::table('booking_requests')->whereNull('uuid')->orderBy('id')->chunkById(200, function ($rows) {
                foreach ($rows as $row) {
                    DB::table('booking_requests')->where('id', $row->id)->update(['uuid' => (string) Str::uuid()]);
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('booking_requests') && Schema::hasColumn('booking_requests', 'uuid')) {
            Schema::table('booking_requests', fn (Blueprint $table) => $table->dropColumn('uuid'));
        }
    }
};
