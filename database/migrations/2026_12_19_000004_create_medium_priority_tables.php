<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('exam_schedules')) {
            Schema::create('exam_schedules', function (Blueprint $table) {
                $table->id();
                $table->string('exam_name', 120);
                $table->date('exam_date');
                $table->string('session', 10)->default('FN'); // FN / AN
                $table->string('start_time', 8)->nullable();
                $table->string('end_time', 8)->nullable();
                $table->string('semester', 10)->nullable();
                $table->integer('class_id')->nullable();   // matches classes.id int(11)
                $table->integer('subject_id')->nullable(); // matches subjects.id int(11)
                $table->string('room_no', 40)->nullable();
                $table->string('notes', 300)->nullable();
                $table->integer('created_by')->nullable(); // matches employees.id int(11)
                $table->timestamps();

                $table->index(['exam_date', 'session']);
                $table->foreign('class_id')->references('id')->on('classes')->nullOnDelete();
                $table->foreign('subject_id')->references('id')->on('subjects')->nullOnDelete();
                $table->foreign('created_by')->references('id')->on('employees')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('exam_invigilations')) {
            Schema::create('exam_invigilations', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('exam_schedule_id');
                $table->integer('employee_id'); // matches employees.id int(11)
                $table->string('room_no', 40)->nullable();
                $table->string('duty_role', 25)->default('invigilator'); // chief, invigilator, reliever
                $table->string('status', 20)->default('assigned');       // assigned, completed, relieved
                $table->string('notes', 200)->nullable();
                $table->timestamps();

                $table->unique(['exam_schedule_id', 'employee_id']);
                $table->foreign('exam_schedule_id')->references('id')->on('exam_schedules')->onDelete('cascade');
                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
            });
        }

        if (! Schema::hasTable('approval_delegations')) {
            Schema::create('approval_delegations', function (Blueprint $table) {
                $table->id();
                $table->integer('from_employee_id');          // HOD being delegated
                $table->integer('to_employee_id');            // Acting staff member
                $table->integer('department_id')->nullable(); // optional specific department
                $table->date('starts_on');
                $table->date('ends_on');
                $table->string('reason', 255)->nullable();
                $table->boolean('is_active')->default(true);
                $table->integer('created_by')->nullable();
                $table->timestamps();

                $table->index(['to_employee_id', 'is_active', 'starts_on', 'ends_on'], 'ad_to_active_dates_idx');
                $table->foreign('from_employee_id')->references('id')->on('employees')->onDelete('cascade');
                $table->foreign('to_employee_id')->references('id')->on('employees')->onDelete('cascade');
                $table->foreign('department_id')->references('id')->on('departments')->nullOnDelete();
                $table->foreign('created_by')->references('id')->on('employees')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('salary_revisions')) {
            Schema::create('salary_revisions', function (Blueprint $table) {
                $table->id();
                $table->integer('employee_id'); // matches employees.id int(11)
                $table->decimal('basic_pay', 12, 2)->default(0);
                $table->decimal('hra', 12, 2)->default(0);
                $table->decimal('da', 12, 2)->default(0);
                $table->decimal('ta', 12, 2)->default(0);
                $table->decimal('special_allowance', 12, 2)->default(0);
                $table->decimal('pf_percent', 5, 2)->default(12);
                $table->decimal('esi_percent', 5, 2)->default(0);
                $table->decimal('professional_tax', 10, 2)->default(0);
                $table->decimal('tds_amount', 10, 2)->default(0);
                $table->decimal('other_deductions', 10, 2)->default(0);
                $table->decimal('gross_monthly', 12, 2)->default(0);
                $table->decimal('net_monthly', 12, 2)->default(0);
                $table->date('effective_from')->nullable();
                $table->string('reason', 255)->nullable();
                $table->integer('changed_by')->nullable(); // matches employees.id int(11)
                $table->timestamps();

                $table->index(['employee_id', 'created_at']);
                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
                $table->foreign('changed_by')->references('id')->on('employees')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('salary_revisions');
        Schema::dropIfExists('approval_delegations');
        Schema::dropIfExists('exam_invigilations');
        Schema::dropIfExists('exam_schedules');
    }
};
