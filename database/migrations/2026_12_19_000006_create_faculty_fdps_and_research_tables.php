<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('faculty_fdps')) {
            Schema::create('faculty_fdps', function (Blueprint $table) {
                $table->id();
                $table->integer('employee_id'); // matches employees.id int(11)
                $table->string('event_type', 30)->default('fdp'); // fdp, workshop, seminar, conference, refresher, orientation, mooc
                $table->string('role_type', 25)->default('participant'); // participant, resource_person, organizer, chair
                $table->string('title', 255);
                $table->string('organizer', 200);
                $table->string('mode', 20)->default('offline'); // online, offline, hybrid
                $table->date('start_date');
                $table->date('end_date');
                $table->unsignedSmallInteger('duration_days')->default(1);
                $table->decimal('financial_support_amount', 10, 2)->default(0);
                $table->string('funding_source', 120)->nullable();
                $table->string('certificate_path', 255)->nullable();
                $table->string('certificate_name', 255)->nullable();
                $table->string('status', 20)->default('pending'); // pending, verified, rejected
                $table->integer('verified_by')->nullable(); // matches employees.id int(11)
                $table->timestamp('verified_at')->nullable();
                $table->string('review_remarks', 300)->nullable();
                $table->timestamps();

                $table->index(['employee_id', 'start_date'], 'fdp_emp_start_idx');
                $table->index(['status', 'start_date'], 'fdp_status_start_idx');
                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
                $table->foreign('verified_by')->references('id')->on('employees')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('research_records')) {
            Schema::create('research_records', function (Blueprint $table) {
                $table->id();
                $table->integer('employee_id'); // matches employees.id int(11)
                $table->string('record_type', 30)->default('journal'); // journal, conference_paper, book, book_chapter, patent, funded_project, consultancy
                $table->string('title', 300);
                $table->string('publication_name', 250)->nullable();
                $table->string('indexing', 40)->nullable(); // ugc_care, scopus, web_of_science, abdc, isbn, peer_reviewed, other
                $table->string('issn_isbn_doi', 150)->nullable();
                $table->date('publication_date');
                $table->string('volume_issue_pages', 100)->nullable();
                $table->string('author_position', 40)->nullable(); // first_author, corresponding, co_author, pi, co_pi
                $table->decimal('grant_amount', 12, 2)->default(0);
                $table->string('url', 300)->nullable();
                $table->string('document_path', 255)->nullable();
                $table->string('document_name', 255)->nullable();
                $table->string('status', 20)->default('pending'); // pending, verified, rejected
                $table->integer('verified_by')->nullable(); // matches employees.id int(11)
                $table->timestamp('verified_at')->nullable();
                $table->string('review_remarks', 300)->nullable();
                $table->timestamps();

                $table->index(['employee_id', 'publication_date'], 'rr_emp_pub_idx');
                $table->index(['status', 'record_type'], 'rr_status_type_idx');
                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
                $table->foreign('verified_by')->references('id')->on('employees')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('research_records');
        Schema::dropIfExists('faculty_fdps');
    }
};
