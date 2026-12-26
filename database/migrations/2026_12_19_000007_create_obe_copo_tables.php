<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('program_outcomes')) {
            Schema::create('program_outcomes', function (Blueprint $table) {
                $table->id();
                $table->integer('department_id')->nullable(); // null = institution-wide default POs
                $table->string('outcome_type', 10)->default('PO'); // PO, PSO
                $table->string('code', 15);
                $table->text('statement');
                $table->unsignedSmallInteger('sort_order')->default(0);
                $table->timestamps();

                $table->index(['department_id', 'outcome_type'], 'po_dept_type_idx');
                $table->foreign('department_id')->references('id')->on('departments')->onDelete('cascade');
            });
        }

        if (! Schema::hasTable('course_outcomes')) {
            Schema::create('course_outcomes', function (Blueprint $table) {
                $table->id();
                $table->integer('subject_id'); // matches subjects.id int(11)
                $table->string('code', 15);
                $table->text('statement');
                $table->string('bloom_level', 10)->default('L2'); // L1..L6
                $table->unsignedSmallInteger('sort_order')->default(0);
                $table->timestamps();

                $table->unique(['subject_id', 'code'], 'co_subject_code_unique');
                $table->foreign('subject_id')->references('id')->on('subjects')->onDelete('cascade');
            });
        }

        if (! Schema::hasTable('co_po_mappings')) {
            Schema::create('co_po_mappings', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('course_outcome_id');
                $table->unsignedBigInteger('program_outcome_id');
                $table->unsignedTinyInteger('level'); // 1=Low, 2=Medium, 3=High
                $table->timestamps();

                $table->unique(['course_outcome_id', 'program_outcome_id'], 'copo_pair_unique');
                $table->foreign('course_outcome_id')->references('id')->on('course_outcomes')->onDelete('cascade');
                $table->foreign('program_outcome_id')->references('id')->on('program_outcomes')->onDelete('cascade');
            });
        }

        if (Schema::hasTable('lesson_plans')) {
            Schema::table('lesson_plans', function (Blueprint $table) {
                if (! Schema::hasColumn('lesson_plans', 'co_code')) {
                    $table->string('co_code', 15)->nullable()->after('unit');
                }
                if (! Schema::hasColumn('lesson_plans', 'bloom_level')) {
                    $table->string('bloom_level', 10)->nullable()->after('co_code');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('lesson_plans')) {
            Schema::table('lesson_plans', function (Blueprint $table) {
                foreach (['bloom_level', 'co_code'] as $col) {
                    if (Schema::hasColumn('lesson_plans', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        Schema::dropIfExists('co_po_mappings');
        Schema::dropIfExists('course_outcomes');
        Schema::dropIfExists('program_outcomes');
    }
};
