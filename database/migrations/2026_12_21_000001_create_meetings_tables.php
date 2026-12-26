<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('meetings')) {
            Schema::create('meetings', function (Blueprint $table) {
                $table->id();
                $table->string('title', 200);
                $table->string('meeting_type', 40)->default('department');
                // departments.id and employees.id are signed int(11) in MySQL.
                $table->integer('department_id')->nullable();
                $table->date('meeting_date');
                $table->string('start_time', 8)->nullable();
                $table->string('end_time', 8)->nullable();
                $table->string('venue', 120)->nullable();
                $table->integer('chairperson_id')->nullable();
                $table->json('attendee_ids')->nullable();
                $table->text('agenda')->nullable();
                $table->longText('minutes')->nullable();
                $table->string('attachment_path', 255)->nullable();
                $table->string('attachment_name', 255)->nullable();
                $table->string('status', 20)->default('completed');
                $table->integer('created_by')->nullable();
                $table->timestamps();

                $table->foreign('department_id')->references('id')->on('departments')->onDelete('set null');
                $table->foreign('chairperson_id')->references('id')->on('employees')->onDelete('set null');
                $table->foreign('created_by')->references('id')->on('employees')->onDelete('set null');

                $table->index(['meeting_date', 'meeting_type'], 'meetings_date_type_idx');
                $table->index(['department_id', 'meeting_date'], 'meetings_dept_date_idx');
                $table->index(['status', 'meeting_date'], 'meetings_status_date_idx');
            });
        }

        if (! Schema::hasTable('meeting_action_items')) {
            Schema::create('meeting_action_items', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('meeting_id');
                $table->string('task', 255);
                $table->integer('owner_id')->nullable();
                $table->date('due_date')->nullable();
                $table->string('status', 20)->default('open');
                $table->timestamps();

                $table->foreign('meeting_id')->references('id')->on('meetings')->onDelete('cascade');
                $table->foreign('owner_id')->references('id')->on('employees')->onDelete('set null');

                $table->index(['meeting_id', 'status'], 'mai_meeting_status_idx');
                $table->index(['owner_id', 'status', 'due_date'], 'mai_owner_status_due_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('meeting_action_items');
        Schema::dropIfExists('meetings');
    }
};
