<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('timetable_drafts')) {
            Schema::create('timetable_drafts', function (Blueprint $table) {
                $table->id();
                $table->string('name', 160);
                $table->string('semester', 10)->default('Odd');
                $table->integer('department_id')->nullable(); // null = all departments
                $table->string('status', 20)->default('draft'); // draft, published
                $table->text('notes')->nullable();
                $table->integer('created_by')->nullable();
                $table->integer('published_by')->nullable();
                $table->timestamp('published_at')->nullable();
                $table->timestamps();

                $table->foreign('department_id')->references('id')->on('departments')->nullOnDelete();
                $table->foreign('created_by')->references('id')->on('employees')->nullOnDelete();
                $table->foreign('published_by')->references('id')->on('employees')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('timetable_draft_slots')) {
            Schema::create('timetable_draft_slots', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('draft_id');
                $table->integer('class_id');
                $table->integer('subject_id');
                $table->integer('employee_id');
                $table->unsignedTinyInteger('day_of_week');
                $table->unsignedTinyInteger('period_no');
                $table->string('room_no', 50)->nullable();
                $table->timestamps();

                $table->index(['draft_id', 'day_of_week', 'period_no'], 'tds_draft_slot_idx');
                $table->foreign('draft_id')->references('id')->on('timetable_drafts')->onDelete('cascade');
                $table->foreign('class_id')->references('id')->on('classes')->onDelete('cascade');
                $table->foreign('subject_id')->references('id')->on('subjects')->onDelete('cascade');
                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
            });
        }

        if (! Schema::hasTable('inspection_snapshots')) {
            Schema::create('inspection_snapshots', function (Blueprint $table) {
                $table->id();
                $table->string('title', 180);
                $table->string('year', 4);
                $table->string('semester', 10)->default('Odd');
                $table->string('checksum', 64)->unique(); // SHA-256 hex digest of canonical payload JSON
                $table->longText('payload_json');
                $table->integer('created_by')->nullable();
                $table->timestamp('frozen_at')->useCurrent();

                $table->foreign('created_by')->references('id')->on('employees')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('inspection_snapshots');
        Schema::dropIfExists('timetable_draft_slots');
        Schema::dropIfExists('timetable_drafts');
    }
};
