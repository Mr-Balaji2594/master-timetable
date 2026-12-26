<?php

namespace App\Http\Controllers;

use App\Models\FeedbackCampaign;
use App\Models\Subject;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;

class AiCopilotController extends Controller
{
    public function index()
    {
        $configured = (bool) setting('ai_copilot_enabled', false)
            && filled(setting('ai_copilot_api_key', ''));

        $subjects = Subject::orderBy('code')->limit(300)->get(['id', 'code', 'name']);
        $campaigns = FeedbackCampaign::with('subject:id,code,name')
            ->withCount('responses')
            ->orderByDesc('created_at')
            ->limit(50)
            ->get(['id', 'title', 'subject_id']);

        return Inertia::render('AiCopilot/Index', [
            'llmConfigured' => $configured,
            'modelName' => (string) setting('ai_copilot_model', 'gpt-4o-mini'),
            'subjects' => $subjects,
            'campaigns' => $campaigns,
        ]);
    }

    public function generate()
    {
        $data = request()->validate([
            'task' => ['required', 'in:lesson_plan,course_outcomes,feedback_summary'],
            'subject_name' => ['nullable', 'string', 'max:200'],
            'unit' => ['nullable', 'string', 'max:30'],
            'bloom_level' => ['nullable', 'in:L1,L2,L3,L4,L5,L6'],
            'topic_hint' => ['nullable', 'string', 'max:300'],
            'campaign_id' => ['nullable', 'integer', 'exists:feedback_campaigns,id'],
        ]);

        $task = $data['task'];
        $subject = trim((string) (($data['subject_name'] ?? '') ?: 'Core Course'));
        $unit = trim((string) (($data['unit'] ?? '') ?: 'I'));
        $bloom = (string) (($data['bloom_level'] ?? '') ?: 'L3');
        $hint = trim((string) ($data['topic_hint'] ?? ''));

        // Build context prompt.
        $prompt = match ($task) {
            'lesson_plan' => "Draft a concise 1-hour college lecture plan for '{$subject}', Unit {$unit}, Bloom Level {$bloom}" . ($hint ? ", focus: {$hint}" : '') . ". Include Objective, 3 Key Subtopics, Activity, and Exit Question.",
            'course_outcomes' => "Generate 5 measurable OBE Course Outcomes (CO1 to CO5) for the college subject '{$subject}' tagged with Bloom levels (L1-L6).",
            'feedback_summary' => $this->buildFeedbackPrompt((int) ($data['campaign_id'] ?? 0)),
        };

        $apiEnabled = (bool) setting('ai_copilot_enabled', false);
        $apiKey = (string) setting('ai_copilot_api_key', '');
        $endpoint = trim((string) setting('ai_copilot_endpoint', 'https://api.openai.com/v1/chat/completions'));
        $model = (string) setting('ai_copilot_model', 'gpt-4o-mini');

        if ($apiEnabled && $apiKey !== '' && str_starts_with($endpoint, 'https://')) {
            try {
                $resp = Http::timeout(20)->withToken($apiKey)->asJson()->post($endpoint, [
                    'model' => $model,
                    'messages' => [
                        ['role' => 'system', 'content' => 'You are an expert Indian Higher Education academic assistant familiar with NEP 2020, OBE, and NAAC accreditation. Keep outputs crisp, structured, and practical.'],
                        ['role' => 'user', 'content' => $prompt],
                    ],
                    'temperature' => 0.4,
                ]);
                if ($resp->ok()) {
                    $content = (string) ($resp->json('choices.0.message.content') ?? '');
                    if ($content !== '') {
                        return response()->json(['mode' => 'llm', 'output' => $content]);
                    }
                }
            } catch (\Throwable) {
                // Fall through cleanly to local smart template.
            }
        }

        // Zero-cost deterministic template mode when BYOL API is not enabled/reachable.
        $output = $this->localTemplate($task, $subject, $unit, $bloom, $hint, (int) ($data['campaign_id'] ?? 0));

        return response()->json(['mode' => 'template', 'output' => $output]);
    }

