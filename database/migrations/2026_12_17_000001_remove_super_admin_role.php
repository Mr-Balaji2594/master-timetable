<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('employees')) {
            DB::table('employees')
                ->where('role', 'super_admin')
                ->update(['role' => 'admin']);
        }

        if (Schema::hasTable('settings')) {
            $row = DB::table('settings')->where('key', 'employee_roles')->first();
            if ($row && is_string($row->value)) {
                $decoded = json_decode($row->value, true);
                if (is_array($decoded)) {
                    $filtered = array_values(array_filter(
                        $decoded,
                        fn ($item) => is_array($item) && ($item['key'] ?? null) !== 'super_admin'
                    ));
                    DB::table('settings')
                        ->where('key', 'employee_roles')
                        ->update(['value' => json_encode($filtered)]);
                }
            }
        }
    }

    public function down(): void
    {
        // One-way consolidation of super_admin into admin.
    }
};
