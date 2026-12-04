<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Password Reset OTP</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
                    <tr>
                        <td style="background:#0f172a;padding:24px 28px;color:#ffffff;">
                            <div style="font-size:18px;font-weight:700;letter-spacing:-0.01em;">{{ $institutionName }}</div>
                            <div style="font-size:13px;color:#94a3b8;margin-top:4px;">Password Reset OTP Verification</div>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:28px;">
                            <p style="margin:0 0 14px;font-size:15px;">Hello {{ $employeeName }},</p>
                            <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
                                Use the 6-digit One-Time Password (OTP) below to reset your password. Do not share this code with anyone.
                            </p>
                            <div style="margin:0 0 24px;text-align:center;">
                                <div style="display:inline-block;background:#eef2ff;border:1px solid #c7d2fe;color:#3730a3;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:800;letter-spacing:10px;padding:14px 24px;border-radius:10px;">
                                    {{ $otp }}
                                </div>
                            </div>
                            <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#64748b;">
                                This OTP will expire in <strong>{{ $expireMinutes }} minutes</strong>. If you did not request a password reset, you can safely ignore this email.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