    private function buildFeedbackPrompt(int $campaignId): string
    {
        if (! $campaignId) {
            return 'Summarize general student course feedback into 3 strengths and 2 ATR actions.';
        }
        $c = FeedbackCampaign::with('responses:id,campaign_id,overall_score,comment')->find($campaignId);
        if (! $c) {
            return 'No campaign found.';
        }
        $comments = $c->responses->pluck('comment')->filter()->take(40)->implode("\n- ");

        return "Summarize these anonymous student feedback comments into 3 Key Strengths and 2 Concrete Action Taken Report (ATR) items:\n- {$comments}";
    }

    private function localTemplate(string $task, string $subject, string $unit, string $bloom, string $hint, int $campaignId): string
    {
        if ($task === 'lesson_plan') {
            $focus = $hint !== '' ? $hint : "Core concepts of Unit {$unit}";

            return "LESSON PLAN DRAFT — {$subject} (Unit {$unit} | Bloom {$bloom})\n"
                . "------------------------------------------------------------\n"
                . "Topic: {$focus}\n\n"
                . "Learning Objective:\n"
                . "Students will be able to demonstrate understanding and apply {$focus} at Bloom level {$bloom}.\n\n"
                . "Session Outline (60 mins):\n"
                . "1. Recap & Motivation (10 min): Connect prior lecture to {$focus}.\n"
                . "2. Core Explanation (25 min): Structured walk-through with worked examples.\n"
                . "3. Active Learning (15 min): Pair problem-solving / live quiz / case discussion.\n"
                . "4. Exit Check (10 min): 2 quick concept-check questions & preview next class.\n\n"
                . "Note: Enable BYOL AI API in Settings for custom LLM-generated drafts.";
        }

        if ($task === 'course_outcomes') {
            return "COURSE OUTCOMES (OBE DRAFT) — {$subject}\n"
                . "------------------------------------------------------------\n"
                . "CO1 (L2 - Understand): Explain foundational principles, terminology, and scope of {$subject}.\n"
                . "CO2 (L3 - Apply): Apply core methodologies and techniques of {$subject} to solve standard problems.\n"
                . "CO3 (L4 - Analyze): Analyze real-world scenarios and compare alternative approaches within {$subject}.\n"
                . "CO4 (L5 - Evaluate): Evaluate outcomes, constraints, and ethical implications in practical applications.\n"
                . "CO5 (L6 - Create): Design a mini-project, model, or structured report integrating concepts from {$subject}.\n\n"
                . "Note: Copy these directly into /obe-mapping or enable BYOL AI in Settings for syllabus-specific COs.";
        }

        if ($campaignId) {
            $c = FeedbackCampaign::with('responses')->find($campaignId);
            if ($c) {
                $count = $c->responses->count();
                $avg = $count > 0 ? round((float) $c->responses->avg('overall_score'), 2) : 0;
                $k = $count > 0 ? round((float) $c->responses->avg('q_knowledge'), 2) : 0;
                $p = $count > 0 ? round((float) $c->responses->avg('q_punctuality'), 2) : 0;
                $cm = $count > 0 ? round((float) $c->responses->avg('q_communication'), 2) : 0;
                $sy = $count > 0 ? round((float) $c->responses->avg('q_syllabus'), 2) : 0;
                $mt = $count > 0 ? round((float) $c->responses->avg('q_mentoring'), 2) : 0;

                return "FEEDBACK & ATR SUMMARY — {$c->title}\n"
                    . "------------------------------------------------------------\n"
                    . "Responses: {$count} | Overall Average: {$avg} / 5.00\n"
                    . "Breakdown: Knowledge {$k} | Punctuality {$p} | Communication {$cm} | Syllabus {$sy} | Mentoring {$mt}\n\n"
                    . "Suggested ATR Observations:\n"
                    . ($avg >= 4.0
                        ? "- Strong overall satisfaction ({$avg}/5). Sustain current teaching methodology.\n"
                        : "- Moderate score ({$avg}/5). Schedule peer review & mid-semester syllabus check.\n")
                    . ($sy < 3.8 ? "- Focus on syllabus pacing and publish unit completion dates on LMS/notice board.\n" : "")
                    . ($mt < 3.8 ? "- Add dedicated weekly doubt-clearing / remedial mentoring hour.\n" : "")
                    . "- Review anonymous comments manually and close ATR in /student-feedback.\n";
            }
        }

        return "Select a feedback campaign to generate an automated ATR summary draft.";
    }
}
