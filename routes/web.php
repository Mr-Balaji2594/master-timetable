<?php

use App\Http\Controllers\Auth\ForgotPasswordController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\TotpController;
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
    Route::get('totp/setup', [TotpController::class, 'showSetup'])->name('totp.setup');
    Route::post('totp/setup', [TotpController::class, 'confirmSetup'])->middleware('throttle:10,1')->name('totp.setup.confirm');
    Route::get('totp/challenge', [TotpController::class, 'showChallenge'])->name('totp.challenge');
    Route::post('totp/challenge', [TotpController::class, 'verifyChallenge'])->middleware('throttle:10,1')->name('totp.challenge.verify');
    Route::post('totp/cancel', [TotpController::class, 'cancel'])->name('totp.cancel');
});

Route::middleware('auth')->group(function () {
    Route::post('logout', [LoginController::class, 'destroy'])->name('logout');

    Route::get('/', [DashboardController::class, 'index'])->name('dashboard')->middleware('rbac:dashboard');

    Route::resource('departments', DepartmentController::class)->except(['show', 'edit', 'create'])->middleware(['module:module_departments_enabled,Departments', 'rbac:departments']);
    Route::resource('employees', EmployeeController::class)->except(['show', 'edit', 'create'])->middleware(['module:module_employees_enabled,Staff Management', 'rbac:employees']);
    Route::post('employees/{employee}/reset-password', [EmployeeController::class, 'resetPassword'])->name('employees.reset-password')->middleware(['module:module_employees_enabled,Staff Management', 'rbac:employees']);
    Route::post('employees/{employee}/toggle-status', [EmployeeController::class, 'toggleStatus'])->name('employees.toggle-status')->middleware(['module:module_employees_enabled,Staff Management', 'rbac:employees']);

    Route::get('profile', [ProfileController::class, 'show'])->name('profile.show')->middleware('role:any');
    Route::put('profile', [ProfileController::class, 'update'])->name('profile.update')->middleware('role:any');
    Route::post('profile/totp/prepare', [TotpController::class, 'prepareProfileSetup'])->name('profile.totp.prepare')->middleware(['role:any', 'throttle:10,1']);
    Route::post('profile/totp/enable', [TotpController::class, 'enableFromProfile'])->name('profile.totp.enable')->middleware(['role:any', 'throttle:10,1']);
    Route::post('profile/totp/disable', [TotpController::class, 'disableFromProfile'])->name('profile.totp.disable')->middleware(['role:any', 'throttle:5,1']);
    Route::get('profile-photo/{filename}', [ProfileController::class, 'photo'])->where('filename', '[A-Za-z0-9._-]+')->name('profile.photo');
    Route::get('storage/profiles/{filename}', [ProfileController::class, 'photo'])->where('filename', '[A-Za-z0-9._-]+');
    Route::get('profile/{employee:emp_id}', [ProfileController::class, 'show'])->name('profile.view')->middleware('role:management');
    Route::put('profile/{employee:emp_id}', [ProfileController::class, 'update'])->name('profile.update.other')->middleware('role:management');
    Route::post('classes/promote', [ClassController::class, 'promote'])->name('classes.promote')->middleware(['module:module_classes_enabled,Classes & Batches', 'rbac:classes']);
    Route::resource('classes', ClassController::class)->except(['show', 'edit', 'create'])->middleware(['module:module_classes_enabled,Classes & Batches', 'rbac:classes']);
    Route::resource('subjects', SubjectController::class)->except(['show', 'edit', 'create'])->middleware(['module:module_subjects_enabled,Subjects Catalog', 'rbac:subjects']);

    Route::resource('staff-subjects', StaffSubjectController::class)->except(['show', 'edit', 'create', 'update'])->middleware(['module:module_staff_subjects_enabled,Staff Subjects', 'rbac:staff_subjects']);

    Route::middleware('module:module_timetable_enabled,Timetable Management')->group(function () {
        Route::get('timetable', [TimetableController::class, 'index'])->name('timetable.index')->middleware('rbac:timetable');
        Route::get('timetable/export-ics', [TimetableController::class, 'exportIcs'])->name('timetable.export-ics')->middleware('rbac:timetable');
        Route::get('timetable/suggest', [TimetableController::class, 'suggestSlots'])->name('timetable.suggest')->middleware('role:hod,principal,vice_principal,admin');
        Route::post('timetable/swap', [TimetableController::class, 'swapSlots'])->name('timetable.swap')->middleware('role:hod,principal,vice_principal,admin');
        Route::post('timetable', [TimetableController::class, 'store'])->name('timetable.store')->middleware('rbac:timetable');
        Route::put('timetable/{slot}', [TimetableController::class, 'update'])->name('timetable.update')->middleware('rbac:timetable');
        Route::delete('timetable/{slot}', [TimetableController::class, 'destroy'])->name('timetable.destroy')->middleware('rbac:timetable');
        Route::post('timetable/{slot}/approve-hod', [TimetableController::class, 'approveHod'])->name('timetable.approve-hod')->middleware('role:hod,principal,admin');
        Route::post('timetable/{slot}/approve-principal', [TimetableController::class, 'approvePrincipal'])->name('timetable.approve-principal')->middleware('role:principal,admin');
        Route::post('timetable/{slot}/reject', [TimetableController::class, 'reject'])->name('timetable.reject')->middleware('role:hod,principal,admin');
        Route::post('timetable/bulk-approve-hod', [TimetableController::class, 'bulkApproveHod'])->name('timetable.bulk-approve-hod')->middleware('role:hod,principal,admin');
        Route::post('timetable/bulk-approve-principal', [TimetableController::class, 'bulkApprovePrincipal'])->name('timetable.bulk-approve-principal')->middleware('role:principal,admin');
        Route::post('timetable/bulk-reject', [TimetableController::class, 'bulkReject'])->name('timetable.bulk-reject')->middleware('role:hod,principal,admin');
    });

    Route::middleware('module:module_academic_calendar_enabled,Academic Calendar')->group(function () {
        Route::get('academic-calendar', [AcademicCalendarController::class, 'index'])->name('academic-calendar.index')->middleware('rbac:academic_calendar');
        Route::post('academic-calendar', [AcademicCalendarController::class, 'upsert'])->name('academic-calendar.upsert')->middleware('role:admin');
        Route::post('academic-calendar/bulk', [AcademicCalendarController::class, 'bulkUpdate'])->name('academic-calendar.bulk')->middleware('role:admin');
        Route::delete('academic-calendar/{date}', [AcademicCalendarController::class, 'destroy'])->where('date', '\d{4}-\d{2}-\d{2}')->name('academic-calendar.destroy')->middleware('role:admin');
    });

    Route::get('attendance', [App\Http\Controllers\AttendanceController::class, 'index'])->name('attendance.index')->middleware(['module:module_attendance_enabled,Biometric Attendance', 'rbac:attendance']);
    Route::post('attendance/quick-punch', [App\Http\Controllers\AttendanceController::class, 'quickPunch'])->name('attendance.quick-punch')->middleware(['module:module_attendance_enabled,Biometric Attendance', 'role:admin,office_admin']);
    Route::get('attendance/export', [App\Http\Controllers\AttendanceController::class, 'exportCsv'])->name('attendance.export')->middleware(['module:module_attendance_enabled,Biometric Attendance', 'rbac:attendance']);

    Route::get('notices', [App\Http\Controllers\NoticeController::class, 'index'])->name('notices.index')->middleware(['module:module_notices_enabled,Circulars & Notices', 'rbac:notices']);
    Route::post('notices', [App\Http\Controllers\NoticeController::class, 'store'])->name('notices.store')->middleware(['module:module_notices_enabled,Circulars & Notices', 'role:admin,principal,vice_principal,office_admin,hod']);
    Route::put('notices/{notice}', [App\Http\Controllers\NoticeController::class, 'update'])->name('notices.update')->middleware(['module:module_notices_enabled,Circulars & Notices', 'role:admin,principal,vice_principal,office_admin,hod']);
    Route::post('notices/{notice}/read', [App\Http\Controllers\NoticeController::class, 'markRead'])->name('notices.read')->middleware(['module:module_notices_enabled,Circulars & Notices', 'rbac:notices']);
    Route::post('notices/{notice}/toggle-pin', [App\Http\Controllers\NoticeController::class, 'togglePin'])->name('notices.toggle-pin')->middleware(['module:module_notices_enabled,Circulars & Notices', 'role:admin,principal,vice_principal']);
    Route::get('notices/{notice}/readers', [App\Http\Controllers\NoticeController::class, 'readers'])->name('notices.readers')->middleware(['module:module_notices_enabled,Circulars & Notices', 'role:admin,principal,vice_principal,office_admin,hod']);
    Route::get('notices/{notice}/attachment', [App\Http\Controllers\NoticeController::class, 'attachment'])->name('notices.attachment')->middleware(['module:module_notices_enabled,Circulars & Notices', 'rbac:notices']);
    Route::delete('notices/{notice}', [App\Http\Controllers\NoticeController::class, 'destroy'])->name('notices.destroy')->middleware(['module:module_notices_enabled,Circulars & Notices', 'role:admin,principal,vice_principal,office_admin,hod']);

    Route::get('exams', [App\Http\Controllers\ExamController::class, 'index'])->name('exams.index')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'rbac:exams']);
    Route::post('exams', [App\Http\Controllers\ExamController::class, 'store'])->name('exams.store')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal,vice_principal,office_admin,hod']);
    Route::post('exams/bulk', [App\Http\Controllers\ExamController::class, 'storeBulk'])->name('exams.bulk')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal,vice_principal,office_admin,hod']);
    Route::put('exams/{examSchedule}', [App\Http\Controllers\ExamController::class, 'update'])->name('exams.update')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal,vice_principal,office_admin,hod']);
    Route::delete('exams/{examSchedule}', [App\Http\Controllers\ExamController::class, 'destroy'])->name('exams.destroy')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal,vice_principal,office_admin,hod']);
    Route::post('exams/{examSchedule}/assign', [App\Http\Controllers\ExamController::class, 'assignInvigilator'])->name('exams.assign')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal,vice_principal,office_admin']);
    Route::post('exams/{examSchedule}/auto-assign', [App\Http\Controllers\ExamController::class, 'autoAssign'])->name('exams.auto-assign')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal,vice_principal,office_admin']);
    Route::post('exams/auto-assign-all', [App\Http\Controllers\ExamController::class, 'autoAssignAll'])->name('exams.auto-assign-all')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal,vice_principal,office_admin']);
    Route::get('exams/sample-csv', [App\Http\Controllers\ExamController::class, 'sampleCsv'])->name('exams.sample-csv')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal,vice_principal,office_admin']);
    Route::post('exams/import', [App\Http\Controllers\ExamController::class, 'importCsv'])->name('exams.import')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal,vice_principal,office_admin']);
    Route::delete('exams/invigilations/{invigilation}', [App\Http\Controllers\ExamController::class, 'removeInvigilator'])->name('exams.invigilations.remove')->middleware(['module:module_exams_enabled,Exams & Invigilation', 'role:admin,principal,vice_principal,office_admin']);

    Route::get('delegations', [App\Http\Controllers\DelegationController::class, 'index'])->name('delegations.index')->middleware(['module:module_delegations_enabled,Acting HOD Delegations', 'rbac:delegations']);
    Route::post('delegations', [App\Http\Controllers\DelegationController::class, 'store'])->name('delegations.store')->middleware(['module:module_delegations_enabled,Acting HOD Delegations', 'role:admin,principal,vice_principal']);
    Route::put('delegations/{delegation}', [App\Http\Controllers\DelegationController::class, 'update'])->name('delegations.update')->middleware(['module:module_delegations_enabled,Acting HOD Delegations', 'role:admin,principal,vice_principal']);
    Route::post('delegations/{delegation}/toggle', [App\Http\Controllers\DelegationController::class, 'toggle'])->name('delegations.toggle')->middleware(['module:module_delegations_enabled,Acting HOD Delegations', 'role:admin,principal,vice_principal']);
    Route::delete('delegations/{delegation}', [App\Http\Controllers\DelegationController::class, 'destroy'])->name('delegations.destroy')->middleware(['module:module_delegations_enabled,Acting HOD Delegations', 'role:admin,principal,vice_principal']);

    Route::get('appraisal', [App\Http\Controllers\AppraisalController::class, 'index'])->name('appraisal.index')->middleware(['module:module_appraisal_enabled,Faculty Appraisal', 'rbac:appraisal']);
    Route::get('appraisal/export', [App\Http\Controllers\AppraisalController::class, 'exportCsv'])->name('appraisal.export')->middleware(['module:module_appraisal_enabled,Faculty Appraisal', 'rbac:appraisal']);

    Route::prefix('research-fdp')->middleware(['module:module_research_fdp_enabled,FDP & Research Repository', 'rbac:research_fdp'])->group(function () {
        Route::get('/', [App\Http\Controllers\ResearchFdpController::class, 'index'])->name('research-fdp.index');
        Route::get('export', [App\Http\Controllers\ResearchFdpController::class, 'exportCsv'])->name('research-fdp.export');
        Route::post('fdps', [App\Http\Controllers\ResearchFdpController::class, 'storeFdp'])->name('research-fdp.fdps.store');
        Route::put('fdps/{fdp}', [App\Http\Controllers\ResearchFdpController::class, 'updateFdp'])->name('research-fdp.fdps.update');
        Route::delete('fdps/{fdp}', [App\Http\Controllers\ResearchFdpController::class, 'destroyFdp'])->name('research-fdp.fdps.destroy');
        Route::post('fdps/{fdp}/review', [App\Http\Controllers\ResearchFdpController::class, 'reviewFdp'])->name('research-fdp.fdps.review')->middleware('role:hod,principal,vice_principal,admin');
        Route::get('fdps/{fdp}/certificate', [App\Http\Controllers\ResearchFdpController::class, 'fdpCertificate'])->name('research-fdp.fdps.certificate');
        Route::post('research', [App\Http\Controllers\ResearchFdpController::class, 'storeResearch'])->name('research-fdp.research.store');
        Route::put('research/{record}', [App\Http\Controllers\ResearchFdpController::class, 'updateResearch'])->name('research-fdp.research.update');
        Route::delete('research/{record}', [App\Http\Controllers\ResearchFdpController::class, 'destroyResearch'])->name('research-fdp.research.destroy');
        Route::post('research/{record}/review', [App\Http\Controllers\ResearchFdpController::class, 'reviewResearch'])->name('research-fdp.research.review')->middleware('role:hod,principal,vice_principal,admin');
        Route::get('research/{record}/document', [App\Http\Controllers\ResearchFdpController::class, 'researchDocument'])->name('research-fdp.research.document');
    });

    Route::prefix('obe-mapping')->middleware(['module:module_obe_enabled,OBE & CO-PO Mapping', 'rbac:obe_mapping'])->group(function () {
        Route::get('/', [App\Http\Controllers\ObeController::class, 'index'])->name('obe.index');
        Route::get('export', [App\Http\Controllers\ObeController::class, 'exportCsv'])->name('obe.export');
        Route::post('pos', [App\Http\Controllers\ObeController::class, 'storePo'])->name('obe.pos.store')->middleware('role:admin,principal,vice_principal,hod');
        Route::post('pos/seed-defaults', [App\Http\Controllers\ObeController::class, 'seedDefaultPos'])->name('obe.pos.seed')->middleware('role:admin,principal,vice_principal');
        Route::put('pos/{po}', [App\Http\Controllers\ObeController::class, 'updatePo'])->name('obe.pos.update')->middleware('role:admin,principal,vice_principal,hod');
        Route::delete('pos/{po}', [App\Http\Controllers\ObeController::class, 'destroyPo'])->name('obe.pos.destroy')->middleware('role:admin,principal,vice_principal,hod');
        Route::post('cos', [App\Http\Controllers\ObeController::class, 'storeCo'])->name('obe.cos.store');
        Route::put('cos/{co}', [App\Http\Controllers\ObeController::class, 'updateCo'])->name('obe.cos.update');
        Route::delete('cos/{co}', [App\Http\Controllers\ObeController::class, 'destroyCo'])->name('obe.cos.destroy');
        Route::post('matrix', [App\Http\Controllers\ObeController::class, 'saveMatrix'])->name('obe.matrix.save');
    });

    Route::prefix('iqac-reports')->middleware(['module:module_iqac_reports_enabled,IQAC / NAAC & AISHE Reports', 'rbac:iqac_reports'])->group(function () {
        Route::get('/', [App\Http\Controllers\IqacReportController::class, 'index'])->name('iqac-reports.index');
        Route::get('export', [App\Http\Controllers\IqacReportController::class, 'exportCsv'])->name('iqac-reports.export');
    });

    Route::prefix('meetings')->middleware(['module:module_meetings_enabled,Meetings & Minutes (MoM)', 'rbac:meetings'])->group(function () {
        Route::get('/', [App\Http\Controllers\MeetingsController::class, 'index'])->name('meetings.index');
        Route::get('export', [App\Http\Controllers\MeetingsController::class, 'exportCsv'])->name('meetings.export');
        Route::post('/', [App\Http\Controllers\MeetingsController::class, 'store'])->name('meetings.store');
        Route::put('{meeting}', [App\Http\Controllers\MeetingsController::class, 'update'])->name('meetings.update');
        Route::delete('{meeting}', [App\Http\Controllers\MeetingsController::class, 'destroy'])->name('meetings.destroy');
        Route::get('{meeting}/attachment', [App\Http\Controllers\MeetingsController::class, 'attachment'])->name('meetings.attachment');
        Route::post('{meeting}/actions', [App\Http\Controllers\MeetingsController::class, 'storeActionItem'])->name('meetings.actions.store');
        Route::put('actions/{actionItem}', [App\Http\Controllers\MeetingsController::class, 'updateActionItemStatus'])->name('meetings.actions.update');
        Route::delete('actions/{actionItem}', [App\Http\Controllers\MeetingsController::class, 'destroyActionItem'])->name('meetings.actions.destroy');
    });

    Route::prefix('student-feedback')->middleware(['module:module_feedback_enabled,Student Feedback & ATR', 'rbac:student_feedback'])->group(function () {
        Route::get('/', [App\Http\Controllers\StudentFeedbackController::class, 'index'])->name('feedback.index');
        Route::get('export', [App\Http\Controllers\StudentFeedbackController::class, 'exportCsv'])->name('feedback.export');
        Route::post('/', [App\Http\Controllers\StudentFeedbackController::class, 'store'])->name('feedback.store')->middleware('role:admin,principal,vice_principal,hod');
        Route::put('{campaign}', [App\Http\Controllers\StudentFeedbackController::class, 'update'])->name('feedback.update')->middleware('role:admin,principal,vice_principal,hod');
        Route::post('{campaign}/toggle', [App\Http\Controllers\StudentFeedbackController::class, 'toggle'])->name('feedback.toggle')->middleware('role:admin,principal,vice_principal,hod');
        Route::post('{campaign}/atr', [App\Http\Controllers\StudentFeedbackController::class, 'saveAtr'])->name('feedback.atr')->middleware('role:admin,principal,vice_principal,hod');
        Route::get('{campaign}/comments', [App\Http\Controllers\StudentFeedbackController::class, 'comments'])->name('feedback.comments');
        Route::delete('{campaign}', [App\Http\Controllers\StudentFeedbackController::class, 'destroy'])->name('feedback.destroy')->middleware('role:admin,principal,vice_principal,hod');
    });

    Route::get('directory', [App\Http\Controllers\DirectoryController::class, 'index'])->name('directory.index')->middleware(['module:module_directory_enabled,Staff Directory', 'rbac:directory']);
    Route::get('approvals', [App\Http\Controllers\ApprovalInboxController::class, 'index'])->name('approvals.index')->middleware('role:hod,principal,vice_principal,admin');
    Route::post('impersonate/leave', [App\Http\Controllers\ImpersonationController::class, 'leave'])->name('impersonate.leave')->middleware('role:any');
    Route::post('impersonate/{employee}', [App\Http\Controllers\ImpersonationController::class, 'start'])->name('impersonate.start')->middleware('role:admin');
    Route::get('quick-search', [App\Http\Controllers\QuickSearchController::class, 'search'])->name('quick-search')->middleware(['role:any', 'throttle:60,1']);

    Route::get('helpdesk', [App\Http\Controllers\HelpdeskController::class, 'index'])->name('helpdesk.index')->middleware(['module:module_helpdesk_enabled,Helpdesk', 'rbac:helpdesk']);
    Route::post('helpdesk', [App\Http\Controllers\HelpdeskController::class, 'store'])->name('helpdesk.store')->middleware(['module:module_helpdesk_enabled,Helpdesk', 'rbac:helpdesk']);
    Route::put('helpdesk/{ticket}', [App\Http\Controllers\HelpdeskController::class, 'updateStatus'])->name('helpdesk.update')->middleware(['module:module_helpdesk_enabled,Helpdesk', 'role:admin,office_admin']);
    Route::delete('helpdesk/{ticket}', [App\Http\Controllers\HelpdeskController::class, 'destroy'])->name('helpdesk.destroy')->middleware(['module:module_helpdesk_enabled,Helpdesk', 'rbac:helpdesk']);

    Route::middleware('module:module_leave_enabled,Leave Requests')->group(function () {
        Route::resource('leave', LeaveController::class)->except(['show', 'edit', 'create'])->middleware('rbac:leave');
        Route::get('leave/{leave}/attachment', [LeaveController::class, 'attachment'])->name('leave.attachment')->middleware('rbac:leave');
        Route::post('leave/{leave}/approve-hod', [LeaveController::class, 'approveHod'])->name('leave.approve-hod')->middleware('role:hod,principal,admin');
        Route::post('leave/{leave}/approve-principal', [LeaveController::class, 'approvePrincipal'])->name('leave.approve-principal')->middleware('role:principal,admin');
        Route::post('leave/{leave}/reject', [LeaveController::class, 'reject'])->name('leave.reject')->middleware('role:hod,principal,admin');
        Route::post('leave/bulk-approve-hod', [LeaveController::class, 'bulkApproveHod'])->name('leave.bulk-approve-hod')->middleware('role:hod,principal,admin');
        Route::post('leave/bulk-approve-principal', [LeaveController::class, 'bulkApprovePrincipal'])->name('leave.bulk-approve-principal')->middleware('role:principal,admin');
        Route::post('leave/bulk-reject', [LeaveController::class, 'bulkReject'])->name('leave.bulk-reject')->middleware('role:hod,principal,admin');
    });

    Route::middleware('module:module_substitution_enabled,Substitution & Compensations')->group(function () {
        Route::get('substitution/free-staff', [SubstitutionController::class, 'freeStaff'])->name('substitution.free-staff')->middleware('rbac:substitution');
        Route::resource('substitution', SubstitutionController::class)
            ->except(['show', 'edit', 'create', 'update', 'destroy'])
            ->middleware('rbac:substitution');
        Route::put('substitution/{substitution}', [SubstitutionController::class, 'update'])->name('substitution.update')->middleware('role:management');
        Route::delete('substitution/{substitution}', [SubstitutionController::class, 'destroy'])->name('substitution.destroy')->middleware('role:management');
        Route::post('substitution/{substitution}/complete', [SubstitutionController::class, 'complete'])->name('substitution.complete')->middleware('rbac:substitution');
        Route::post('substitution/{substitution}/cancel', [SubstitutionController::class, 'cancel'])->name('substitution.cancel')->middleware('rbac:substitution');
        Route::get('substitution/{substitution}/handover', [App\Http\Controllers\CommandCenterController::class, 'handover'])->name('substitution.handover')->middleware(['module:module_command_center_enabled,Command Center', 'rbac:substitution']);
    });

    Route::prefix('command-center')->middleware(['module:module_command_center_enabled,Command Center', 'rbac:command_center'])->group(function () {
        Route::get('/', [App\Http\Controllers\CommandCenterController::class, 'index'])->name('command-center.index');
        Route::post('assign', [App\Http\Controllers\CommandCenterController::class, 'assign'])->name('command-center.assign');
        Route::post('auto-cover', [App\Http\Controllers\CommandCenterController::class, 'autoCover'])->name('command-center.auto-cover');
    });

    Route::middleware('module:module_intelligence_enabled,Intelligence Hub')->group(function () {
        Route::get('iqac-readiness', [App\Http\Controllers\IntelligenceController::class, 'readiness'])->name('intelligence.readiness')->middleware('rbac:iqac_readiness');
        Route::get('fairness-radar', [App\Http\Controllers\IntelligenceController::class, 'fairnessRadar'])->name('intelligence.fairness')->middleware('rbac:fairness_radar');
    });
    Route::get('syllabus-drift', [App\Http\Controllers\IntelligenceController::class, 'syllabusDrift'])->name('intelligence.syllabus-drift')->middleware(['module:module_intelligence_enabled,Intelligence Hub', 'rbac:syllabus_drift']);

    Route::prefix('timetable-simulator')->middleware(['module:module_simulator_enabled,Timetable Simulator', 'rbac:timetable_simulator'])->group(function () {
        Route::get('/', [App\Http\Controllers\TimetableSimulatorController::class, 'index'])->name('simulator.index');
        Route::post('drafts', [App\Http\Controllers\TimetableSimulatorController::class, 'storeDraft'])->name('simulator.drafts.store');
        Route::put('slots/{slot}', [App\Http\Controllers\TimetableSimulatorController::class, 'reassignSlot'])->name('simulator.slots.update');
        Route::post('drafts/{draft}/auto-generate', [App\Http\Controllers\TimetableSimulatorController::class, 'autoGenerate'])->name('simulator.drafts.auto-generate');
        Route::post('drafts/{draft}/publish', [App\Http\Controllers\TimetableSimulatorController::class, 'publish'])->name('simulator.drafts.publish');
        Route::delete('drafts/{draft}', [App\Http\Controllers\TimetableSimulatorController::class, 'destroy'])->name('simulator.drafts.destroy');
    });

    Route::prefix('ask-campus')->middleware(['module:module_ask_campus_enabled,Ask Your Campus', 'rbac:ask_campus'])->group(function () {
        Route::get('/', [App\Http\Controllers\AskCampusController::class, 'index'])->name('ask-campus.index');
        Route::get('query', [App\Http\Controllers\AskCampusController::class, 'query'])->name('ask-campus.query')->middleware('throttle:60,1');
    });

    Route::get('room-heatmap', [App\Http\Controllers\RoomHeatmapController::class, 'index'])->name('room-heatmap.index')->middleware(['module:module_room_heatmap_enabled,Room Heatmap', 'rbac:room_heatmap']);

    Route::prefix('documents')->middleware(['module:module_documents_enabled,Digital Certificates', 'rbac:documents_studio'])->group(function () {
        Route::get('/', [App\Http\Controllers\DocumentStudioController::class, 'index'])->name('documents.index');
        Route::post('/', [App\Http\Controllers\DocumentStudioController::class, 'store'])->name('documents.store')->middleware('role:admin,principal,office_admin');
        Route::get('{document}', [App\Http\Controllers\DocumentStudioController::class, 'show'])->name('documents.show');
        Route::delete('{document}', [App\Http\Controllers\DocumentStudioController::class, 'destroy'])->name('documents.destroy')->middleware('role:admin,principal');
    });

    Route::prefix('ai-copilot')->middleware(['module:module_ai_copilot_enabled,Pedagogical AI Copilot', 'rbac:ai_copilot'])->group(function () {
        Route::get('/', [App\Http\Controllers\AiCopilotController::class, 'index'])->name('ai-copilot.index');
        Route::post('generate', [App\Http\Controllers\AiCopilotController::class, 'generate'])->name('ai-copilot.generate')->middleware('throttle:20,1');
    });

    Route::middleware(['module:module_substitution_enabled,Substitution & Compensations', 'rbac:compensations'])->group(function () {
        Route::get('compensations', [CompensationController::class, 'index'])->name('compensations.index');
        Route::post('compensations', [CompensationController::class, 'store'])->name('compensations.store');
        Route::post('compensations/{compensation}/complete', [CompensationController::class, 'complete'])->name('compensations.complete');
        Route::post('compensations/{compensation}/approve', [CompensationController::class, 'approve'])->name('compensations.approve')->middleware('role:management');
        Route::post('compensations/{compensation}/cancel', [CompensationController::class, 'cancel'])->name('compensations.cancel');
        Route::put('compensations/{compensation}', [CompensationController::class, 'update'])->name('compensations.update')->middleware('role:admin');
        Route::delete('compensations/{compensation}', [CompensationController::class, 'destroy'])->name('compensations.destroy')->middleware('role:admin');
    });

    Route::middleware('module:module_workload_enabled,Faculty Workload')->group(function () {
        Route::get('workload', [WorkloadController::class, 'index'])->name('workload.index')->middleware('rbac:workload');
        Route::post('workload', [WorkloadController::class, 'store'])->name('workload.store')->middleware('rbac:workload');
        Route::put('workload/{workload}', [WorkloadController::class, 'update'])->name('workload.update')->middleware('rbac:workload');
        Route::delete('workload/{workload}', [WorkloadController::class, 'destroy'])->name('workload.destroy')->middleware('rbac:workload');
    });

    Route::middleware('module:module_lesson_plans_enabled,Lesson Plans')->group(function () {
        Route::resource('lesson-plans', LessonPlanController::class)->except(['show', 'edit', 'create'])->middleware('rbac:lesson_plans');
        Route::get('lesson-plans/{lessonPlan}/attachment', [LessonPlanController::class, 'attachment'])->name('lesson-plans.attachment')->middleware('rbac:lesson_plans');
        Route::post('lesson-plans/{lessonPlan}/approve-hod', [LessonPlanController::class, 'approveHod'])->name('lesson-plans.approve-hod')->middleware('role:hod,principal,admin');
        Route::post('lesson-plans/{lessonPlan}/approve-principal', [LessonPlanController::class, 'approvePrincipal'])->name('lesson-plans.approve-principal')->middleware('role:principal,admin');
        Route::post('lesson-plans/{lessonPlan}/reject', [LessonPlanController::class, 'reject'])->name('lesson-plans.reject')->middleware('role:hod,principal,admin');
        Route::post('lesson-plans/bulk-approve-hod', [LessonPlanController::class, 'bulkApproveHod'])->name('lesson-plans.bulk-approve-hod')->middleware('role:hod,principal,admin');
        Route::post('lesson-plans/bulk-approve-principal', [LessonPlanController::class, 'bulkApprovePrincipal'])->name('lesson-plans.bulk-approve-principal')->middleware('role:principal,admin');
        Route::post('lesson-plans/bulk-reject', [LessonPlanController::class, 'bulkReject'])->name('lesson-plans.bulk-reject')->middleware('role:hod,principal,admin');
    });

    Route::middleware('module:module_lesson_reports_enabled,Lesson Reports')->group(function () {
        Route::get('lesson-reports', [LessonReportController::class, 'index'])->name('lesson-reports.index')->middleware('rbac:lesson_reports');
        Route::get('lesson-reports/export', [LessonReportController::class, 'export'])->name('lesson-reports.export')->middleware('rbac:lesson_reports');
        Route::put('lesson-reports/{lessonPlan}', [LessonReportController::class, 'update'])->name('lesson-reports.update')->middleware('role:admin');
        Route::delete('lesson-reports/{lessonPlan}', [LessonReportController::class, 'destroy'])->name('lesson-reports.destroy')->middleware('role:admin');
    });

    Route::get('syllabus-progress', [App\Http\Controllers\SyllabusProgressController::class, 'index'])->name('syllabus-progress.index')->middleware(['module:module_syllabus_progress_enabled,Syllabus Progress', 'rbac:syllabus_progress']);
    Route::get('monthly-report', [App\Http\Controllers\MonthlyReportController::class, 'index'])->name('monthly-report.index')->middleware(['module:module_monthly_report_enabled,Monthly HR Report', 'rbac:monthly_report']);
    Route::get('monthly-report/export', [App\Http\Controllers\MonthlyReportController::class, 'export'])->name('monthly-report.export')->middleware(['module:module_monthly_report_enabled,Monthly HR Report', 'rbac:monthly_report']);
    Route::middleware(['module:module_semester_rollover_enabled,Semester Rollover', 'rbac:semester_rollover'])->group(function () {
        Route::get('semester-rollover', [App\Http\Controllers\SemesterRolloverController::class, 'index'])->name('semester-rollover.index');
        Route::post('semester-rollover/preview', [App\Http\Controllers\SemesterRolloverController::class, 'preview'])->name('semester-rollover.preview');
        Route::post('semester-rollover/execute', [App\Http\Controllers\SemesterRolloverController::class, 'execute'])->name('semester-rollover.execute');
    });

    Route::get('leave-calendar', [App\Http\Controllers\LeaveCalendarController::class, 'index'])->name('leave-calendar.index')->middleware(['module:module_leave_calendar_enabled,Leave Calendar', 'rbac:leave_calendar']);
    Route::middleware(['module:module_system_health_enabled,System Health & Backups', 'rbac:system_health'])->group(function () {
        Route::get('system-health', [App\Http\Controllers\SystemHealthController::class, 'index'])->name('system-health.index');
        Route::post('system-health/backup', [App\Http\Controllers\SystemHealthController::class, 'createBackup'])->name('system-health.backup')->middleware('throttle:5,1');
        Route::get('system-health/backups/{filename}', [App\Http\Controllers\SystemHealthController::class, 'downloadBackup'])->where('filename', 'backup_[A-Za-z0-9_]+\.sql')->name('system-health.backup.download');
        Route::delete('system-health/backups/{filename}', [App\Http\Controllers\SystemHealthController::class, 'deleteBackup'])->where('filename', 'backup_[A-Za-z0-9_]+\.sql')->name('system-health.backup.delete');
        Route::post('system-health/clear-cache', [App\Http\Controllers\SystemHealthController::class, 'clearCache'])->name('system-health.clear-cache')->middleware('throttle:5,1');
    });

    // Payroll Management
    Route::get('payroll', [App\Http\Controllers\PayrollController::class, 'index'])->name('payroll.index')->middleware('role:any');
    Route::get('payroll/structures', [App\Http\Controllers\PayrollController::class, 'structures'])->name('payroll.structures')->middleware(['rbac:payroll', 'role:admin,office_admin']);
    Route::put('payroll/structures/{employee}', [App\Http\Controllers\PayrollController::class, 'saveStructure'])->name('payroll.structures.save')->middleware(['rbac:payroll', 'role:admin,office_admin']);
    Route::get('payroll/structures/{employee}/revisions', [App\Http\Controllers\PayrollController::class, 'revisions'])->name('payroll.structures.revisions')->middleware(['rbac:payroll', 'role:admin,office_admin']);
    Route::post('payroll/generate', [App\Http\Controllers\PayrollController::class, 'generate'])->name('payroll.generate')->middleware(['rbac:payroll', 'role:admin,office_admin']);
    Route::get('payroll/runs/{payrollRun}', [App\Http\Controllers\PayrollController::class, 'showRun'])->name('payroll.runs.show')->middleware('rbac:payroll');
    Route::put('payroll/items/{payrollItem}', [App\Http\Controllers\PayrollController::class, 'updateItem'])->name('payroll.items.update')->middleware(['rbac:payroll', 'role:admin,office_admin']);
    Route::post('payroll/runs/{payrollRun}/finalize', [App\Http\Controllers\PayrollController::class, 'finalize'])->name('payroll.runs.finalize')->middleware(['rbac:payroll', 'role:admin,principal']);
    Route::post('payroll/runs/{payrollRun}/mark-paid', [App\Http\Controllers\PayrollController::class, 'markPaid'])->name('payroll.runs.paid')->middleware(['rbac:payroll', 'role:admin,principal']);
    Route::get('payroll/runs/{payrollRun}/export', [App\Http\Controllers\PayrollController::class, 'exportCsv'])->name('payroll.runs.export')->middleware('rbac:payroll');
    Route::get('payroll/runs/{payrollRun}/export-neft', [App\Http\Controllers\PayrollController::class, 'exportNeft'])->name('payroll.runs.export-neft')->middleware('rbac:payroll');
    Route::delete('payroll/runs/{payrollRun}', [App\Http\Controllers\PayrollController::class, 'destroyRun'])->name('payroll.runs.destroy')->middleware(['rbac:payroll', 'role:admin']);
    Route::get('my-payslips', [App\Http\Controllers\PayrollController::class, 'myPayslips'])->name('payroll.my-payslips')->middleware('rbac:my_payslips');
    Route::get('payroll/payslip/{payrollItem}', [App\Http\Controllers\PayrollController::class, 'payslip'])->name('payroll.payslip')->middleware('role:any');

    Route::middleware('module:module_common_papers_enabled,Common Papers')->group(function () {
        Route::get('common-papers', [CommonPaperController::class, 'index'])->name('common-papers.index')->middleware('rbac:common_papers');
        Route::post('common-papers/allocate', [CommonPaperController::class, 'allocate'])->name('common-papers.allocate')->middleware('rbac:common_papers');
        Route::put('common-papers/allocate/{commonPaperAllocation}', [CommonPaperController::class, 'update'])->name('common-papers.update')->middleware('rbac:common_papers');
        Route::delete('common-papers/allocate/{commonPaperAllocation}', [CommonPaperController::class, 'destroy'])->name('common-papers.destroy')->middleware('rbac:common_papers');
    });

    Route::middleware('module:module_bulk_upload_enabled,Bulk CSV Upload')->group(function () {
        Route::get('bulk-upload', [BulkUploadController::class, 'index'])->name('bulk-upload.index')->middleware('rbac:bulk_upload');
        Route::post('bulk-upload/import', [BulkUploadController::class, 'import'])->name('bulk-upload.import')->middleware('rbac:bulk_upload');
    });

    Route::middleware('module:module_leave_balance_enabled,Leave Balance Manager')->group(function () {
        Route::get('leave-balance', [LeaveBalanceController::class, 'index'])->name('leave-balance.index')->middleware('rbac:leave_balance');
        Route::put('leave-balance/{employee}', [LeaveBalanceController::class, 'update'])->name('leave-balance.update')->middleware('role:admin');
        Route::post('leave-balance/reset', [LeaveBalanceController::class, 'reset'])->name('leave-balance.reset')->middleware('role:admin');
    });

    Route::middleware('module:module_earned_leave_enabled,Earned Leave Manager')->group(function () {
        Route::get('earned-leave', [EarnedLeaveController::class, 'index'])->name('earned-leave.index')->middleware('rbac:earned_leave');
        Route::post('earned-leave/import', [EarnedLeaveController::class, 'import'])->name('earned-leave.import')->middleware('rbac:earned_leave');
        Route::post('earned-leave/recalculate', [EarnedLeaveController::class, 'recalculate'])->name('earned-leave.recalculate')->middleware('rbac:earned_leave');
    });

    Route::get('audit-log', [AuditLogController::class, 'index'])->name('audit-log.index')->middleware(['module:module_audit_log_enabled,Audit Log', 'rbac:audit_log']);

    Route::middleware('module:module_login_attempts_enabled,Login Attempts Monitor')->group(function () {
        Route::get('login-attempts', [LoginAttemptController::class, 'index'])->name('login-attempts.index')->middleware('rbac:login_attempts');
        Route::post('login-attempts/reset/{empId}', [LoginAttemptController::class, 'reset'])->name('login-attempts.reset')->middleware('rbac:login_attempts');
        Route::post('login-attempts/reset-all', [LoginAttemptController::class, 'resetAll'])->name('login-attempts.reset-all')->middleware('rbac:login_attempts');
    });

    Route::get('settings', [SettingsController::class, 'index'])->name('settings.index')->middleware('rbac:settings');
    Route::put('settings', [SettingsController::class, 'update'])->name('settings.update')->middleware('rbac:settings');
    Route::post('settings/test-telegram', [SettingsController::class, 'testTelegram'])->name('settings.test-telegram')->middleware(['rbac:settings', 'throttle:10,1']);
    Route::post('settings/test-email', [SettingsController::class, 'testEmail'])->name('settings.test-email')->middleware(['rbac:settings', 'throttle:10,1']);

    Route::get('change-password', [PasswordController::class, 'index'])->name('change-password.index')->middleware('role:any');
    Route::post('change-password', [PasswordController::class, 'update'])->name('change-password.update')->middleware(['role:any', 'throttle:5,1']);

    Route::get('notifications', [App\Http\Controllers\NotificationController::class, 'index'])->name('notifications.index')->middleware('role:any');
    Route::post('notifications/read-all', [App\Http\Controllers\NotificationController::class, 'markAllRead'])->name('notifications.read-all')->middleware('role:any');
    Route::post('notifications/{notification}/read', [App\Http\Controllers\NotificationController::class, 'markRead'])->name('notifications.read')->middleware('role:any');

    Route::middleware('module:module_resource_booking_enabled,Campus Resource Booking')->group(function () {
        // Resource Booking
        Route::get('resource-booking', [App\Http\Controllers\ResourceController::class, 'index'])->name('resource-booking.index')->middleware('rbac:resource_booking');
        Route::post('resource-booking', [App\Http\Controllers\BookingRequestController::class, 'store'])->name('resource-booking.store')->middleware('rbac:resource_booking');

        // Resource Booking - Booking Management
        Route::get('resource-booking/admin', [App\Http\Controllers\BookingRequestController::class, 'adminIndex'])->name('resource-booking.admin')->middleware('rbac:booking_management');
        Route::get('resource-booking/{bookingRequest}', [App\Http\Controllers\BookingRequestController::class, 'show'])->name('resource-booking.show')->middleware('role:staff,hod,office_admin,admin,principal');
        Route::put('resource-booking/{bookingRequest}', [App\Http\Controllers\BookingRequestController::class, 'update'])->name('resource-booking.update')->middleware('role:staff,hod,office_admin,admin,principal');
        Route::delete('resource-booking/{bookingRequest}', [App\Http\Controllers\BookingRequestController::class, 'destroy'])->name('resource-booking.destroy')->middleware('role:staff,hod,office_admin,admin,principal');
        Route::post('resource-booking/{bookingRequest}/approve', [App\Http\Controllers\BookingRequestController::class, 'approve'])->name('resource-booking.approve')->middleware('role:admin,principal,office_admin');
        Route::post('resource-booking/{bookingRequest}/reject', [App\Http\Controllers\BookingRequestController::class, 'reject'])->name('resource-booking.reject')->middleware('role:admin,principal,office_admin');
        Route::post('resource-booking/{bookingRequest}/complete', [App\Http\Controllers\BookingRequestController::class, 'complete'])->name('resource-booking.complete')->middleware('role:admin,principal,office_admin');
        Route::post('resource-booking/{bookingRequest}/cancel', [App\Http\Controllers\BookingRequestController::class, 'cancel'])->name('resource-booking.cancel')->middleware('role:staff,hod,office_admin,admin,principal');

        // Resource Management
        Route::get('resources/manage', [App\Http\Controllers\ResourceController::class, 'manage'])->name('resources.manage')->middleware('rbac:resources_manage');
        Route::post('resources', [App\Http\Controllers\ResourceController::class, 'store'])->name('resources.store')->middleware('rbac:resources_manage');
        Route::put('resources/{resource}', [App\Http\Controllers\ResourceController::class, 'update'])->name('resources.update')->middleware('rbac:resources_manage');
        Route::delete('resources/{resource}', [App\Http\Controllers\ResourceController::class, 'destroy'])->name('resources.destroy')->middleware('rbac:resources_manage');
    });
});

