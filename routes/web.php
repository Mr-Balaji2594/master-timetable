<?php

use App\Http\Controllers\Auth\ForgotPasswordController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\AuditLogController;
use App\Http\Controllers\BulkUploadController;
use App\Http\Controllers\ClassController;
use App\Http\Controllers\CompensationController;
use App\Http\Controllers\CommonPaperController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DepartmentController;
use App\Http\Controllers\EarnedLeaveController;
use App\Http\Controllers\EmployeeController;
use App\Http\Controllers\LeaveBalanceController;
use App\Http\Controllers\LeaveController;
use App\Http\Controllers\LoginAttemptController;
use App\Http\Controllers\LessonPlanController;
use App\Http\Controllers\LessonReportController;
use App\Http\Controllers\PasswordController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\StaffSubjectController;
use App\Http\Controllers\SubjectController;
use App\Http\Controllers\SubstitutionController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\TimetableController;
use App\Http\Controllers\AcademicCalendarController;
use App\Http\Controllers\WorkloadController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('login', [LoginController::class, 'create'])->name('login');
    Route::post('login', [LoginController::class, 'store'])->middleware('throttle:10,1');
    Route::get('forgot-password', [ForgotPasswordController::class, 'showForgotForm'])->name('password.request');
    Route::post('forgot-password', [ForgotPasswordController::class, 'sendResetLink'])->middleware('throttle:5,1')->name('password.email');
    Route::post('forgot-password/reset', [ForgotPasswordController::class, 'verifyOtpReset'])->middleware('throttle:5,1')->name('password.otp-reset');
    Route::get('reset-password/{token}', [ForgotPasswordController::class, 'showResetForm'])->name('password.reset');
    Route::post('reset-password', [ForgotPasswordController::class, 'resetPassword'])->middleware('throttle:5,1')->name('password.update');
});

