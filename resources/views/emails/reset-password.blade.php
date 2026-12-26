<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Password Reset OTP</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;-webkit-font-smoothing:antialiased;">
    <!-- Inbox preheader -->
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
        Your 6-digit password reset OTP is {{ $otp }}. Valid for {{ $expireMinutes }} minutes.
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:36px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
                    <!-- Header -->
                    <tr>
                        <td style="background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);padding:28px 32px;color:#ffffff;">
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                                <tr>
                                    <td>
                                        <div style="display:inline-block;background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.22);border-radius:8px;padding:4px 10px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#e0e7ff;margin-bottom:10px;">
                                            Security Verification
                                        </div>
                                        <div style="font-size:21px;font-weight:700;letter-spacing:-0.01em;line-height:1.3;color:#ffffff;">
                                            {{ $institutionName }}
                                        </div>
                                        <div style="font-size:13px;color:#cbd5e1;margin-top:4px;">
                                            Password Reset One-Time Password (OTP)
                                        </div>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                        <td style="padding:32px;">
                            <p style="margin:0 0 12px;font-size:16px;font-weight:600;color:#0f172a;">
                                Hello {{ $employeeName }},
                            </p>
                            <p style="margin:0 0 24px;font-size:14px;line-height:1.65;color:#475569;">
                                We received a request to reset the password for your account. Enter the 6-digit verification code below on the Reset Password screen to continue.
                            </p>

                            <!-- OTP Box -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
                                <tr>
                                    <td align="center" style="padding:22px 20px;">
                                        <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#64748b;margin-bottom:12px;">
                                            Your 6-Digit Verification Code
                                        </div>
                                        <div style="display:inline-block;background-color:#eef2ff;border:1.5px solid #c7d2fe;color:#312e81;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Liberation Mono',monospace;font-size:34px;font-weight:800;letter-spacing:10px;padding:14px 22px 14px 32px;border-radius:10px;line-height:1.2;">
                                            {{ $otp }}
                                        </div>
                                        <div style="margin-top:14px;">
                                            <span style="display:inline-block;background-color:#fef3c7;color:#92400e;border:1px solid #fde68a;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:600;">
                                                Expires in {{ $expireMinutes }} minutes
                                            </span>
                                        </div>
                                    </td>
                                </tr>
                            </table>

                            <!-- Steps -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
                                <tr>
                                    <td style="font-size:13px;font-weight:700;color:#1e293b;padding-bottom:8px;">
                                        How to complete your reset:
                                    </td>
                                </tr>
                                <tr>
                                    <td style="font-size:13px;line-height:1.6;color:#475569;padding-bottom:4px;">
                                        1. Return to the <strong>Verify Email OTP</strong> page.
                                    </td>
                                </tr>
                                <tr>
                                    <td style="font-size:13px;line-height:1.6;color:#475569;padding-bottom:4px;">
                                        2. Enter the 6-digit code shown above.
                                    </td>
                                </tr>
                                <tr>
                                    <td style="font-size:13px;line-height:1.6;color:#475569;">
                                        3. Set a strong new password (8+ characters with a letter, number, and symbol).
                                    </td>
                                </tr>
                            </table>

                            <!-- Security Notice -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fff1f2;border-left:4px solid #e11d48;border-radius:8px;">
                                <tr>
                                    <td style="padding:12px 16px;font-size:12.5px;line-height:1.55;color:#881337;">
                                        <strong>Security Notice:</strong> Never share this OTP with anyone. Staff and administrators will never ask you for this code. If you did not request a password reset, you can safely ignore this email.
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 32px;text-align:center;">
                            <div style="font-size:12px;font-weight:600;color:#475569;">
                                {{ $institutionName }}
                            </div>
                            <div style="font-size:11.5px;color:#94a3b8;margin-top:4px;">
                                This is an automated security email. Please do not reply to this message.
                            </div>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
