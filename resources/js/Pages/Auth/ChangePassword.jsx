import { Head, useForm, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Card, Button, Form, Row, Col, Badge } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

function FlashAlerts() {
    const { flash } = usePage().props;
    return (
        <>
            <FlashAlert message={flash?.success} />
            {flash?.error && (
                <div
                    className="alert alert-danger d-flex align-items-start gap-2 mb-4"
                    style={{ fontSize: "14px", borderRadius: "10px" }}
                >
                    <i className="bi bi-shield-exclamation fs-5 flex-shrink-0"></i>
                    <div>{flash.error.message || flash.error}</div>
                </div>
            )}
        </>
    );
}

function evaluateStrength(password) {
    let score = 0;
    if (!password) return { score: 0, label: "", color: "" };
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[A-Za-z]/.test(password) && /[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9\s]/.test(password)) score++;

    const levels = [
        { label: "Weak", color: "#dc2626", width: "25%" },
        { label: "Fair", color: "#f59e0b", width: "50%" },
        { label: "Good", color: "#10b981", width: "75%" },
        { label: "Strong", color: "#059669", width: "100%" },
    ];
    const level = levels[Math.min(score, 4) - 1] || levels[0];
    return { score, ...level };
}

const requirements = [
    {
        key: "length",
        label: "At least 8 characters",
        test: (v) => v.length >= 8,
    },
    {
        key: "letter",
        label: "At least one letter",
        test: (v) => /[A-Za-z]/.test(v),
    },
    {
        key: "number",
        label: "At least one number",
        test: (v) => /[0-9]/.test(v),
    },
    {
        key: "special",
        label: "At least one special character (!@#$%^&*)",
        test: (v) => /[^A-Za-z0-9\s]/.test(v),
    },
];

