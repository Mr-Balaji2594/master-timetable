import { useForm, Head, router } from "@inertiajs/react";
import { Button, Form } from "react-bootstrap";
import GuestLayout from "../../Layouts/Guest";

export default function TotpChallenge({ empId, employeeName }) {
    const { data, setData, post, processing, errors } = useForm({ code: "" });

    const submit = (e) => {
        e.preventDefault();
        post("/totp/challenge");
    };

    const cancel = () => {
        router.post("/totp/cancel");
    };

    return (
        <GuestLayout>
            <Head title="Two-Factor Verification - Master Timetable" />

            <div className="login-card">
                <div className="login-card-header">
                    <div className="login-logo">
                        <img
                            src="/images/favicon.png"
                            alt="Logo"
                            className="login-logo-img"
                        />
                    </div>
                    <h3>Two-Factor Verification</h3>
                    <p className="login-subtitle">
                        {employeeName ? `${employeeName} (${empId})` : empId}
                    </p>
                </div>

                <p className="text-muted small text-center mb-3">
                    Enter the 6-digit code from your authenticator app to continue.
                </p>

                <Form onSubmit={submit} className="login-form">
                    <Form.Group className="mb-3">
                        <Form.Label>Authenticator Code</Form.Label>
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
