import { useForm, Head, router } from "@inertiajs/react";
import { useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import GuestLayout from "../../Layouts/Guest";
import TotpQrCode from "../../Components/TotpQrCode";

export default function TotpSetup({ empId, employeeName, secret, otpauthUri, institution }) {
    const { data, setData, post, processing, errors } = useForm({ code: "" });
    const [copied, setCopied] = useState(false);

    const formattedSecret = String(secret || "")
        .replace(/(.{4})/g, "$1 ")
        .trim();

    const copySecret = async () => {
        try {
            await navigator.clipboard.writeText(secret);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard API may be unavailable in non-HTTPS contexts.
        }
    };

    const submit = (e) => {
        e.preventDefault();
        post("/totp/setup");
    };

    const cancel = () => {
        router.post("/totp/cancel");
    };

    return (
        <GuestLayout>
            <Head title={`Set Up Two-Factor Auth - ${institution || "Master Timetable"}`} />

            <div className="login-card">
                <div className="login-card-header">
                    <div className="login-logo">
                        <img
                            src="/images/favicon.png"
                            alt="Logo"
                            className="login-logo-img"
                        />
                    </div>
                    <h3>Set Up Authenticator</h3>
                    <p className="login-subtitle">
                        {employeeName ? `${employeeName} (${empId})` : empId}
                    </p>
                </div>

                <Alert
                    variant="info"
                    className="py-2 px-3 mb-3"
                    style={{ fontSize: "13px", borderRadius: "10px" }}
                >
                    <div className="fw-semibold mb-1">
                        <i className="bi bi-shield-lock me-1"></i>
                        Two-Factor Authentication Required
                    </div>
                    Scan the QR code or add the setup key below in Google Authenticator, Microsoft Authenticator, or any TOTP app, then enter the 6-digit code to finish signing in.
                </Alert>

                <TotpQrCode uri={otpauthUri} size={180} />

                <div className="p-3 mb-3 border rounded bg-light">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                        <span className="small text-muted fw-semibold">Setup Key (Base32)</span>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline-secondary"
                            onClick={copySecret}
                        >
                            <i className={`bi ${copied ? "bi-check2" : "bi-clipboard"} me-1`}></i>
                            {copied ? "Copied" : "Copy"}
                        </Button>
                    </div>
                    <div
                        className="font-monospace fw-bold text-center py-2 px-2 bg-white border rounded user-select-all"
                        style={{ letterSpacing: "0.08em", fontSize: "14px", wordBreak: "break-all" }}
                    >
                        {formattedSecret}
                    </div>
                    {otpauthUri && (
                        <div className="mt-2 text-center">
                            <a href={otpauthUri} className="small text-decoration-none">
                                <i className="bi bi-phone me-1"></i>
                                Open in Authenticator App
                            </a>
                        </div>
                    )}
                </div>

                <Form onSubmit={submit} className="login-form">
                    <Form.Group className="mb-3">
                        <Form.Label>6-Digit Verification Code</Form.Label>
                        <Form.Control
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            placeholder="000000"
                            value={data.code}
                            onChange={(e) => setData("code", e.target.value.replace(/\D/g, "").slice(0, 6))}
                            isInvalid={!!errors.code}
                            autoFocus
                            className="text-center font-monospace fs-5"
                            style={{ letterSpacing: "0.3em" }}
                        />
                        {errors.code && (
                            <Form.Control.Feedback type="invalid">
                                {errors.code}
                            </Form.Control.Feedback>
                        )}
                    </Form.Group>

                    <div className="d-grid gap-2">
                        <Button type="submit" variant="primary" disabled={processing || data.code.length < 6}>
                            {processing ? "Verifying..." : "Verify & Sign In"}
                        </Button>
                        <Button type="button" variant="outline-secondary" onClick={cancel} disabled={processing}>
                            Back to Login
                        </Button>
                    </div>
                </Form>
            </div>
        </GuestLayout>
    );
}
