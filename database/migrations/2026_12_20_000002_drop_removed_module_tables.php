<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::dropIfExists('dispatch_logs');
        Schema::dropIfExists('calendar_feeds');
        Schema::dropIfExists('inspection_snapshots');

        if (Schema::hasTable('settings')) {
            DB::table('settings')->whereIn('key', [
                'module_green_campus_enabled',
                'module_dispatch_center_enabled',
                'module_calendar_sync_enabled',
                'module_inspection_binder_enabled',
                'whatsapp_enabled',
                'whatsapp_phone_number_id',
                'whatsapp_access_token',
            ])->delete();
        }
    }

    public function down(): void
    {
        // Intentionally irreversible module removal.
    }
};
