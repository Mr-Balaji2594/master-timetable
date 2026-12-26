<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('helpdesk_tickets')) {
            Schema::create('helpdesk_tickets', function (Blueprint $table) {
                $table->id();
                $table->string('ticket_number', 30)->unique();
                $table->integer('employee_id'); // matches employees.id int(11)
                $table->string('category', 30)->default('it'); // it, projector, electrical, furniture, plumbing, network, other
                $table->string('location', 120);
                $table->string('priority', 20)->default('normal'); // low, normal, high, urgent
                $table->string('subject', 160);
                $table->text('description');
                $table->string('status', 20)->default('open'); // open, in_progress, resolved, closed
                $table->integer('assigned_to')->nullable(); // matches employees.id int(11)
                $table->text('resolution_note')->nullable();
                $table->timestamp('resolved_at')->nullable();
                $table->timestamps();

                $table->index(['status', 'priority']);
                $table->index('employee_id');
                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
                $table->foreign('assigned_to')->references('id')->on('employees')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('helpdesk_tickets');
    }
};
