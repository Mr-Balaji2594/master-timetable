<?php

use App\Http\Controllers\Api\EmployeeController;
use App\Http\Controllers\Api\V1\AcademicInsightsController;
use App\Http\Controllers\Api\V1\Admin\AcademicAdminController;
use App\Http\Controllers\Api\V1\Admin\GovernanceController;
use App\Http\Controllers\Api\V1\Admin\OperationsController;
use App\Http\Controllers\Api\V1\Admin\StaffAdminController;
use App\Http\Controllers\Api\V1\AttendanceController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CalendarController;
use App\Http\Controllers\Api\V1\CampusToolsController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\DeviceTokenController;
use App\Http\Controllers\Api\V1\DirectoryController;
use App\Http\Controllers\Api\V1\LeaveBenefitsController;
use App\Http\Controllers\Api\V1\LeaveController;
use App\Http\Controllers\Api\V1\NoticeController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\QrController;
use App\Http\Controllers\Api\V1\SubstitutionController;
use App\Http\Controllers\Api\V1\TimetableController;
use Illuminate\Support\Facades\Route;

// Existing session-authenticated internal endpoints (preserved as-is).
Route::middleware('auth')->group(function () {
    Route::get('get-employee-subjects', [EmployeeController::class, 'subjects'])->name('api.employee.subjects');
    Route::get('get-employee-classes', [EmployeeController::class, 'classes'])->name('api.employee.classes');
    Route::get('employees', [EmployeeController::class, 'employees'])->name('api.employees');
});

