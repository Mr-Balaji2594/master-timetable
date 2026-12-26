<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('salary_structures')) {
            Schema::create('salary_structures', function (Blueprint $table) {
                $table->id();
                $table->integer('employee_id')->unique();
                $table->decimal('basic_pay', 12, 2)->default(0);
                $table->decimal('hra', 12, 2)->default(0);
                $table->decimal('da', 12, 2)->default(0);
                $table->decimal('ta', 12, 2)->default(0);
                $table->decimal('special_allowance', 12, 2)->default(0);
                $table->decimal('pf_percent', 5, 2)->default(12.00);
                $table->decimal('esi_percent', 5, 2)->default(0.00);
                $table->decimal('professional_tax', 10, 2)->default(0);
                $table->decimal('tds_amount', 10, 2)->default(0);
                $table->decimal('other_deductions', 10, 2)->default(0);
                $table->string('bank_name', 120)->nullable();
                $table->string('bank_account_no', 60)->nullable();
                $table->string('ifsc_code', 30)->nullable();
                $table->string('pan_number', 30)->nullable();
                $table->date('effective_from')->nullable();
                $table->timestamps();

                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
            });
        }

        if (! Schema::hasTable('payroll_runs')) {
            Schema::create('payroll_runs', function (Blueprint $table) {
                $table->id();
                $table->string('month', 7)->unique(); // YYYY-MM
                $table->string('month_label', 40);
                $table->unsignedSmallInteger('working_days')->default(26);
                $table->string('status', 20)->default('draft'); // draft, finalized, paid
                $table->decimal('total_gross', 14, 2)->default(0);
                $table->decimal('total_deductions', 14, 2)->default(0);
                $table->decimal('total_net', 14, 2)->default(0);
                $table->unsignedInteger('employee_count')->default(0);
                $table->integer('generated_by')->nullable();
                $table->timestamp('finalized_at')->nullable();
                $table->timestamp('paid_at')->nullable();
                $table->string('notes', 500)->nullable();
                $table->timestamps();

                $table->foreign('generated_by')->references('id')->on('employees')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('payroll_items')) {
            Schema::create('payroll_items', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('payroll_run_id');
                $table->integer('employee_id');
                $table->decimal('basic_pay', 12, 2)->default(0);
                $table->decimal('hra', 12, 2)->default(0);
                $table->decimal('da', 12, 2)->default(0);
                $table->decimal('ta', 12, 2)->default(0);
                $table->decimal('special_allowance', 12, 2)->default(0);
                $table->decimal('substitution_bonus', 12, 2)->default(0);
                $table->decimal('other_earnings', 12, 2)->default(0);
                $table->decimal('gross_earnings', 12, 2)->default(0);
                $table->unsignedSmallInteger('working_days')->default(26);
                $table->decimal('payable_days', 5, 1)->default(26);
                $table->decimal('paid_leave_days', 5, 1)->default(0);
                $table->decimal('lop_days', 5, 1)->default(0);
                $table->decimal('lop_deduction', 12, 2)->default(0);
                $table->decimal('pf_deduction', 12, 2)->default(0);
                $table->decimal('esi_deduction', 12, 2)->default(0);
                $table->decimal('professional_tax', 10, 2)->default(0);
                $table->decimal('tds_amount', 10, 2)->default(0);
                $table->decimal('other_deductions', 10, 2)->default(0);
                $table->decimal('total_deductions', 12, 2)->default(0);
                $table->decimal('net_pay', 12, 2)->default(0);
                $table->unsignedSmallInteger('subs_covered')->default(0);
                $table->string('status', 20)->default('draft');
                $table->string('remarks', 300)->nullable();
                $table->timestamps();

                $table->unique(['payroll_run_id', 'employee_id']);
                $table->foreign('payroll_run_id')->references('id')->on('payroll_runs')->onDelete('cascade');
                $table->foreign('employee_id')->references('id')->on('employees')->onDelete('cascade');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('payroll_items');
        Schema::dropIfExists('payroll_runs');
        Schema::dropIfExists('salary_structures');
    }
};
