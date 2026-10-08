<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('resource_units')) {
            Schema::create('resource_units', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('resource_id');
                $table->string('unit_number', 50);
                $table->enum('status', ['available', 'booked', 'maintenance', 'unavailable'])->default('available');
                $table->timestamp('maintenance_since')->nullable();
                $table->timestamp('maintenance_until')->nullable();
                $table->timestamps();

                $table->foreign('resource_id')->references('id')->on('resources')->onDelete('cascade');
                $table->unique(['resource_id', 'unit_number']);
                $table->index('resource_id');
                $table->index('status');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('resource_units');
    }
};