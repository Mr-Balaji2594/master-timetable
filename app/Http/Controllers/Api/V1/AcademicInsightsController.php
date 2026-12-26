<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CourseOutcome;
use App\Models\FacultyFdp;
use App\Models\FeedbackCampaign;
use App\Models\LessonPlan;
use App\Models\ProgramOutcome;
use App\Models\ResearchRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AcademicInsightsController extends Controller
{
    public function researchFdp(Request $request): JsonResponse
    {
        $user = $request->user();
        $isExecutive = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();

        $researchQuery = ResearchRecord::query()
            ->with('employee:id,name')
            ->orderByDesc('publication_date');
        $fdpQuery = FacultyFdp::query()
            ->with('employee:id,name')
            ->orderByDesc('start_date');

        if (! $isExecutive) {
            if ($user->actsAsHOD()) {
                $deptIds = $user->managedDepartmentIds();
                $researchQuery->whereHas('employee', fn ($q) => $q->whereIn('department_id', $deptIds));
                $fdpQuery->whereHas('employee', fn ($q) => $q->whereIn('department_id', $deptIds));
            } else {
                $researchQuery->where('employee_id', $user->id);
                $fdpQuery->where('employee_id', $user->id);
            }
        }

        return response()->json([
            'success' => true,
            'data' => [
                'research' => $researchQuery->limit(40)->get()->map(fn (ResearchRecord $r) => [
                    'id' => $r->id,
                    'title' => $r->title,
                    'record_type' => $r->record_type,
                    'indexing' => $r->indexing,
                    'status' => $r->status,
                    'publication_date' => $r->publication_date?->toDateString(),
                    'employee_name' => $r->employee?->name,
                ])->values(),
                'fdps' => $fdpQuery->limit(40)->get()->map(fn (FacultyFdp $f) => [
                    'id' => $f->id,
                    'title' => $f->title,
                    'event_type' => $f->event_type,
                    'organizer' => $f->organizer,
                    'duration_days' => (int) ($f->duration_days ?? 0),
                    'status' => $f->status,
                    'start_date' => $f->start_date?->toDateString(),
                    'employee_name' => $f->employee?->name,
                ])->values(),
            ],
        ]);
    }

    public function feedback(Request $request): JsonResponse
    {
        $user = $request->user();
        $isExecutive = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();

        $activeSemester = (string) setting('academic_semester', 'Odd');
        $variants = array_values(array_unique([$activeSemester, strtolower($activeSemester), ucfirst(strtolower($activeSemester))]));

        $query = FeedbackCampaign::query()
            ->with(['schoolClass:id,name', 'subject:id,name,code', 'employee:id,name'])
            ->withCount('responses')
            ->where(function ($q) use ($activeSemester, $variants) {
                $q->whereIn('semester', $variants);
                if (strtolower($activeSemester) === 'odd') {
                    $q->orWhereNull('semester')->orWhere('semester', '');
                }
            })
            ->orderByDesc('id');

        if (! $isExecutive) {
            if ($user->actsAsHOD()) {
                $deptIds = $user->managedDepartmentIds();
                $query->whereHas('employee', fn ($q) => $q->whereIn('department_id', $deptIds));
            } else {
                $query->where('employee_id', $user->id);
            }
        }

        $items = $query->limit(40)->get()->map(fn (FeedbackCampaign $c) => [
            'id' => $c->id,
            'title' => $c->title,
            'semester' => $c->semester,
            'academic_year' => $c->academic_year,
            'is_active' => (bool) $c->is_active,
            'responses_count' => (int) $c->responses_count,
            'class_name' => $c->schoolClass?->name,
            'subject_name' => $c->subject?->name,
            'employee_name' => $c->employee?->name,
            'atr_status' => $c->atr_status,
        ])->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function obe(Request $request): JsonResponse
    {
        $departmentId = $request->query('department_id');

        $cos = CourseOutcome::query()
            ->with('subject:id,code,name')
            ->orderBy('code')
            ->limit(60)
            ->get()
            ->map(fn (CourseOutcome $co) => [
                'id' => $co->id,
                'code' => $co->code,
                'statement' => $co->statement,
                'bloom_level' => $co->bloom_level,
                'subject_code' => $co->subject?->code,
            ])
            ->values();

        $pos = ProgramOutcome::query()
            ->with('department:id,name')
            ->when($departmentId && is_numeric($departmentId), fn ($q) => $q->where('department_id', (int) $departmentId))
            ->orderBy('code')
            ->limit(40)
            ->get()
            ->map(fn (ProgramOutcome $po) => [
                'id' => $po->id,
                'code' => $po->code,
                'outcome_type' => $po->outcome_type,
                'statement' => $po->statement,
                'department_name' => $po->department?->name,
            ])
            ->values();

        return response()->json([
            'success' => true,
            'data' => [
                'course_outcomes' => $cos,
                'program_outcomes' => $pos,
            ],
        ]);
    }

    public function syllabusProgress(Request $request): JsonResponse
    {
        $user = $request->user();
        $isExecutive = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal();

        $query = LessonPlan::query()
            ->forActiveSemester()
            ->with(['subject:id,code,name', 'class:id,name', 'employee:id,name,department_id']);

        if (! $isExecutive) {
            if ($user->actsAsHOD()) {
                $deptIds = $user->managedDepartmentIds();
                $query->whereHas('employee', fn ($q) => $q->whereIn('department_id', $deptIds));
            } else {
                $query->where('employee_id', $user->id);
            }
        }

        $grouped = $query->limit(250)->get()->groupBy(fn (LessonPlan $lp) => ($lp->subject_id ?? 0) . ':' . ($lp->class_id ?? 0));

        $items = $grouped->map(function ($rows) {
            $first = $rows->first();
            $total = $rows->count();
            $completed = $rows->whereIn('status', ['approved', 'completed', 'principal_approved'])->count();

            return [
                'subject_name' => $first->subject?->name ?? 'Subject',
                'subject_code' => $first->subject?->code,
                'class_name' => $first->class?->name ?? 'Class',
                'employee_name' => $first->employee?->name,
                'total_plans' => $total,
                'completed_plans' => $completed,
                'percent' => $total > 0 ? (int) round(($completed / $total) * 100) : 0,
            ];
        })->values();

        return response()->json(['success' => true, 'data' => $items]);
    }

    public function appraisal(Request $request): JsonResponse
    {
        $user = $request->user();

        $researchCount = ResearchRecord::where('employee_id', $user->id)->count();
        $fdpCount = FacultyFdp::where('employee_id', $user->id)->count();
        $lessonPlanCount = LessonPlan::query()->forActiveSemester()->where('employee_id', $user->id)->count();
        $approvedPlans = LessonPlan::query()->forActiveSemester()->where('employee_id', $user->id)
            ->whereIn('status', ['approved', 'completed', 'principal_approved'])
            ->count();

        return response()->json([
            'success' => true,
            'data' => [
                'employee_name' => $user->name,
                'emp_id' => $user->emp_id,
                'metrics' => [
                    'research_records' => $researchCount,
                    'fdp_events' => $fdpCount,
                    'lesson_plans_total' => $lessonPlanCount,
                    'lesson_plans_completed' => $approvedPlans,
                    'completion_rate' => $lessonPlanCount > 0 ? (int) round(($approvedPlans / $lessonPlanCount) * 100) : 0,
                ],
            ],
        ]);
    }
}
