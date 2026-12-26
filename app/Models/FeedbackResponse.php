<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class FeedbackResponse extends Model
{
    public $timestamps = false;

    protected $table = 'feedback_responses';

    protected $hidden = ['submission_hash'];

    protected $fillable = [
        'campaign_id',
        'submission_hash',
        'q_knowledge',
        'q_punctuality',
        'q_communication',
        'q_syllabus',
        'q_mentoring',
        'overall_score',
        'comment',
        'submitted_at',
    ];

    protected function casts(): array
    {
        return [
            'q_knowledge' => 'integer',
            'q_punctuality' => 'integer',
            'q_communication' => 'integer',
            'q_syllabus' => 'integer',
            'q_mentoring' => 'integer',
            'overall_score' => 'decimal:2',
            'submitted_at' => 'datetime',
        ];
    }

    public function campaign()
    {
        return $this->belongsTo(FeedbackCampaign::class, 'campaign_id');
    }
}