Route::middleware('auth')->group(function () {
    Route::post('logout', [LoginController::class, 'destroy'])->name('logout');

    Route::get('/', [DashboardController::class, 'index'])->name('dashboard')->middleware('role:any');

    Route::resource('departments', DepartmentController::class)->except(['show', 'edit', 'create'])->middleware('role:management');
    Route::resource('employees', EmployeeController::class)->except(['show', 'edit', 'create'])->middleware('role:management');
    Route::post('employees/{employee}/reset-password', [EmployeeController::class, 'resetPassword'])->name('employees.reset-password')->middleware('role:management');
    Route::post('employees/{employee}/toggle-status', [EmployeeController::class, 'toggleStatus'])->name('employees.toggle-status')->middleware('role:management');

    Route::get('profile', [ProfileController::class, 'show'])->name('profile.show')->middleware('role:any');
    Route::put('profile', [ProfileController::class, 'update'])->name('profile.update')->middleware('role:any');
    Route::get('profile-photo/{filename}', [ProfileController::class, 'photo'])->where('filename', '[A-Za-z0-9._-]+')->name('profile.photo');
    Route::get('storage/profiles/{filename}', [ProfileController::class, 'photo'])->where('filename', '[A-Za-z0-9._-]+');
    Route::get('profile/{employee:emp_id}', [ProfileController::class, 'show'])->name('profile.view')->middleware('role:management');
    Route::put('profile/{employee:emp_id}', [ProfileController::class, 'update'])->name('profile.update.other')->middleware('role:management');
    Route::post('classes/promote', [ClassController::class, 'promote'])->name('classes.promote')->middleware('role:management');
    Route::resource('classes', ClassController::class)->except(['show', 'edit', 'create'])->middleware('role:management');
    Route::resource('subjects', SubjectController::class)->except(['show', 'edit', 'create'])->middleware('role:management');

    Route::resource('staff-subjects', StaffSubjectController::class)->except(['show', 'edit', 'create'])->middleware('role:any');

    Route::get('timetable', [TimetableController::class, 'index'])->name('timetable.index')->middleware('role:any');
    Route::post('timetable', [TimetableController::class, 'store'])->name('timetable.store')->middleware('role:any');
    Route::put('timetable/{slot}', [TimetableController::class, 'update'])->name('timetable.update')->middleware('role:any');
    Route::delete('timetable/{slot}', [TimetableController::class, 'destroy'])->name('timetable.destroy')->middleware('role:any');
    Route::post('timetable/{slot}/approve-hod', [TimetableController::class, 'approveHod'])->name('timetable.approve-hod')->middleware('role:hod,principal,admin');
    Route::post('timetable/{slot}/approve-principal', [TimetableController::class, 'approvePrincipal'])->name('timetable.approve-principal')->middleware('role:principal,admin');
    Route::post('timetable/{slot}/reject', [TimetableController::class, 'reject'])->name('timetable.reject')->middleware('role:hod,principal,admin');

    Route::get('academic-calendar', [AcademicCalendarController::class, 'index'])->name('academic-calendar.index')->middleware('role:any');

    Route::resource('leave', LeaveController::class)->except(['show', 'edit', 'create'])->middleware('role:any');
    Route::post('leave/{leave}/approve-hod', [LeaveController::class, 'approveHod'])->name('leave.approve-hod')->middleware('role:hod,principal,admin');
    Route::post('leave/{leave}/approve-principal', [LeaveController::class, 'approvePrincipal'])->name('leave.approve-principal')->middleware('role:principal,admin');
    Route::post('leave/{leave}/reject', [LeaveController::class, 'reject'])->name('leave.reject')->middleware('role:hod,principal,admin');
    Route::post('leave/bulk-approve-hod', [LeaveController::class, 'bulkApproveHod'])->name('leave.bulk-approve-hod')->middleware('role:hod,principal,admin');
    Route::post('leave/bulk-approve-principal', [LeaveController::class, 'bulkApprovePrincipal'])->name('leave.bulk-approve-principal')->middleware('role:principal,admin');
    Route::post('leave/bulk-reject', [LeaveController::class, 'bulkReject'])->name('leave.bulk-reject')->middleware('role:hod,principal,admin');

    Route::resource('substitution', SubstitutionController::class)
        ->except(['show', 'edit', 'create', 'update', 'destroy'])
        ->middleware('role:any');
    Route::put('substitution/{substitution}', [SubstitutionController::class, 'update'])->name('substitution.update')->middleware('role:management');
    Route::delete('substitution/{substitution}', [SubstitutionController::class, 'destroy'])->name('substitution.destroy')->middleware('role:management');
    Route::post('substitution/{substitution}/complete', [SubstitutionController::class, 'complete'])->name('substitution.complete')->middleware('role:any');
    Route::post('substitution/{substitution}/cancel', [SubstitutionController::class, 'cancel'])->name('substitution.cancel')->middleware('role:any');

    Route::get('compensations', [CompensationController::class, 'index'])->name('compensations.index')->middleware('role:any');
    Route::post('compensations', [CompensationController::class, 'store'])->name('compensations.store')->middleware('role:any');
    Route::post('compensations/{compensation}/complete', [CompensationController::class, 'complete'])->name('compensations.complete')->middleware('role:any');
    Route::post('compensations/{compensation}/approve', [CompensationController::class, 'approve'])->name('compensations.approve')->middleware('role:management');
    Route::post('compensations/{compensation}/cancel', [CompensationController::class, 'cancel'])->name('compensations.cancel')->middleware('role:any');

    Route::get('workload', [WorkloadController::class, 'index'])->name('workload.index')->middleware('role:admin,principal,hod');
    Route::post('workload', [WorkloadController::class, 'store'])->name('workload.store')->middleware('role:admin,principal,hod');
    Route::put('workload/{workload}', [WorkloadController::class, 'update'])->name('workload.update')->middleware('role:admin,principal,hod');
    Route::delete('workload/{workload}', [WorkloadController::class, 'destroy'])->name('workload.destroy')->middleware('role:admin,principal,hod');

    Route::resource('lesson-plans', LessonPlanController::class)->except(['show', 'edit', 'create'])->middleware('role:any');
    Route::post('lesson-plans/{lessonPlan}/approve-hod', [LessonPlanController::class, 'approveHod'])->name('lesson-plans.approve-hod')->middleware('role:hod,principal,admin');
    Route::post('lesson-plans/{lessonPlan}/approve-principal', [LessonPlanController::class, 'approvePrincipal'])->name('lesson-plans.approve-principal')->middleware('role:principal,admin');
    Route::post('lesson-plans/{lessonPlan}/reject', [LessonPlanController::class, 'reject'])->name('lesson-plans.reject')->middleware('role:hod,principal,admin');
    Route::post('lesson-plans/bulk-approve-hod', [LessonPlanController::class, 'bulkApproveHod'])->name('lesson-plans.bulk-approve-hod')->middleware('role:hod,principal,admin');
    Route::post('lesson-plans/bulk-approve-principal', [LessonPlanController::class, 'bulkApprovePrincipal'])->name('lesson-plans.bulk-approve-principal')->middleware('role:principal,admin');
    Route::post('lesson-plans/bulk-reject', [LessonPlanController::class, 'bulkReject'])->name('lesson-plans.bulk-reject')->middleware('role:hod,principal,admin');

    Route::get('lesson-reports', [LessonReportController::class, 'index'])->name('lesson-reports.index')->middleware('role:any');
    Route::get('lesson-reports/export', [LessonReportController::class, 'export'])->name('lesson-reports.export')->middleware('role:any');

    Route::get('common-papers', [CommonPaperController::class, 'index'])->name('common-papers.index')->middleware('role:admin,principal');
    Route::post('common-papers/allocate', [CommonPaperController::class, 'allocate'])->name('common-papers.allocate')->middleware('role:admin,principal');
    Route::put('common-papers/allocate/{commonPaperAllocation}', [CommonPaperController::class, 'update'])->name('common-papers.update')->middleware('role:admin,principal');
    Route::delete('common-papers/allocate/{commonPaperAllocation}', [CommonPaperController::class, 'destroy'])->name('common-papers.destroy')->middleware('role:admin,principal');

    Route::get('bulk-upload', [BulkUploadController::class, 'index'])->name('bulk-upload.index')->middleware('role:admin');
    Route::post('bulk-upload/import', [BulkUploadController::class, 'import'])->name('bulk-upload.import')->middleware('role:admin');

    Route::get('leave-balance', [LeaveBalanceController::class, 'index'])->name('leave-balance.index')->middleware('role:admin');
    Route::put('leave-balance/{employee}', [LeaveBalanceController::class, 'update'])->name('leave-balance.update')->middleware('role:admin');
    Route::post('leave-balance/reset', [LeaveBalanceController::class, 'reset'])->name('leave-balance.reset')->middleware('role:admin');

    Route::get('earned-leave', [EarnedLeaveController::class, 'index'])->name('earned-leave.index')->middleware('role:admin');
    Route::post('earned-leave/import', [EarnedLeaveController::class, 'import'])->name('earned-leave.import')->middleware('role:admin');
    Route::post('earned-leave/recalculate', [EarnedLeaveController::class, 'recalculate'])->name('earned-leave.recalculate')->middleware('role:admin');

    Route::get('audit-log', [AuditLogController::class, 'index'])->name('audit-log.index')->middleware('role:admin');

    Route::get('login-attempts', [LoginAttemptController::class, 'index'])->name('login-attempts.index')->middleware('role:admin');
    Route::post('login-attempts/reset/{empId}', [LoginAttemptController::class, 'reset'])->name('login-attempts.reset')->middleware('role:admin');
    Route::post('login-attempts/reset-all', [LoginAttemptController::class, 'resetAll'])->name('login-attempts.reset-all')->middleware('role:admin');

    Route::get('settings', [SettingsController::class, 'index'])->name('settings.index')->middleware('role:admin');
    Route::put('settings', [SettingsController::class, 'update'])->name('settings.update')->middleware('role:admin');
    Route::post('settings/test-telegram', [SettingsController::class, 'testTelegram'])->name('settings.test-telegram')->middleware('role:admin');

    Route::get('change-password', [PasswordController::class, 'index'])->name('change-password.index')->middleware('role:any');
    Route::post('change-password', [PasswordController::class, 'update'])->name('change-password.update')->middleware('role:any');

    // Resource Booking - Staff/HOD can submit requests
    Route::get('resource-booking', [App\Http\Controllers\ResourceController::class, 'index'])->name('resource-booking.index')->middleware('role:staff,hod,admin,principal');
    Route::post('resource-booking', [App\Http\Controllers\BookingRequestController::class, 'store'])->name('resource-booking.store')->middleware('role:staff,hod,admin,principal');

    // Resource Booking - Admin/Principal can manage all requests
    Route::get('resource-booking/admin', [App\Http\Controllers\BookingRequestController::class, 'adminIndex'])->name('resource-booking.admin')->middleware('role:admin,principal');
    Route::get('resource-booking/{bookingRequest}', [App\Http\Controllers\BookingRequestController::class, 'show'])->name('resource-booking.show')->middleware('role:staff,hod,admin,principal');
    Route::put('resource-booking/{bookingRequest}', [App\Http\Controllers\BookingRequestController::class, 'update'])->name('resource-booking.update')->middleware('role:staff,hod,admin,principal');
    Route::delete('resource-booking/{bookingRequest}', [App\Http\Controllers\BookingRequestController::class, 'destroy'])->name('resource-booking.destroy')->middleware('role:staff,hod,admin,principal');
    Route::post('resource-booking/{bookingRequest}/approve', [App\Http\Controllers\BookingRequestController::class, 'approve'])->name('resource-booking.approve')->middleware('role:admin,principal');
    Route::post('resource-booking/{bookingRequest}/reject', [App\Http\Controllers\BookingRequestController::class, 'reject'])->name('resource-booking.reject')->middleware('role:admin,principal');
    Route::post('resource-booking/{bookingRequest}/cancel', [App\Http\Controllers\BookingRequestController::class, 'cancel'])->name('resource-booking.cancel')->middleware('role:staff,hod,admin,principal');

    // Resource Management - Admin only
    Route::get('resources/manage', [App\Http\Controllers\ResourceController::class, 'manage'])->name('resources.manage')->middleware('role:admin');
    Route::post('resources', [App\Http\Controllers\ResourceController::class, 'store'])->name('resources.store')->middleware('role:admin');
    Route::put('resources/{resource}', [App\Http\Controllers\ResourceController::class, 'update'])->name('resources.update')->middleware('role:admin');
    Route::delete('resources/{resource}', [App\Http\Controllers\ResourceController::class, 'destroy'])->name('resources.destroy')->middleware('role:admin');
});

Route::get('/up', function () {
    return response()->json(['status' => 'ok']);
});