// Mobile API v1 (Sanctum Bearer token authentication).
Route::prefix('v1')->name('api.v1.')->group(function () {
    Route::get('departments', [AuthController::class, 'departments'])->middleware('throttle:60,1')->name('departments');

    Route::prefix('auth')->name('auth.')->group(function () {
        Route::post('login', [AuthController::class, 'login'])->middleware('throttle:10,1')->name('login');
        Route::post('totp/verify', [AuthController::class, 'verifyTotp'])->middleware('throttle:10,1')->name('totp.verify');

        Route::middleware(['auth:sanctum', 'api.active'])->group(function () {
            Route::get('me', [AuthController::class, 'me'])->name('me');
            Route::put('profile', [AuthController::class, 'updateProfile'])->name('profile.update');
            Route::post('change-password', [AuthController::class, 'changePassword'])->middleware('throttle:10,1')->name('change-password');
            Route::post('logout', [AuthController::class, 'logout'])->name('logout');
        });
    });

    // Phase 2 — Core Daily Workflows
    Route::middleware(['auth:sanctum', 'api.active', 'throttle:120,1'])->group(function () {
        Route::get('dashboard', [DashboardController::class, 'index'])->middleware('rbac:dashboard')->name('dashboard');

        Route::get('timetable/my', [TimetableController::class, 'my'])
            ->middleware(['module:module_timetable_enabled,Timetable Management', 'rbac:timetable'])
            ->name('timetable.my');
        Route::post('timetable/{slot}/approve-hod', [TimetableController::class, 'approveHod'])
            ->middleware(['module:module_timetable_enabled,Timetable Management', 'role:hod,principal,vice_principal,admin'])
            ->name('timetable.approve-hod');
        Route::post('timetable/{slot}/approve-principal', [TimetableController::class, 'approvePrincipal'])
            ->middleware(['module:module_timetable_enabled,Timetable Management', 'role:principal,vice_principal,admin'])
            ->name('timetable.approve-principal');
        Route::post('timetable/{slot}/reject', [TimetableController::class, 'reject'])
            ->middleware(['module:module_timetable_enabled,Timetable Management', 'role:hod,principal,vice_principal,admin'])
            ->name('timetable.reject');

        Route::prefix('notifications')->name('notifications.')->group(function () {
            Route::get('/', [NotificationController::class, 'index'])->name('index');
            Route::post('read-all', [NotificationController::class, 'readAll'])->name('read-all');
            Route::post('{notification}/read', [NotificationController::class, 'markRead'])->name('read');
        });

        Route::get('compensations', [LeaveBenefitsController::class, 'compensations'])
            ->middleware(['module:module_leave_enabled,Compensation', 'rbac:compensations'])
            ->name('compensations');
        Route::get('earned-leaves', [LeaveBenefitsController::class, 'earnedLeaves'])
            ->middleware(['module:module_earned_leave_enabled,Earned Leave', 'rbac:earned_leave'])
            ->name('earned-leaves');

        Route::prefix('substitutions')->name('substitutions.')
            ->middleware(['module:module_substitution_enabled,Substitutions', 'rbac:substitution'])
            ->group(function () {
                Route::get('/', [SubstitutionController::class, 'index'])->name('index');
                Route::post('{duty}/status', [SubstitutionController::class, 'updateStatus'])->name('status');
            });

        Route::prefix('leaves')->name('leaves.')
            ->middleware(['module:module_leave_enabled,Leave Management', 'rbac:leave'])
            ->group(function () {
                Route::get('/', [LeaveController::class, 'index'])->name('index');
                Route::post('/', [LeaveController::class, 'store'])->name('store');
                Route::put('{leave}', [LeaveController::class, 'update'])->name('update');
                Route::delete('{leave}', [LeaveController::class, 'destroy'])->name('destroy');
                Route::post('{leave}/approve-hod', [LeaveController::class, 'approveHod'])->name('approve-hod');
                Route::post('{leave}/approve-principal', [LeaveController::class, 'approvePrincipal'])->name('approve-principal');
                Route::post('{leave}/reject', [LeaveController::class, 'reject'])->name('reject');
            });

        Route::get('attendance/my', [AttendanceController::class, 'my'])
            ->middleware(['module:module_attendance_enabled,Biometric Attendance', 'rbac:attendance'])
            ->name('attendance.my');

        Route::prefix('notices')->name('notices.')
            ->middleware(['module:module_notices_enabled,Circulars & Notices', 'rbac:notices'])
            ->group(function () {
                Route::get('/', [NoticeController::class, 'index'])->name('index');
                Route::post('/', [NoticeController::class, 'store'])->name('store');
                Route::put('{notice}', [NoticeController::class, 'update'])->name('update');
                Route::delete('{notice}', [NoticeController::class, 'destroy'])->name('destroy');
                Route::post('{notice}/read', [NoticeController::class, 'markRead'])->name('read');
            });

        Route::get('academic-calendar', [CalendarController::class, 'index'])
            ->middleware(['module:module_academic_calendar_enabled,Academic Calendar', 'rbac:academic_calendar'])
            ->name('academic-calendar');

        Route::get('directory', [DirectoryController::class, 'index'])
            ->middleware(['module:module_directory_enabled,Staff Directory', 'rbac:directory'])
            ->name('directory');

        Route::get('quick-search', [CampusToolsController::class, 'quickSearch'])->name('quick-search');
        Route::get('rooms/free', [CampusToolsController::class, 'freeRooms'])
            ->middleware(['module:module_timetable_enabled,Timetable Management', 'rbac:timetable'])
            ->name('rooms.free');
        Route::get('live-pulse', [CampusToolsController::class, 'livePulse'])
            ->middleware(['module:module_live_pulse_enabled,Live Pulse Display', 'role:admin'])
            ->name('live-pulse');
        Route::get('workload', [CampusToolsController::class, 'workload'])
            ->middleware(['module:module_timetable_enabled,Timetable Management', 'rbac:timetable'])
            ->name('workload');
        Route::get('exams/my-duties', [CampusToolsController::class, 'myExamDuties'])
            ->middleware(['module:module_exams_enabled,Exams & Invigilation', 'rbac:exams'])
            ->name('exams.my-duties');

        // Phase 4 — Native Capabilities (Push Devices & QR Verification)
        Route::post('devices', [DeviceTokenController::class, 'store'])->name('devices.store');
        Route::delete('devices', [DeviceTokenController::class, 'destroy'])->name('devices.destroy');
        Route::post('qr/verify', [QrController::class, 'verify'])
            ->middleware('throttle:30,1')
            ->name('qr.verify');

        // Phase 3 — Full Admin & Management Suite
        Route::prefix('admin')->name('admin.')->group(function () {
            Route::get('employees', [StaffAdminController::class, 'index'])
                ->middleware(['module:module_employees_enabled,Staff Management', 'role:hod,vice_principal,principal,admin'])
                ->name('employees.index');
            Route::post('employees', [StaffAdminController::class, 'store'])
                ->middleware(['module:module_employees_enabled,Staff Management', 'role:vice_principal,principal,admin'])
                ->name('employees.store');
            Route::put('employees/{employee}', [StaffAdminController::class, 'update'])
                ->middleware(['module:module_employees_enabled,Staff Management', 'role:hod,vice_principal,principal,admin'])
                ->name('employees.update');
            Route::delete('employees/{employee}', [StaffAdminController::class, 'destroy'])
                ->middleware(['module:module_employees_enabled,Staff Management', 'role:admin'])
                ->name('employees.destroy');
            Route::post('employees/{employee}/toggle-status', [StaffAdminController::class, 'toggleStatus'])
                ->middleware(['module:module_employees_enabled,Staff Management', 'role:hod,vice_principal,principal,admin'])
                ->name('employees.toggle-status');

            Route::get('departments', [AcademicAdminController::class, 'departments'])
                ->middleware(['module:module_departments_enabled,Departments', 'rbac:departments'])
                ->name('departments');
            Route::post('departments', [AcademicAdminController::class, 'storeDepartment'])
                ->middleware(['module:module_departments_enabled,Departments', 'role:admin,principal'])
                ->name('departments.store');
            Route::put('departments/{department}', [AcademicAdminController::class, 'updateDepartment'])
                ->middleware(['module:module_departments_enabled,Departments', 'role:admin,principal'])
                ->name('departments.update');
            Route::delete('departments/{department}', [AcademicAdminController::class, 'destroyDepartment'])
                ->middleware(['module:module_departments_enabled,Departments', 'role:admin'])
                ->name('departments.destroy');

            Route::get('classes', [AcademicAdminController::class, 'classes'])
                ->middleware(['module:module_classes_enabled,Classes & Batches', 'rbac:classes'])
                ->name('classes');
            Route::post('classes', [AcademicAdminController::class, 'storeClass'])
                ->middleware(['module:module_classes_enabled,Classes & Batches', 'role:hod,vice_principal,principal,admin'])
                ->name('classes.store');
            Route::put('classes/{schoolClass}', [AcademicAdminController::class, 'updateClass'])
                ->middleware(['module:module_classes_enabled,Classes & Batches', 'role:hod,vice_principal,principal,admin'])
                ->name('classes.update');
            Route::delete('classes/{schoolClass}', [AcademicAdminController::class, 'destroyClass'])
                ->middleware(['module:module_classes_enabled,Classes & Batches', 'role:admin,principal'])
                ->name('classes.destroy');

            Route::get('subjects', [AcademicAdminController::class, 'subjects'])
                ->middleware(['module:module_subjects_enabled,Subjects Catalog', 'rbac:subjects'])
                ->name('subjects');
            Route::post('subjects', [AcademicAdminController::class, 'storeSubject'])
                ->middleware(['module:module_subjects_enabled,Subjects Catalog', 'role:hod,vice_principal,principal,admin'])
                ->name('subjects.store');
            Route::put('subjects/{subject}', [AcademicAdminController::class, 'updateSubject'])
                ->middleware(['module:module_subjects_enabled,Subjects Catalog', 'role:hod,vice_principal,principal,admin'])
                ->name('subjects.update');
            Route::delete('subjects/{subject}', [AcademicAdminController::class, 'destroySubject'])
                ->middleware(['module:module_subjects_enabled,Subjects Catalog', 'role:admin,principal'])
                ->name('subjects.destroy');

            Route::get('exams', [OperationsController::class, 'exams'])
                ->middleware(['module:module_exams_enabled,Exams & Invigilation', 'rbac:exams'])
                ->name('exams');
            Route::post('exams', [OperationsController::class, 'storeExam'])
                ->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:hod,vice_principal,principal,admin'])
                ->name('exams.store');
            Route::put('exams/{exam}', [OperationsController::class, 'updateExam'])
                ->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:hod,vice_principal,principal,admin'])
                ->name('exams.update');
            Route::delete('exams/{exam}', [OperationsController::class, 'destroyExam'])
                ->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal'])
                ->name('exams.destroy');

            Route::get('lesson-plans', [OperationsController::class, 'lessonPlans'])
                ->middleware(['module:module_lesson_plans_enabled,Lesson Plans', 'rbac:lesson_plans'])
                ->name('lesson-plans');
            Route::post('lesson-plans', [OperationsController::class, 'storeLessonPlan'])
                ->middleware(['module:module_lesson_plans_enabled,Lesson Plans', 'rbac:lesson_plans'])
                ->name('lesson-plans.store');
            Route::put('lesson-plans/{lessonPlan}', [OperationsController::class, 'updateLessonPlan'])
                ->middleware(['module:module_lesson_plans_enabled,Lesson Plans', 'rbac:lesson_plans'])
                ->name('lesson-plans.update');
            Route::delete('lesson-plans/{lessonPlan}', [OperationsController::class, 'destroyLessonPlan'])
                ->middleware(['module:module_lesson_plans_enabled,Lesson Plans', 'rbac:lesson_plans'])
                ->name('lesson-plans.destroy');
            Route::post('lesson-plans/{lessonPlan}/approve', [OperationsController::class, 'approveLessonPlan'])
                ->middleware(['module:module_lesson_plans_enabled,Lesson Plans', 'role:hod,vice_principal,principal,admin'])
                ->name('lesson-plans.approve');
            Route::post('lesson-plans/{lessonPlan}/reject', [OperationsController::class, 'rejectLessonPlan'])
                ->middleware(['module:module_lesson_plans_enabled,Lesson Plans', 'role:hod,vice_principal,principal,admin'])
                ->name('lesson-plans.reject');

            Route::get('meetings', [OperationsController::class, 'meetings'])
                ->middleware(['module:module_meetings_enabled,Meetings', 'rbac:meetings'])
                ->name('meetings');
            Route::post('meetings', [OperationsController::class, 'storeMeeting'])
                ->middleware(['module:module_meetings_enabled,Meetings', 'role:hod,vice_principal,principal,admin'])
                ->name('meetings.store');
            Route::put('meetings/{meeting}', [OperationsController::class, 'updateMeeting'])
                ->middleware(['module:module_meetings_enabled,Meetings', 'role:hod,vice_principal,principal,admin'])
                ->name('meetings.update');
            Route::delete('meetings/{meeting}', [OperationsController::class, 'destroyMeeting'])
                ->middleware(['module:module_meetings_enabled,Meetings', 'role:admin,principal'])
                ->name('meetings.destroy');

            Route::get('bookings', [OperationsController::class, 'bookings'])
                ->middleware(['module:module_resource_booking_enabled,Resource Booking', 'rbac:resource_booking'])
                ->name('bookings');
            Route::post('bookings', [OperationsController::class, 'storeBooking'])
                ->middleware(['module:module_resource_booking_enabled,Resource Booking', 'rbac:resource_booking'])
                ->name('bookings.store');
            Route::put('bookings/{booking}', [OperationsController::class, 'updateBooking'])
                ->middleware(['module:module_resource_booking_enabled,Resource Booking', 'rbac:resource_booking'])
                ->name('bookings.update');
            Route::delete('bookings/{booking}', [OperationsController::class, 'destroyBooking'])
                ->middleware(['module:module_resource_booking_enabled,Resource Booking', 'rbac:resource_booking'])
                ->name('bookings.destroy');
            Route::post('bookings/{booking}/status', [OperationsController::class, 'updateBookingStatus'])
                ->middleware(['module:module_resource_booking_enabled,Resource Booking', 'role:admin,office_admin'])
                ->name('bookings.status');

            Route::get('helpdesk', [OperationsController::class, 'helpdesk'])
                ->middleware(['module:module_helpdesk_enabled,Helpdesk', 'rbac:helpdesk'])
                ->name('helpdesk');
            Route::post('helpdesk', [OperationsController::class, 'storeHelpdesk'])
                ->middleware(['module:module_helpdesk_enabled,Helpdesk', 'rbac:helpdesk'])
                ->name('helpdesk.store');
            Route::put('helpdesk/{ticket}', [OperationsController::class, 'updateHelpdesk'])
                ->middleware(['module:module_helpdesk_enabled,Helpdesk', 'rbac:helpdesk'])
                ->name('helpdesk.update');
            Route::delete('helpdesk/{ticket}', [OperationsController::class, 'destroyHelpdesk'])
                ->middleware(['module:module_helpdesk_enabled,Helpdesk', 'rbac:helpdesk'])
                ->name('helpdesk.destroy');
            Route::post('helpdesk/{ticket}/status', [OperationsController::class, 'updateHelpdeskStatus'])
                ->middleware(['module:module_helpdesk_enabled,Helpdesk', 'role:admin,office_admin,principal,vice_principal'])
                ->name('helpdesk.status');

            Route::get('delegations', [OperationsController::class, 'delegations'])
                ->middleware(['module:module_delegations_enabled,Acting HOD Delegations', 'role:principal,vice_principal,admin'])
                ->name('delegations');
            Route::post('delegations', [OperationsController::class, 'storeDelegation'])
                ->middleware(['module:module_delegations_enabled,Acting HOD Delegations', 'role:principal,vice_principal,admin'])
                ->name('delegations.store');
            Route::delete('delegations/{delegation}', [OperationsController::class, 'destroyDelegation'])
                ->middleware(['module:module_delegations_enabled,Acting HOD Delegations', 'role:principal,vice_principal,admin'])
                ->name('delegations.destroy');
            Route::get('payroll', [OperationsController::class, 'payroll'])
                ->middleware(['module:module_payroll_enabled,Payroll', 'role:principal,admin'])
                ->name('payroll');

            Route::get('audit-logs', [GovernanceController::class, 'auditLogs'])
                ->middleware(['role:admin', 'throttle:30,1'])
                ->name('audit-logs');
            Route::get('login-attempts', [GovernanceController::class, 'loginAttempts'])
                ->middleware(['role:admin', 'throttle:30,1'])
                ->name('login-attempts');
            Route::get('system-health', [GovernanceController::class, 'systemHealth'])
                ->middleware(['role:admin', 'throttle:30,1'])
                ->name('system-health');
        });

        // Phase 7 — Remaining Academic & Quality Insights
        Route::prefix('insights')->name('insights.')->group(function () {
            Route::get('research-fdp', [AcademicInsightsController::class, 'researchFdp'])->name('research-fdp');
            Route::get('feedback', [AcademicInsightsController::class, 'feedback'])->name('feedback');
            Route::get('obe', [AcademicInsightsController::class, 'obe'])->name('obe');
            Route::get('syllabus-progress', [AcademicInsightsController::class, 'syllabusProgress'])->name('syllabus-progress');
            Route::get('appraisal', [AcademicInsightsController::class, 'appraisal'])->name('appraisal');
        });
    });
});
