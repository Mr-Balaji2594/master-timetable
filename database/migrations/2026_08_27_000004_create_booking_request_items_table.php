<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('booking_request_items')) {
            Schema::create('booking_request_items', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('booking_request_id');
                $table->unsignedBigInteger('resource_unit_id');
                $table->datetime('booking_start');
                $table->datetime('booking_end');
                $table->enum('status', ['pending', 'allocated', 'released'])->default('pending');
                $table->timestamps();

                $table->foreign('booking_request_id')->references('id')->on('booking_requests')->onDelete('cascade');
                $table->foreign('resource_unit_id')->references('id')->on('resource_units')->onDelete('cascade');
                $table->index('booking_request_id');
                $table->index('resource_unit_id');
                $table->index(['booking_start', 'booking_end']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('booking_request_items');
    }
};