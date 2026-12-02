<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            if (! Schema::hasColumn('employees', 'photo_path')) {
                $table->string('photo_path')->nullable()->after('phone');
            }
            if (! Schema::hasColumn('employees', 'bio')) {
                $table->text('bio')->nullable()->after('photo_path');
            }
            if (! Schema::hasColumn('employees', 'research_interests')) {
                $table->text('research_interests')->nullable()->after('bio');
            }
            if (! Schema::hasColumn('employees', 'skills')) {
                $table->text('skills')->nullable()->after('research_interests');
            }
            if (! Schema::hasColumn('employees', 'qualifications')) {
                $table->json('qualifications')->nullable()->after('skills');
            }
            if (! Schema::hasColumn('employees', 'experience')) {
                $table->json('experience')->nullable()->after('qualifications');
            }
            if (! Schema::hasColumn('employees', 'publications')) {
                $table->json('publications')->nullable()->after('experience');
            }
        });
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            $columns = ['photo_path', 'bio', 'research_interests', 'skills', 'qualifications', 'experience', 'publications'];
            foreach ($columns as $column) {
                if (Schema::hasColumn('employees', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
