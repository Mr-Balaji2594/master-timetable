<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('booking_requests')) {
            Schema::create('booking_requests', function (Blueprint $table) {
                $table->id();

                // employees.id = INT SIGNED
                $table->integer('employee_id');

                // departments.id = assuming INT SIGNED
                $table->integer('department_id')->nullable();

                $table->string('purpose', 191);
                $table->text('description')->nullable();

                $table->enum('status', [
                    'pending_approval',
                    'approved',
                    'rejected',
                    'cancelled',
                    'completed'
                ])->default('pending_approval');

                $table->timestamp('requested_at')->useCurrent();
                $table->timestamp('approved_at')->nullable();
                $table->timestamp('rejected_at')->nullable();
                $table->timestamp('cancelled_at')->nullable();
                $table->timestamp('completed_at')->nullable();

                // employees.id = INT SIGNED
                $table->integer('admin_id')->nullable();

                $table->text('remarks')->nullable();
                $table->timestamp('expires_at')->nullable();

                $table->timestamps();

                // Foreign Keys
                $table->foreign('employee_id')
                    ->references('id')
                    ->on('employees')
                    ->onDelete('cascade');

                $table->foreign('department_id')
                    ->references('id')
                    ->on('departments')
                    ->onDelete('set null');

                $table->foreign('admin_id')
                    ->references('id')
                    ->on('employees')
                    ->onDelete('set null');

                // Indexes
                $table->index('status');
                $table->index('employee_id');
                $table->index('department_id');
                $table->index('expires_at');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('booking_requests');
    }
};