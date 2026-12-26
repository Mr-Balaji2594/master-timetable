import { Head, Link, useForm, usePage } from "@inertiajs/react";
import { useEffect, useState } from "react";
import { Alert, Badge, Button, Form } from "react-bootstrap";
import GuestLayout from "../../Layouts/Guest";

export default function ForgotPassword() {
    const { flash } = usePage().props;
    const [step, setStep] = useState("request"); // 'request' | 'verify'
    const [showPassword, setShowPassword] = useState(false);
    const [resendCooldown, setResendCooldown] = useState(0);

    useEffect(() => {
        if (resendCooldown <= 0) return;
        const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
        return () => clearTimeout(timer);
    }, [resendCooldown]);

    const requestForm = useForm({
        email: "",
    });

    const resetForm = useForm({
        email: "",
        otp: "",
        password: "",
        password_confirmation: "",
    });

    const pwd = resetForm.data.password || "";
    const pwdChecks = [
        { label: "8+ chars", ok: pwd.length >= 8 },
        { label: "Letter", ok: /[A-Za-z]/.test(pwd) },
        { label: "Number", ok: /\d/.test(pwd) },
        { label: "Special", ok: /[^A-Za-z0-9]/.test(pwd) },
    ];
    const pwdMatch =
        resetForm.data.password_confirmation.length > 0 &&
        pwd === resetForm.data.password_confirmation;

    const submitOtpRequest = (e) => {
        e.preventDefault();
        requestForm.post("/forgot-password", {
            onSuccess: () => {
                resetForm.setData("email", requestForm.data.email);
                setResendCooldown(30);
                setStep("verify");
            },
        });
    };

    const resendOtp = () => {
        if (resendCooldown > 0) return;
        requestForm.post("/forgot-password", {
            onSuccess: () => setResendCooldown(30),
        });
    };

    const submitOtpReset = (e) => {
        e.preventDefault();
        resetForm.post("/forgot-password/reset");
    };

    return (
        <GuestLayout>
            <Head title="Reset Password via Email OTP - Master Timetable" />

            <div className="login-card">
                <div className="login-card-header">
                    <div className="login-logo">
                        <img
                            src="/images/favicon.png"
                            alt="Master Timetable Logo"
                            className="login-logo-img"
                        />
                    </div>
                    <h3>
                        {step === "request"
                            ? "Reset Password"
                            : "Verify Email OTP"}
                    </h3>
                    <p className="login-subtitle mb-2">
                        {step === "request"
                            ? "Enter your registered email to receive a 6-digit OTP"
                            : `Enter the 6-digit OTP sent to ${resetForm.data.email}`}
                    </p>
                    <div className="d-flex justify-content-center align-items-center gap-2 small">
                        <Badge bg={step === "request" ? "primary" : "success"}>
                            {step === "verify" ? "✓ " : ""}1. Registered Email
                        </Badge>
                        <i className="bi bi-arrow-right text-muted"></i>
                        <Badge bg={step === "verify" ? "primary" : "secondary"}>
                            2. OTP &amp; New Password
                        </Badge>
                    </div>
                </div>

                {flash?.success && (
                    <Alert
                        variant="success"
                        className="py-2 mb-3 d-flex align-items-start gap-2"
                        style={{ borderRadius: "10px", fontSize: "14px" }}
                    >
                        <i className="bi bi-check-circle-fill fs-5"></i>
                        <div>{flash.success.message || flash.success}</div>
                    </Alert>
                )}

                {(flash?.error ||
                    requestForm.errors.email ||
                    resetForm.errors.email ||
                    resetForm.errors.otp) && (
                    <Alert
                        variant="danger"
                        className="py-2 mb-3 d-flex align-items-start gap-2"
                        style={{ borderRadius: "10px", fontSize: "14px" }}
                    >
                        <i className="bi bi-exclamation-circle-fill fs-5"></i>
                        <div>
                            {requestForm.errors.email ||
                                resetForm.errors.email ||
                                resetForm.errors.otp ||
                                flash?.error}
                        </div>
                    </Alert>
                )}

                {step === "request" ? (
                    <Form onSubmit={submitOtpRequest}>
                        <Form.Group className="mb-4">
                            <Form.Label>
                                <i className="bi bi-envelope me-1"></i> Email
                                Address
                            </Form.Label>
                            <div className="input-group">
                                <span className="input-group-text">
                                    <i className="bi bi-at"></i>
                                </span>
                                <Form.Control
                                    type="email"
                                    name="email"
                                    value={requestForm.data.email}
                                    onChange={(e) =>
                                        requestForm.setData(
                                            "email",
                                            e.target.value,
                                        )
                                    }
                                    required
                                    placeholder="you@institution.edu"
                                    autoComplete="email"
                                    isInvalid={!!requestForm.errors.email}
                                />
                            </div>
                        </Form.Group>

                        <Button
                            type="submit"
                            variant="primary"
                            className="w-100 login-btn"
                            disabled={requestForm.processing}
                        >
                            {requestForm.processing ? (
                                <>
                                    <span className="spinner-border spinner-border-sm me-2"></span>
                                    Sending OTP...
                                </>
                            ) : (
                                <>
                                    <i className="bi bi-send me-2"></i>
                                    Send Email OTP
                                </>
                            )}
                        </Button>
                    </Form>
                ) : (
                    <Form onSubmit={submitOtpReset}>
                        <Form.Group className="mb-3">
                            <Form.Label>
                                <i className="bi bi-shield-lock me-1"></i>{" "}
                                6-Digit Email OTP
                            </Form.Label>
                            <Form.Control
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                pattern="\d{6}"
                                value={resetForm.data.otp}
                                onChange={(e) =>
                                    resetForm.setData(
                                        "otp",
                                        e.target.value.replace(/\D/g, "").slice(0, 6),
                                    )
                                }
                                required
                                placeholder="Enter 6-digit OTP"
                                autoComplete="one-time-code"
                                isInvalid={!!resetForm.errors.otp}
                                style={{
                                    letterSpacing: "4px",
                                    fontWeight: 700,
                                    textAlign: "center",
                                }}
                            />
                        </Form.Group>

                        <Form.Group className="mb-3">
                            <Form.Label>
                                <i className="bi bi-lock me-1"></i> New Password
                            </Form.Label>
                            <div className="input-group">
                                <Form.Control
                                    type={showPassword ? "text" : "password"}
                                    value={resetForm.data.password}
                                    onChange={(e) =>
                                        resetForm.setData(
                                            "password",
                                            e.target.value,
                                        )
                                    }
                                    required
                                    placeholder="Enter new password"
                                    autoComplete="new-password"
                                    isInvalid={!!resetForm.errors.password}
                                />
                                <Button
                                    type="button"
                                    variant="outline-secondary"
                                    onClick={() =>
                                        setShowPassword(!showPassword)
                                    }
                                    tabIndex={-1}
                                    aria-label={
                                        showPassword
                                            ? "Hide password"
                                            : "Show password"
                                    }
                                >
                                    <i
                                        className={`bi bi-eye${showPassword ? "-slash" : ""}`}
                                    ></i>
                                </Button>
                            </div>
                            {resetForm.errors.password && (
                                <div className="invalid-feedback d-block">
                                    {resetForm.errors.password}
                                </div>
                            )}
                            <div className="d-flex flex-wrap gap-2 mt-2">
                                {pwdChecks.map((c) => (
                                    <span
                                        key={c.label}
                                        className={`small ${c.ok ? "text-success fw-semibold" : "text-muted"}`}
                                    >
                                        <i
                                            className={`bi ${c.ok ? "bi-check-circle-fill" : "bi-circle"} me-1`}
                                        ></i>
                                        {c.label}
                                    </span>
                                ))}
                            </div>
                        </Form.Group>

                        <Form.Group className="mb-4">
                            <Form.Label>
                                <i className="bi bi-shield-check me-1"></i>{" "}
                                Confirm Password
                            </Form.Label>
                            <Form.Control
                                type={showPassword ? "text" : "password"}
                                value={resetForm.data.password_confirmation}
                                onChange={(e) =>
                                    resetForm.setData(
                                        "password_confirmation",
                                        e.target.value,
                                    )
                                }
                                required
                                placeholder="Confirm new password"
                                autoComplete="new-password"
                                isInvalid={
                                    !!resetForm.errors.password_confirmation ||
                                    (resetForm.data.password_confirmation.length > 0 && !pwdMatch)
                                }
                            />
                            {resetForm.errors.password_confirmation && (
                                <div className="invalid-feedback d-block">
                                    {resetForm.errors.password_confirmation}
                                </div>
                            )}
                            {resetForm.data.password_confirmation.length > 0 && (
                                <div className={`small mt-1 ${pwdMatch ? "text-success" : "text-danger"}`}>
                                    <i className={`bi ${pwdMatch ? "bi-check-circle-fill" : "bi-x-circle"} me-1`}></i>
                                    {pwdMatch ? "Passwords match" : "Passwords do not match"}
                                </div>
                            )}
                        </Form.Group>

                        <Button
                            type="submit"
                            variant="primary"
                            className="w-100 login-btn mb-2"
                            disabled={resetForm.processing}
                        >
                            {resetForm.processing ? (
                                <>
                                    <span className="spinner-border spinner-border-sm me-2"></span>
                                    Resetting password...
                                </>
                            ) : (
                                <>
                                    <i className="bi bi-check-lg me-2"></i>
                                    Verify OTP &amp; Reset Password
                                </>
                            )}
                        </Button>

                        <div className="d-flex justify-content-between align-items-center small pt-1">
                            <button
                                type="button"
                                className="btn btn-link btn-sm p-0 text-decoration-none"
                                onClick={resendOtp}
                                disabled={requestForm.processing || resendCooldown > 0}
                            >
                                {resendCooldown > 0
                                    ? `Resend OTP (${resendCooldown}s)`
                                    : "Resend OTP"}
                            </button>
                            <span className="text-muted">Valid for 10 mins</span>
                            <button
                                type="button"
                                className="btn btn-link btn-sm p-0 text-decoration-none text-muted"
                                onClick={() => {
                                    requestForm.clearErrors();
                                    resetForm.clearErrors();
                                    setStep("request");
                                }}
                            >
                                Change email
                            </button>
                        </div>
                    </Form>
                )}

                <div className="login-footer">
                    <p className="mb-1">
                        <Link
                            href="/login"
                            className="text-decoration-none fw-semibold"
                        >
                            <i className="bi bi-arrow-left me-1"></i>Back to
                            Sign In
                        </Link>
                    </p>
                </div>
            </div>
        </GuestLayout>
    );
}
