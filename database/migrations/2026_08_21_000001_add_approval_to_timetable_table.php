<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('timetable', function (Blueprint $table) {
            if (!Schema::hasColumn('timetable', 'status')) {
                $table->string('status', 30)->default('approved')->after('room_no');
            }
            if (!Schema::hasColumn('timetable', 'hod_approved_by')) {
                $table->unsignedBigInteger('hod_approved_by')->nullable()->after('status');
            }
            if (!Schema::hasColumn('timetable', 'hod_approved_at')) {
                $table->timestamp('hod_approved_at')->nullable()->after('hod_approved_by');
            }
            if (!Schema::hasColumn('timetable', 'principal_approved_by')) {
                $table->unsignedBigInteger('principal_approved_by')->nullable()->after('hod_approved_at');
            }
            if (!Schema::hasColumn('timetable', 'principal_approved_at')) {
                $table->timestamp('principal_approved_at')->nullable()->after('principal_approved_by');
            }
        });
    }

    public function down(): void
    {
        Schema::table('timetable', function (Blueprint $table) {
            $table->dropColumn(['status', 'hod_approved_by', 'hod_approved_at', 'principal_approved_by', 'principal_approved_at']);
        });
    }
};