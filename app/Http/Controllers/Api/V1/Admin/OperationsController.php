<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\ApprovalDelegation;
use App\Models\BookingRequest;
use App\Models\ExamSchedule;
use App\Models\HelpdeskTicket;
use App\Models\LessonPlan;
use App\Models\Meeting;
use App\Models\PayrollRun;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OperationsController extends Controller
{
    public function exams(): JsonResponse
    {
        $activeSemester = (string) setting('academic_semester', 'Odd');
        $variants = array_values(array_unique([$activeSemester, strtolower($activeSemester), ucfirst(strtolower($activeSemester))]));

        $items = ExamSchedule::query()
            ->with(['schoolClass:id,name', 'subject:id,name,code'])
            ->withCount('invigilations')
            ->where(function ($q) use ($activeSemester, $variants) {
                $q->whereIn('semester', $variants);
                if (strtolower($activeSemester) === 'odd') {
                    $q->orWhereNull('semester')->orWhere('semester', '');
                }
            })
            ->orderByDesc('exam_date')
            ->limit(60)
            ->get()
            ->map(fn (ExamSchedule $e) => [
                'id' => $e->id,
                'exam_name' => $e->exam_name,
                'exam_date' => $e->exam_date?->toDateString(),
                'session' => $e->session,
                'start_time' => $e->start_time,
                'end_time' => $e->end_time,
                'room_no' => $e->room_no,
                'class_name' => $e->schoolClass?->name,
                'subject_name' => $e->subject?->name,
                'subject_code' => $e->subject?->code,
                'invigilators_count' => (int) $e->invigilations_count,
            ])
            ->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function storeExam(Request $request): JsonResponse
    {
        $data = $request->validate([
            'exam_name' => 'required|string|max:120',
            'exam_date' => 'required|date',
            'session' => 'nullable|string|max:30',
            'start_time' => 'nullable|string|max:20',
            'end_time' => 'nullable|string|max:20',
            'semester' => 'nullable|string|max:20',
            'class_id' => 'nullable|integer|exists:classes,id',
            'subject_id' => 'nullable|integer|exists:subjects,id',
            'room_no' => 'nullable|string|max:40',
            'notes' => 'nullable|string|max:500',
        ]);

        $data['semester'] = $data['semester'] ?? (string) setting('academic_semester', 'Odd');
        $data['created_by'] = $request->user()->id;

        $exam = ExamSchedule::create($data);
        audit_log('exam_create_mobile', "Created exam schedule #{$exam->id}");

        return response()->json(['success' => true, 'message' => 'Exam scheduled.', 'data' => ['id' => $exam->id]], 201);
    }

    public function updateExam(Request $request, ExamSchedule $exam): JsonResponse
    {
        $data = $request->validate([
            'exam_name' => 'sometimes|required|string|max:120',
            'exam_date' => 'sometimes|required|date',
            'session' => 'nullable|string|max:30',
            'start_time' => 'nullable|string|max:20',
            'end_time' => 'nullable|string|max:20',
            'room_no' => 'nullable|string|max:40',
            'notes' => 'nullable|string|max:500',
        ]);

        $exam->fill($data)->save();
        audit_log('exam_update_mobile', "Updated exam schedule #{$exam->id}");

        return response()->json(['success' => true, 'message' => 'Exam updated.', 'data' => ['id' => $exam->id]]);
    }

    public function destroyExam(ExamSchedule $exam): JsonResponse
    {
        $id = $exam->id;
        $exam->delete();
        audit_log('exam_delete_mobile', "Deleted exam schedule #{$id}");

        return response()->json(['success' => true, 'message' => 'Exam deleted.']);
    }

    public function lessonPlans(Request $request): JsonResponse
    {
        $user = $request->user();
        $isPrivileged = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();
        $hodDeptIds = $user->actsAsHOD() ? $user->managedDepartmentIds() : [];

        $query = LessonPlan::query()
            ->forActiveSemester()
            ->with(['employee:id,emp_id,name,department_id', 'class:id,name,year', 'subject:id,name,code'])
            ->orderByDesc('plan_date')
            ->orderByDesc('id');

        if (! $isPrivileged) {
            if ($user->actsAsHOD()) {
                $query->where(function ($q) use ($user, $hodDeptIds) {
                    $q->where('employee_id', $user->id)
                        ->orWhereHas('employee', fn ($e) => $e->whereIn('department_id', $hodDeptIds));
                });
            } else {
                $query->where('employee_id', $user->id);
            }
        }

        $items = $query->limit(100)->get()->map(fn (LessonPlan $lp) => [
            'id' => $lp->id,
            'employee_id' => (int) $lp->employee_id,
            'class_id' => $lp->class_id !== null ? (int) $lp->class_id : null,
            'subject_id' => $lp->subject_id !== null ? (int) $lp->subject_id : null,
            'day' => $lp->day !== null ? (int) $lp->day : null,
            'plan_date' => $lp->plan_date?->toDateString(),
            'period' => $lp->period !== null ? (int) $lp->period : null,
            'period_to' => $lp->period_to !== null ? (int) $lp->period_to : null,
            'topic' => $lp->topic,
            'description' => $lp->description,
            'unit' => $lp->unit,
            'co_code' => $lp->co_code,
            'bloom_level' => $lp->bloom_level,
            'resource_url' => $lp->resource_url,
            'status' => $lp->status ?: 'pending_hod',
            'employee_name' => $lp->employee?->name,
            'class_name' => trim(($lp->class?->name ?? '') . ' ' . ($lp->class?->year ?? '')),
            'subject_name' => $lp->subject?->name,
            'subject_code' => $lp->subject?->code,
            'is_owner' => (int) $lp->employee_id === (int) $user->id,
        ])->values();

        // Provide lightweight reference lists for Create/Edit form & timetable auto-fill.
        $myTimetable = \App\Models\TimetableSlot::query()
            ->where('employee_id', $user->id)
            ->forActiveSemester()
            ->orderBy('day_of_week')
            ->orderBy('period_no')
            ->get(['day_of_week', 'period_no', 'class_id', 'subject_id'])
            ->map(fn ($s) => [
                'day' => (int) $s->day_of_week,
                'period' => (int) $s->period_no,
                'class_id' => $s->class_id ? (int) $s->class_id : null,
                'subject_id' => $s->subject_id ? (int) $s->subject_id : null,
            ])
            ->values();

        $allClasses = collect(\App\Services\ReferenceCache::classes())->map(fn ($c) => [
            'id' => (int) $c['id'],
            'name' => trim(($c['name'] ?? '') . ' ' . ($c['year'] ?? '')),
            'department_id' => $c['department_id'] ?? null,
        ])->values();

        $activeSem = strtolower(trim((string) setting('academic_semester', 'Odd')));
        $allSubjects = collect(\App\Services\ReferenceCache::subjects())
            ->filter(function ($s) use ($activeSem) {
                $sm = strtolower(trim((string) ($s['sem_mode'] ?? '')));

                return $activeSem === 'odd' ? ($sm === '' || $sm === 'odd') : $sm === $activeSem;
            })
            ->map(fn ($s) => [
                'id' => (int) $s['id'],
                'name' => (string) ($s['name'] ?? ''),
                'code' => (string) ($s['code'] ?? ''),
                'department_id' => $s['department_id'] ?? null,
            ])
            ->values();

        if ($isPrivileged) {
            $myClasses = $allClasses;
            $mySubjects = $allSubjects;
        } else {
            $assignedSubIds = \App\Models\EmployeeSubject::where('employee_id', $user->id)
                ->forActiveSemester()
                ->pluck('subject_id');
            $subIds = $assignedSubIds->merge($myTimetable->pluck('subject_id')->filter())->map(fn ($id) => (int) $id)->unique();
            $clsIds = $myTimetable->pluck('class_id')->filter()->map(fn ($id) => (int) $id)->unique();

            $mySubjects = $subIds->isNotEmpty()
                ? $allSubjects->whereIn('id', $subIds->all())->values()
                : $allSubjects->where('department_id', $user->department_id)->values();
            $myClasses = $clsIds->isNotEmpty()
                ? $allClasses->whereIn('id', $clsIds->all())->values()
                : $allClasses->where('department_id', $user->department_id)->values();

            if ($mySubjects->isEmpty()) {
                $mySubjects = $allSubjects;
            }
            if ($myClasses->isEmpty()) {
                $myClasses = $allClasses;
            }
        }

        return response()->json([
            'success' => true,
            'data' => $items,
            'meta' => [
                'my_classes' => $myClasses,
                'my_subjects' => $mySubjects,
                'my_timetable' => $myTimetable,
                'academic_days' => \App\Models\AcademicCalendar::workingDayMap(),
            ],
        ]);
    }

    public function storeLessonPlan(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'class_id' => 'required|integer|exists:classes,id',
            'subject_id' => 'required|integer|exists:subjects,id',
            'plan_date' => 'required|date',
            'day' => 'nullable|integer|between:1,6',
            'period' => 'required|integer|min:1|max:12',
            'period_to' => 'nullable|integer|min:1|max:12',
            'topic' => 'required|string|max:255',
            'unit' => 'nullable|string|max:255',
            'co_code' => 'nullable|string|max:15',
            'bloom_level' => 'nullable|string|in:L1,L2,L3,L4,L5,L6',
            'resource_url' => 'nullable|url|max:500',
            'description' => 'nullable|string|max:2000',
        ]);

        if (! empty($data['period_to']) && (int) $data['period_to'] <= (int) $data['period']) {
            return response()->json(['success' => false, 'message' => 'End period must be after start period.'], 422);
        }

        $status = ($user->isHOD() || $user->isPrincipal()) ? 'pending_principal' : 'pending_hod';

        $plan = LessonPlan::create([
            'employee_id' => $user->id,
            'class_id' => $data['class_id'],
            'subject_id' => $data['subject_id'],
            'plan_date' => $data['plan_date'],
            'day' => $data['day'] ?? (int) date('N', strtotime($data['plan_date'])),
            'period' => $data['period'],
            'period_to' => $data['period_to'] ?? null,
            'topic' => $data['topic'],
            'unit' => $data['unit'] ?? null,
            'co_code' => $data['co_code'] ?? null,
            'bloom_level' => $data['bloom_level'] ?? null,
            'resource_url' => $data['resource_url'] ?? null,
            'description' => $data['description'] ?? null,
            'semester' => (string) setting('academic_semester', 'Odd'),
            'status' => $status,
        ]);

        audit_log('lesson_plan_create_mobile', "Created lesson plan #{$plan->id} ({$plan->topic})");

        return response()->json(['success' => true, 'message' => 'Lesson plan submitted.', 'data' => ['id' => $plan->id, 'status' => $plan->status]], 201);
    }

    public function approveLessonPlan(Request $request, LessonPlan $lessonPlan): JsonResponse
    {
        $user = $request->user();
        $lessonPlan->loadMissing('employee:id,department_id');

        if ((int) $lessonPlan->employee_id === (int) $user->id && ! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'You cannot approve your own lesson plan.'], 422);
        }

        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || ($user->actsAsHOD() && $user->managesDepartment($lessonPlan->employee?->department_id)))) {
            return response()->json(['success' => false, 'message' => 'Not authorized to approve lesson plans.'], 403);
        }

        if ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal()) {
            $lessonPlan->forceFill([
                'status' => 'approved',
                'principal_approved_by' => $user->id,
                'principal_approved_at' => now(),
            ])->save();
        } else {
            $lessonPlan->forceFill([
                'status' => 'pending_principal',
                'hod_approved_by' => $user->id,
                'hod_approved_at' => now(),
            ])->save();
        }

        audit_log('lesson_plan_approve_mobile', "Approved lesson plan #{$lessonPlan->id}");

        return response()->json(['success' => true, 'message' => 'Lesson plan approved.', 'data' => ['id' => $lessonPlan->id, 'status' => $lessonPlan->status]]);
    }

    public function rejectLessonPlan(Request $request, LessonPlan $lessonPlan): JsonResponse
    {
        $user = $request->user();
        $lessonPlan->loadMissing('employee:id,department_id');

        if (! ($user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || ($user->actsAsHOD() && $user->managesDepartment($lessonPlan->employee?->department_id)))) {
            return response()->json(['success' => false, 'message' => 'Not authorized to reject lesson plans.'], 403);
        }

        $lessonPlan->forceFill(['status' => 'rejected'])->save();
        audit_log('lesson_plan_reject_mobile', "Rejected lesson plan #{$lessonPlan->id}");

        return response()->json(['success' => true, 'message' => 'Lesson plan rejected.', 'data' => ['id' => $lessonPlan->id, 'status' => $lessonPlan->status]]);
    }

    public function updateLessonPlan(Request $request, LessonPlan $lessonPlan): JsonResponse
    {
        $user = $request->user();
        if ((int) $lessonPlan->employee_id !== (int) $user->id && ! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Not authorized to edit this lesson plan.'], 403);
        }

        if (! $user->isAdmin() && $lessonPlan->status === 'approved') {
            return response()->json(['success' => false, 'message' => 'Approved lesson plans cannot be edited.'], 422);
        }

        $data = $request->validate([
            'class_id' => 'sometimes|required|integer|exists:classes,id',
            'subject_id' => 'sometimes|required|integer|exists:subjects,id',
            'plan_date' => 'sometimes|required|date',
            'day' => 'nullable|integer|between:1,6',
            'period' => 'sometimes|required|integer|min:1|max:12',
            'period_to' => 'nullable|integer|min:1|max:12',
            'topic' => 'sometimes|required|string|max:255',
            'unit' => 'nullable|string|max:255',
            'co_code' => 'nullable|string|max:15',
            'bloom_level' => 'nullable|string|in:L1,L2,L3,L4,L5,L6',
            'resource_url' => 'nullable|url|max:500',
            'description' => 'nullable|string|max:2000',
        ]);

        $lessonPlan->fill($data);
        if (isset($data['plan_date']) && ! isset($data['day'])) {
            $lessonPlan->day = (int) date('N', strtotime($data['plan_date']));
        }
        $lessonPlan->save();

        audit_log('lesson_plan_update_mobile', "Updated lesson plan #{$lessonPlan->id}");

        return response()->json(['success' => true, 'message' => 'Lesson plan updated.', 'data' => ['id' => $lessonPlan->id]]);
    }

    public function destroyLessonPlan(Request $request, LessonPlan $lessonPlan): JsonResponse
    {
        $user = $request->user();
        if ((int) $lessonPlan->employee_id !== (int) $user->id && ! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Not authorized to delete this lesson plan.'], 403);
        }

        if (! $user->isAdmin() && $lessonPlan->status === 'approved') {
            return response()->json(['success' => false, 'message' => 'Approved lesson plans cannot be deleted.'], 422);
        }

        $id = $lessonPlan->id;
        $lessonPlan->delete();
        audit_log('lesson_plan_delete_mobile', "Deleted lesson plan #{$id}");

        return response()->json(['success' => true, 'message' => 'Lesson plan deleted.']);
    }

    public function meetings(): JsonResponse
    {
        $items = Meeting::query()
            ->with(['department:id,name', 'chairperson:id,name'])
            ->withCount('actionItems')
            ->orderByDesc('meeting_date')
            ->limit(50)
            ->get()
            ->map(fn (Meeting $m) => [
                'id' => $m->id,
                'title' => $m->title,
                'meeting_type' => $m->meeting_type,
                'meeting_date' => $m->meeting_date?->toDateString(),
                'start_time' => $m->start_time,
                'venue' => $m->venue,
                'status' => $m->status,
                'department_name' => $m->department?->name,
                'chairperson_name' => $m->chairperson?->name,
                'action_items_count' => (int) $m->action_items_count,
            ])
            ->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function storeMeeting(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'title' => 'required|string|max:180',
            'meeting_type' => 'nullable|string|max:60',
            'meeting_date' => 'required|date',
            'start_time' => 'nullable|string|max:20',
            'venue' => 'nullable|string|max:120',
            'department_id' => 'nullable|integer|exists:departments,id',
            'agenda' => 'nullable|string|max:2000',
        ]);

        $meeting = Meeting::create([
            'title' => $data['title'],
            'meeting_type' => $data['meeting_type'] ?? 'department',
            'meeting_date' => $data['meeting_date'],
            'start_time' => $data['start_time'] ?? null,
            'venue' => $data['venue'] ?? null,
            'department_id' => $data['department_id'] ?? $user->department_id,
            'chairperson_id' => $user->id,
            'agenda' => $data['agenda'] ?? null,
            'status' => 'scheduled',
        ]);

        audit_log('meeting_create_mobile', "Created meeting #{$meeting->id}");

        return response()->json(['success' => true, 'message' => 'Meeting created.', 'data' => ['id' => $meeting->id]], 201);
    }

    public function updateMeeting(Request $request, Meeting $meeting): JsonResponse
    {
        $data = $request->validate([
            'title' => 'sometimes|required|string|max:180',
            'meeting_date' => 'sometimes|required|date',
            'start_time' => 'nullable|string|max:20',
            'venue' => 'nullable|string|max:120',
            'status' => 'nullable|in:scheduled,completed,cancelled',
            'agenda' => 'nullable|string|max:2000',
        ]);

        $meeting->fill($data)->save();
        audit_log('meeting_update_mobile', "Updated meeting #{$meeting->id}");

        return response()->json(['success' => true, 'message' => 'Meeting updated.', 'data' => ['id' => $meeting->id]]);
    }

    public function destroyMeeting(Meeting $meeting): JsonResponse
    {
        $id = $meeting->id;
        $meeting->delete();
        audit_log('meeting_delete_mobile', "Deleted meeting #{$id}");

        return response()->json(['success' => true, 'message' => 'Meeting deleted.']);
    }

    public function bookings(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = BookingRequest::query()
            ->with(['employee:id,name', 'department:id,name'])
            ->orderByDesc('created_at');

        if (! ($user->isAdmin() || $user->isOfficeAdmin() || $user->isPrincipal() || $user->isVicePrincipal())) {
            $query->where('employee_id', $user->id);
        }

        $items = $query->limit(50)->get()->map(fn (BookingRequest $b) => [
            'id' => $b->id,
            'request_number' => $b->request_number,
            'purpose' => $b->purpose,
            'status' => $b->status,
            'employee_name' => $b->employee?->name,
            'department_name' => $b->department?->name,
            'requested_at' => $b->requested_at?->toIso8601String(),
        ])->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function storeBooking(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'purpose' => 'required|string|max:180',
            'description' => 'nullable|string|max:1000',
        ]);

        $booking = BookingRequest::create([
            'request_number' => 'BR-' . strtoupper(substr(uniqid(), -6)),
            'employee_id' => $user->id,
            'department_id' => $user->department_id,
            'purpose' => $data['purpose'],
            'description' => $data['description'] ?? null,
            'status' => 'pending_approval',
            'requested_at' => now(),
        ]);

        audit_log('booking_create_mobile', "Created booking #{$booking->id}");

        return response()->json([
            'success' => true,
            'message' => 'Booking request submitted.',
            'data' => ['id' => $booking->id, 'request_number' => $booking->request_number],
        ], 201);
    }

    public function updateBookingStatus(Request $request, BookingRequest $booking): JsonResponse
    {
        $user = $request->user();
        if (! $booking->canBeApprovedBy($user)) {
            return response()->json(['success' => false, 'message' => 'Not authorized to update this booking.'], 403);
        }

        $data = $request->validate([
            'status' => 'required|in:approved,rejected,cancelled,completed',
            'remarks' => 'nullable|string|max:500',
        ]);

        $booking->status = $data['status'];
        if (! empty($data['remarks'])) {
            $booking->remarks = $data['remarks'];
        }
        $booking->admin_id = $user->id;
        $booking->save();

        audit_log('booking_status_mobile', "Updated booking #{$booking->id} to {$data['status']}");

        return response()->json(['success' => true, 'message' => 'Booking updated.', 'data' => ['id' => $booking->id, 'status' => $booking->status]]);
    }

    public function updateBooking(Request $request, BookingRequest $booking): JsonResponse
    {
        $user = $request->user();
        if ((int) $booking->employee_id !== (int) $user->id && ! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Not authorized to edit this booking.'], 403);
        }

        $data = $request->validate([
            'purpose' => 'sometimes|required|string|max:180',
            'description' => 'nullable|string|max:1000',
        ]);

        $booking->fill($data)->save();
        audit_log('booking_update_mobile', "Updated booking #{$booking->id}");

        return response()->json(['success' => true, 'message' => 'Booking updated.', 'data' => ['id' => $booking->id]]);
    }

    public function destroyBooking(Request $request, BookingRequest $booking): JsonResponse
    {
        $user = $request->user();
        if ((int) $booking->employee_id !== (int) $user->id && ! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Not authorized to delete this booking.'], 403);
        }

        $id = $booking->id;
        $booking->delete();
        audit_log('booking_delete_mobile', "Deleted booking #{$id}");

        return response()->json(['success' => true, 'message' => 'Booking deleted.']);
    }

    public function helpdesk(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = HelpdeskTicket::query()
            ->with(['reporter:id,name', 'assignee:id,name'])
            ->orderByDesc('created_at');

        if (! ($user->isAdmin() || $user->isOfficeAdmin() || $user->isPrincipal() || $user->isVicePrincipal())) {
            $query->where('employee_id', $user->id);
        }

        $items = $query->limit(50)->get()->map(fn (HelpdeskTicket $t) => [
            'id' => $t->id,
            'ticket_number' => $t->ticket_number,
            'subject' => $t->subject,
            'category' => $t->category,
            'priority' => $t->priority,
            'status' => $t->status,
            'reporter_name' => $t->reporter?->name,
            'assignee_name' => $t->assignee?->name,
        ])->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function storeHelpdesk(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'subject' => 'required|string|max:180',
            'description' => 'required|string|max:1500',
            'category' => 'nullable|string|max:60',
            'location' => 'nullable|string|max:120',
            'priority' => 'nullable|in:low,medium,high,urgent',
        ]);

        $ticket = HelpdeskTicket::create([
            'ticket_number' => 'HD-' . strtoupper(substr(uniqid(), -6)),
            'employee_id' => $user->id,
            'subject' => $data['subject'],
            'description' => $data['description'],
            'category' => $data['category'] ?? 'general',
            'location' => $data['location'] ?? null,
            'priority' => $data['priority'] ?? 'medium',
            'status' => 'open',
        ]);

        audit_log('helpdesk_create_mobile', "Created ticket {$ticket->ticket_number}");

        return response()->json([
            'success' => true,
            'message' => 'Support ticket created.',
            'data' => ['id' => $ticket->id, 'ticket_number' => $ticket->ticket_number],
        ], 201);
    }

    public function updateHelpdeskStatus(Request $request, HelpdeskTicket $ticket): JsonResponse
    {
        $user = $request->user();
        if (! ($user->isAdmin() || $user->isOfficeAdmin() || $user->isPrincipal() || $user->isVicePrincipal())) {
            return response()->json(['success' => false, 'message' => 'Not authorized to update this ticket.'], 403);
        }

        $data = $request->validate([
            'status' => 'required|in:open,in_progress,resolved,closed',
            'resolution_note' => 'nullable|string|max:500',
        ]);

        $ticket->status = $data['status'];
        if (! empty($data['resolution_note'])) {
            $ticket->resolution_note = $data['resolution_note'];
        }
        if (in_array($data['status'], ['resolved', 'closed'], true)) {
            $ticket->resolved_at = now();
        }
        $ticket->save();

        audit_log('helpdesk_status_mobile', "Updated ticket {$ticket->ticket_number} to {$data['status']}");

        return response()->json(['success' => true, 'message' => 'Ticket updated.', 'data' => ['id' => $ticket->id, 'status' => $ticket->status]]);
    }

    public function updateHelpdesk(Request $request, HelpdeskTicket $ticket): JsonResponse
    {
        $user = $request->user();
        if ((int) $ticket->employee_id !== (int) $user->id && ! $user->isAdmin() && ! $user->isOfficeAdmin()) {
            return response()->json(['success' => false, 'message' => 'Not authorized to edit this ticket.'], 403);
        }

        $data = $request->validate([
            'subject' => 'sometimes|required|string|max:180',
            'description' => 'sometimes|required|string|max:1500',
            'category' => 'nullable|string|max:60',
            'location' => 'nullable|string|max:120',
            'priority' => 'nullable|in:low,medium,high,urgent',
        ]);

        $ticket->fill($data)->save();
        audit_log('helpdesk_update_mobile', "Updated ticket {$ticket->ticket_number}");

        return response()->json(['success' => true, 'message' => 'Ticket updated.', 'data' => ['id' => $ticket->id]]);
    }

    public function destroyHelpdesk(Request $request, HelpdeskTicket $ticket): JsonResponse
    {
        $user = $request->user();
        if ((int) $ticket->employee_id !== (int) $user->id && ! $user->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Not authorized to delete this ticket.'], 403);
        }

        $num = $ticket->ticket_number;
        $ticket->delete();
        audit_log('helpdesk_delete_mobile', "Deleted ticket {$num}");

        return response()->json(['success' => true, 'message' => 'Ticket deleted.']);
    }

    public function delegations(): JsonResponse
    {
        $items = ApprovalDelegation::query()
            ->with(['fromEmployee:id,name', 'toEmployee:id,name', 'department:id,name'])
            ->orderByDesc('starts_on')
            ->limit(50)
            ->get()
            ->map(fn (ApprovalDelegation $d) => [
                'id' => $d->id,
                'from_name' => $d->fromEmployee?->name,
                'to_name' => $d->toEmployee?->name,
                'department_name' => $d->department?->name,
                'starts_on' => $d->starts_on?->toDateString(),
                'ends_on' => $d->ends_on?->toDateString(),
                'is_active' => (bool) $d->is_active,
                'reason' => $d->reason,
            ])
            ->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function storeDelegation(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from_employee_id' => 'required|integer|exists:employees,id',
            'to_employee_id' => 'required|integer|exists:employees,id|different:from_employee_id',
            'department_id' => 'nullable|integer|exists:departments,id',
            'starts_on' => 'required|date',
            'ends_on' => 'required|date|after_or_equal:starts_on',
            'reason' => 'nullable|string|max:400',
        ]);

        $delegation = ApprovalDelegation::create([
            ...$data,
            'is_active' => true,
            'created_by' => $request->user()->id,
        ]);

        audit_log('delegation_create_mobile', "Created delegation #{$delegation->id}");

        return response()->json(['success' => true, 'message' => 'Delegation created.', 'data' => ['id' => $delegation->id]], 201);
    }

    public function destroyDelegation(ApprovalDelegation $delegation): JsonResponse
    {
        $id = $delegation->id;
        $delegation->delete();
        audit_log('delegation_delete_mobile', "Deleted delegation #{$id}");

        return response()->json(['success' => true, 'message' => 'Delegation removed.']);
    }

    public function payroll(): JsonResponse
    {
        $items = PayrollRun::query()
            ->orderByDesc('month')
            ->limit(24)
            ->get()
            ->map(fn (PayrollRun $r) => [
                'id' => $r->id,
                'month' => $r->month,
                'month_label' => $r->month_label,
                'working_days' => (int) $r->working_days,
                'status' => $r->status,
                'employee_count' => (int) $r->employee_count,
                'total_gross' => (float) $r->total_gross,
                'total_deductions' => (float) $r->total_deductions,
                'total_net' => (float) $r->total_net,
            ])
            ->values();

        return response()->json(['success' => true, 'data' => $items]);
    }
}
