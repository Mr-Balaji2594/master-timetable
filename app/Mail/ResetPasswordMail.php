<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class ResetPasswordMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $employeeName,
        public string $otp,
        public string $institutionName,
        public int $expireMinutes = 10,
        public ?string $resetUrl = null,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "Password Reset OTP ({$this->otp}) — {$this->institutionName}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.reset-password',
        );
    }
}
