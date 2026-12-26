<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('leave_requests')) {
            Schema::table('leave_requests', function (Blueprint $table) {
                if (! Schema::hasColumn('leave_requests', 'attachment_path')) {
                    $table->string('attachment_path', 255)->nullable()->after('reason');
                }
                if (! Schema::hasColumn('leave_requests', 'attachment_name')) {
                    $table->string('attachment_name', 255)->nullable()->after('attachment_path');
                }
            });
        }

        if (Schema::hasTable('lesson_plans')) {
            Schema::table('lesson_plans', function (Blueprint $table) {
                if (! Schema::hasColumn('lesson_plans', 'attachment_path')) {
                    $table->string('attachment_path', 255)->nullable()->after('description');
                }
                if (! Schema::hasColumn('lesson_plans', 'attachment_name')) {
                    $table->string('attachment_name', 255)->nullable()->after('attachment_path');
                }
                if (! Schema::hasColumn('lesson_plans', 'resource_url')) {
                    $table->string('resource_url', 500)->nullable()->after('attachment_name');
                }
            });
        }

        if (! Schema::hasTable('notices')) {
            Schema::create('notices', function (Blueprint $table) {
                $table->id();
                $table->string('title', 200);
                $table->text('body');
                $table->string('category', 30)->default('general'); // general, academic, exam, hr, urgent
                $table->string('priority', 20)->default('normal');  // normal, important, urgent
                $table->string('target_role', 40)->nullable();      // null = all roles
                $table->integer('target_department_id')->nullable(); // matches departments.id int(11)
                $table->boolean('is_pinned')->default(false);
                $table->date('expires_at')->nullable();
                $table->string('attachment_path', 255)->nullable();
                $table->string('attachment_name', 255)->nullable();
                $table->integer('created_by')->nullable(); // matches employees.id int(11)
                $table->timestamps();

                $table->index(['is_pinned', 'created_at']);
                $table->index('expires_at');
                $table->foreign('target_department_id')->references('id')->on('departments')->nullOnDelete();
                $table->foreign('created_by')->references('id')->on('employees')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('notice_reads')) {
            Schema::create('notice_reads', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('notice_id');
                $table->integer('employee_id'); // matches employees.id int(11)
                $table->timestamp('read_at')->useCurrent();

                $table->unique(['notice_id', 'employee_id']);
                $table->foreign('notice_id')->references('id')->on('notices')->onDelete('cascade');
                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('notice_reads');
        Schema::dropIfExists('notices');

        if (Schema::hasTable('lesson_plans')) {
            Schema::table('lesson_plans', function (Blueprint $table) {
                foreach (['resource_url', 'attachment_name', 'attachment_path'] as $col) {
                    if (Schema::hasColumn('lesson_plans', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('leave_requests')) {
            Schema::table('leave_requests', function (Blueprint $table) {
                foreach (['attachment_name', 'attachment_path'] as $col) {
                    if (Schema::hasColumn('leave_requests', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};
