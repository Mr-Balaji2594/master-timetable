<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('feedback_campaigns')) {
            Schema::create('feedback_campaigns', function (Blueprint $table) {
                $table->id();
                $table->string('token', 64)->unique();
                $table->string('title', 160);
                $table->string('semester', 10)->default('Odd');
                $table->string('academic_year', 20)->nullable();
                $table->integer('class_id');    // matches classes.id int(11)
                $table->integer('subject_id');  // matches subjects.id int(11)
                $table->integer('employee_id'); // matches employees.id int(11)
                $table->boolean('is_active')->default(true);
                $table->date('expires_at')->nullable();
                $table->unsignedInteger('max_responses')->default(120);
                $table->text('atr_notes')->nullable();
                $table->string('atr_status', 20)->default('open'); // open, reviewed, closed
                $table->integer('atr_by')->nullable();
                $table->timestamp('atr_at')->nullable();
                $table->integer('created_by')->nullable();
                $table->timestamps();

                $table->index(['employee_id', 'semester'], 'fc_emp_sem_idx');
                $table->index(['class_id', 'subject_id'], 'fc_cls_sub_idx');
                $table->foreign('class_id')->references('id')->on('classes')->onDelete('cascade');
                $table->foreign('subject_id')->references('id')->on('subjects')->onDelete('cascade');
                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
                $table->foreign('atr_by')->references('id')->on('employees')->nullOnDelete();
                $table->foreign('created_by')->references('id')->on('employees')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('feedback_responses')) {
            Schema::create('feedback_responses', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('campaign_id');
                $table->string('submission_hash', 64);
                $table->unsignedTinyInteger('q_knowledge');
                $table->unsignedTinyInteger('q_punctuality');
                $table->unsignedTinyInteger('q_communication');
                $table->unsignedTinyInteger('q_syllabus');
                $table->unsignedTinyInteger('q_mentoring');
                $table->decimal('overall_score', 3, 2);
                $table->string('comment', 600)->nullable();
                $table->timestamp('submitted_at')->useCurrent();

                $table->unique(['campaign_id', 'submission_hash'], 'fr_campaign_hash_unique');
                $table->foreign('campaign_id')->references('id')->on('feedback_campaigns')->onDelete('cascade');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('feedback_responses');
        Schema::dropIfExists('feedback_campaigns');
    }
};
