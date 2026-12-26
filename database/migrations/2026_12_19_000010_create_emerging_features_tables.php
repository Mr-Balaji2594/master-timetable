<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('issued_documents')) {
            Schema::create('issued_documents', function (Blueprint $table) {
                $table->id();
                $table->string('doc_type', 40); // on_duty_order, service_certificate, salary_certificate, exam_duty_order
                $table->integer('employee_id'); // matches employees.id int(11)
                $table->string('reference_no', 60)->unique();
                $table->string('title', 200);
                $table->string('checksum', 64)->unique(); // SHA-256 hex
                $table->longText('payload_json');
                $table->integer('issued_by')->nullable();
                $table->timestamp('issued_at')->useCurrent();

                $table->index(['employee_id', 'doc_type'], 'id_emp_type_idx');
                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
                $table->foreign('issued_by')->references('id')->on('employees')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('calendar_feeds')) {
            Schema::create('calendar_feeds', function (Blueprint $table) {
                $table->id();
                $table->integer('employee_id')->unique(); // matches employees.id int(11)
                $table->string('token', 64)->unique();
                $table->boolean('is_active')->default(true);
                $table->timestamp('last_synced_at')->nullable();
                $table->timestamps();

                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
            });
        }

        if (! Schema::hasTable('dispatch_logs')) {
            Schema::create('dispatch_logs', function (Blueprint $table) {
                $table->id();
                $table->string('channel', 25)->default('in_app'); // in_app, whatsapp
                $table->integer('recipient_employee_id')->nullable();
                $table->string('recipient_target', 120)->nullable();
                $table->string('subject', 160);
                $table->text('body');
                $table->string('status', 20)->default('sent'); // sent, failed, queued
                $table->string('error_message', 300)->nullable();
                $table->integer('sent_by')->nullable();
                $table->timestamp('sent_at')->useCurrent();

                $table->index(['channel', 'sent_at'], 'dl_channel_sent_idx');
                $table->foreign('recipient_employee_id')->references('id')->on('employees')->nullOnDelete();
                $table->foreign('sent_by')->references('id')->on('employees')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('dispatch_logs');
        Schema::dropIfExists('calendar_feeds');
        Schema::dropIfExists('issued_documents');
    }
};
