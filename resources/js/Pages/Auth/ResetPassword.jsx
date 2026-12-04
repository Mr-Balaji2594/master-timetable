import { Head, Link, useForm } from "@inertiajs/react";
import { useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import GuestLayout from "../../Layouts/Guest";

export default function ResetPassword({ token, email }) {
    const { data, setData, post, processing, errors } = useForm({
        token: token || "",
        email: email || "",
        password: "",
        password_confirmation: "",
    });
    const [showPassword, setShowPassword] = useState(false);

    const submit = (e) => {
        e.preventDefault();
        post("/reset-password");
    };

    return (
        <GuestLayout>
            <Head title="Reset Password - Master Timetable" />

            <div className="login-card">
                <div className="login-card-header">
                    <div className="login-logo">
                        <img
                            src="/images/favicon.png"
                            alt="Master Timetable Logo"
                            className="login-logo-img"
                        />
                    </div>
                    <h3>Reset Password</h3>
                    <p className="login-subtitle">Choose a strong new password</p>
                </div>

                {(errors.email || errors.token) && (
                    <Alert
                        variant="danger"
                        className="py-2 mb-3 d-flex align-items-start gap-2"
                        style={{ borderRadius: "10px" }}
                    >
                        <i className="bi bi-exclamation-circle-fill fs-5"></i>
                        <div>{errors.email || errors.token}</div>
                    </Alert>
                )}

                <Form onSubmit={submit}>
                    <Form.Group className="mb-3">
                        <Form.Label>
                            <i className="bi bi-envelope me-1"></i> Email Address
                        </Form.Label>
                        <Form.Control
                            type="email"
                            value={data.email}
                            onChange={(e) => setData("email", e.target.value)}
                            required
                            autoComplete="email"
                            isInvalid={!!errors.email}
                        />
                    </Form.Group>

                    <Form.Group className="mb-3">
                        <Form.Label>
                            <i className="bi bi-lock me-1"></i> New Password
                        </Form.Label>
                        <div className="input-group">
                            <Form.Control
                                type={showPassword ? "text" : "password"}
                                value={data.password}
                                onChange={(e) =>
                                    setData("password", e.target.value)
                                }
                                required
                                placeholder="Enter new password"
                                autoComplete="new-password"
                                isInvalid={!!errors.password}
                            />
                            <Button
                                type="button"
                                variant="outline-secondary"
                                onClick={() => setShowPassword(!showPassword)}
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
                        {errors.password && (
                            <div className="invalid-feedback d-block">
                                {errors.password}
                            </div>
                        )}
                    </Form.Group>

                    <Form.Group className="mb-4">
                        <Form.Label>
                            <i className="bi bi-shield-check me-1"></i> Confirm Password
                        </Form.Label>
                        <Form.Control
                            type={showPassword ? "text" : "password"}
                            value={data.password_confirmation}
                            onChange={(e) =>
                                setData("password_confirmation", e.target.value)
                            }
                            required
                            placeholder="Confirm new password"
                            autoComplete="new-password"
                            isInvalid={!!errors.password_confirmation}
                        />
                    </Form.Group>

                    <Button
                        type="submit"
                        variant="primary"
                        className="w-100 login-btn"
                        disabled={processing}
                    >
                        {processing ? (
                            <>
                                <span className="spinner-border spinner-border-sm me-2"></span>
                                Resetting password...
                            </>
                        ) : (
                            <>
                                <i className="bi bi-check-lg me-2"></i>
                                Reset Password
                            </>
                        )}
                    </Button>
                </Form>

                <div className="login-footer">
                    <p className="mb-1">
                        <Link
                            href="/login"
                            className="text-decoration-none fw-semibold"
                        >
                            <i className="bi bi-arrow-left me-1"></i>Back to Sign In
                        </Link>
                    </p>
                </div>
            </div>
        </GuestLayout>
    );
}