Route::middleware('throttle:60,1')->group(function () {
    Route::get('public/timetables', [App\Http\Controllers\PublicTimetableController::class, 'directory'])->name('public.timetables');
    Route::get('public/timetable/{schoolClass}', [App\Http\Controllers\PublicTimetableController::class, 'show'])->name('public.timetable.show');
    Route::get('public/live-pulse', [App\Http\Controllers\LivePulseController::class, 'show'])->name('public.live-pulse')->middleware('module:module_live_pulse_enabled,Live Pulse Display');
    Route::get('verify-document/{checksum}', [App\Http\Controllers\DocumentStudioController::class, 'verifyPublic'])
        ->where('checksum', '[a-f0-9]{64}')
        ->name('document.verify');
});

Route::middleware(['throttle:20,1', 'module:module_feedback_enabled,Student Feedback & ATR'])->group(function () {
    Route::get('feedback/{token}', [App\Http\Controllers\StudentFeedbackController::class, 'publicForm'])
        ->where('token', '[A-Za-z0-9]{20,64}')
        ->name('feedback.public.form');
    Route::post('feedback/{token}', [App\Http\Controllers\StudentFeedbackController::class, 'publicSubmit'])
        ->where('token', '[A-Za-z0-9]{20,64}')
        ->name('feedback.public.submit');
});

Route::get('/up', function () {
    return response()->json(['status' => 'ok']);
});