export default function ChangePassword() {
    const { data, setData, post, processing, errors } = useForm({
        current_password: "",
        new_password: "",
        new_password_confirmation: "",
    });
    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const { auth } = usePage().props;
    const mustChange = auth?.user?.must_change_password;

    const strength = useMemo(
        () => evaluateStrength(data.new_password),
        [data.new_password],
    );

    const checklist = useMemo(
        () =>
            requirements.map((req) => ({
                ...req,
                met: req.test(data.new_password),
            })),
        [data.new_password],
    );

    const metCount = useMemo(
        () => checklist.filter((item) => item.met).length,
        [checklist],
    );

    const hasConfirmation = data.new_password_confirmation.length > 0;
    const passwordsMatch =
        hasConfirmation && data.new_password === data.new_password_confirmation;

    const submit = (e) => {
        e.preventDefault();
        post("/change-password");
    };

    const passwordToggle = (shown, setShown, label) => (
        <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => setShown(!shown)}
            tabIndex={-1}
            aria-label={shown ? `Hide ${label}` : `Show ${label}`}
            title={shown ? `Hide ${label}` : `Show ${label}`}
        >
            <i className={`bi ${shown ? "bi-eye-slash" : "bi-eye"}`}></i>
        </button>
    );

    const securityTips = [
        {
            icon: "bi-shield-lock",
            title: "Use a unique password",
            text: "Avoid reusing passwords from personal email or external accounts.",
        },
        {
            icon: "bi-shuffle",
            title: "Mix character types",
            text: "Combine uppercase and lowercase letters, numbers, and symbols.",
        },
        {
            icon: "bi-person-x",
            title: "Avoid personal details",
            text: "Do not include your employee ID, name, birthday, or common words.",
        },
        {
            icon: "bi-eye-slash",
            title: "Keep credentials private",
            text: "Never share your password or leave your session unlocked on shared devices.",
        },
    ];

    return (
        <AuthenticatedLayout>
            <Head title="Change Password - Master Timetable" />
            <FlashAlerts />

            <div className="row justify-content-center">
                <div className="col-xl-10">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
                        <div>
                            <h4 className="mb-1 fw-bold d-flex align-items-center gap-2">
                                <i className="bi bi-shield-lock text-primary"></i>
                                Change Password
                            </h4>
                            <p className="text-muted mb-0" style={{ fontSize: "14px" }}>
                                Update your account password to keep your Master Timetable access secure.
                            </p>
                        </div>
                        {auth?.user?.emp_id && (
                            <Badge bg="light" text="dark" className="border px-3 py-2 fw-medium">
                                <i className="bi bi-person-badge me-1 text-primary"></i>
                                {auth.user.name ? `${auth.user.name} (${auth.user.emp_id})` : auth.user.emp_id}
                            </Badge>
                        )}
                    </div>

                    <Row className="g-4 align-items-start">
                        <Col lg={7}>
                            <Card className="h-100">
                                <Card.Body className="p-4">
                                    {mustChange && (
                                        <div
                                            className="alert alert-warning d-flex align-items-start gap-2 mb-4"
                                            style={{
                                                fontSize: "14px",
                                                borderRadius: "10px",
                                            }}
                                        >
                                            <i className="bi bi-shield-exclamation fs-5 flex-shrink-0"></i>
                                            <div>
                                                <div className="fw-semibold mb-1">
                                                    Password Change Required
                                                </div>
                                                For security, you must set a new strong
                                                password before continuing.
                                            </div>
                                        </div>
                                    )}

                                    <h5 className="mb-1 fw-semibold">Update Credentials</h5>
                                    <p className="text-muted mb-4" style={{ fontSize: "13px" }}>
                                        Enter your current password and choose a strong new password.
                                    </p>

                                    <Form onSubmit={submit}>
                                        <Form.Group className="mb-3">
                                            <Form.Label className="fw-medium">
                                                Current Password
                                            </Form.Label>
                                            <div className="input-group">
                                                <Form.Control
                                                    type={
                                                        showCurrent
                                                            ? "text"
                                                            : "password"
                                                    }
                                                    value={data.current_password}
                                                    onChange={(e) =>
                                                        setData(
                                                            "current_password",
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Enter current password"
                                                    required
                                                    autoComplete="current-password"
                                                    isInvalid={
                                                        !!errors.current_password
                                                    }
                                                />
                                                {passwordToggle(
                                                    showCurrent,
                                                    setShowCurrent,
                                                    "current password",
                                                )}
                                                <Form.Control.Feedback type="invalid">
                                                    {errors.current_password}
                                                </Form.Control.Feedback>
                                            </div>
                                        </Form.Group>

                                        <Form.Group className="mb-2">
                                            <Form.Label className="fw-medium">
                                                New Password
                                            </Form.Label>
                                            <div className="input-group">
                                                <Form.Control
                                                    type={showNew ? "text" : "password"}
                                                    value={data.new_password}
                                                    onChange={(e) =>
                                                        setData(
                                                            "new_password",
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Create a strong new password"
                                                    required
                                                    autoComplete="new-password"
                                                    isInvalid={!!errors.new_password}
                                                />
                                                {passwordToggle(
                                                    showNew,
                                                    setShowNew,
                                                    "new password",
                                                )}
                                                <Form.Control.Feedback type="invalid">
                                                    {errors.new_password}
                                                </Form.Control.Feedback>
                                            </div>
                                        </Form.Group>

                                        <div className="password-strength mb-3 p-3 rounded-3 border bg-light bg-opacity-50">
                                            <div className="d-flex justify-content-between align-items-center mb-2">
                                                <span className="password-strength-label">
                                                    Password strength
                                                </span>
                                                <span
                                                    className="password-strength-text"
                                                    style={{
                                                        color: data.new_password
                                                            ? strength.color
                                                            : "#64748b",
                                                    }}
                                                >
                                                    {data.new_password
                                                        ? `${strength.label} (${metCount}/${requirements.length})`
                                                        : `0/${requirements.length} requirements`}
                                                </span>
                                            </div>
                                            <div className="password-strength-bar mb-2">
                                                <div
                                                    className="password-strength-fill"
                                                    style={{
                                                        width: data.new_password
                                                            ? strength.width
                                                            : "0%",
                                                        background: strength.color || "#cbd5e1",
                                                    }}
                                                ></div>
                                            </div>
                                            <ul className="password-requirements mb-0">
                                                {checklist.map((req) => (
                                                    <li
                                                        key={req.key}
                                                        className={
                                                            req.met ? "met" : ""
                                                        }
                                                    >
                                                        <i
                                                            className={`bi ${
                                                                req.met
                                                                    ? "bi-check-circle-fill text-success"
                                                                    : "bi-circle text-muted"
                                                            } me-2`}
                                                        ></i>
                                                        {req.label}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>

                                        <Form.Group className="mb-4">
                                            <Form.Label className="fw-medium">
                                                Confirm New Password
                                            </Form.Label>
                                            <div className="input-group">
                                                <Form.Control
                                                    type={
                                                        showConfirm
                                                            ? "text"
                                                            : "password"
                                                    }
                                                    value={
                                                        data.new_password_confirmation
                                                    }
                                                    onChange={(e) =>
                                                        setData(
                                                            "new_password_confirmation",
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Re-enter new password"
                                                    required
                                                    autoComplete="new-password"
                                                    isInvalid={
                                                        !!errors.new_password_confirmation ||
                                                        (hasConfirmation && !passwordsMatch)
                                                    }
                                                    isValid={passwordsMatch && !errors.new_password_confirmation}
                                                />
                                                {passwordToggle(
                                                    showConfirm,
                                                    setShowConfirm,
                                                    "confirm password",
                                                )}
                                                <Form.Control.Feedback type="invalid">
                                                    {errors.new_password_confirmation ||
                                                        (hasConfirmation && !passwordsMatch
                                                            ? "Passwords do not match."
                                                            : "")}
                                                </Form.Control.Feedback>
                                            </div>
                                            {hasConfirmation && (
                                                <div
                                                    className={`d-flex align-items-center gap-1 mt-2 small fw-medium ${
                                                        passwordsMatch
                                                            ? "text-success"
                                                            : "text-danger"
                                                    }`}
                                                >
                                                    <i
                                                        className={`bi ${
                                                            passwordsMatch
                                                                ? "bi-check-circle-fill"
                                                                : "bi-exclamation-circle-fill"
                                                        }`}
                                                    ></i>
                                                    <span>
                                                        {passwordsMatch
                                                            ? "Passwords match"
                                                            : "Passwords do not match"}
                                                    </span>
                                                </div>
                                            )}
                                        </Form.Group>

                                        <Button
                                            type="submit"
                                            variant="primary"
                                            disabled={processing}
                                            className="px-4"
                                            title="Change Password (Ctrl+S)"
                                        >
                                            <i className="bi bi-key me-2"></i>
                                            {processing ? "Updating..." : "Change Password"}
                                        </Button>
                                    </Form>
                                </Card.Body>
                            </Card>
                        </Col>

                        <Col lg={5}>
                            <Card className="border-0 shadow-sm">
                                <Card.Body className="p-4">
                                    <div className="d-flex align-items-center gap-2 mb-3">
                                        <div
                                            className="d-inline-flex align-items-center justify-content-center rounded-3 bg-primary bg-opacity-10 text-primary"
                                            style={{ width: "38px", height: "38px" }}
                                        >
                                            <i className="bi bi-shield-check fs-5"></i>
                                        </div>
                                        <div>
                                            <h6 className="mb-0 fw-semibold">
                                                Password Security Tips
                                            </h6>
                                            <span className="text-muted" style={{ fontSize: "12px" }}>
                                                Best practices for account protection
                                            </span>
                                        </div>
                                    </div>

                                    <div className="d-flex flex-column gap-3">
                                        {securityTips.map((tip) => (
                                            <div
                                                key={tip.title}
                                                className="d-flex align-items-start gap-3 p-2 rounded-3 bg-light bg-opacity-50"
                                            >
                                                <i className={`bi ${tip.icon} text-primary mt-1`}></i>
                                                <div>
                                                    <div className="fw-semibold" style={{ fontSize: "13px" }}>
                                                        {tip.title}
                                                    </div>
                                                    <div className="text-muted" style={{ fontSize: "12.5px" }}>
                                                        {tip.text}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </Card.Body>
                            </Card>
                        </Col>
                    </Row>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
