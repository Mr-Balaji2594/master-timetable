import { Head, Link, router, useForm, usePage } from "@inertiajs/react";
import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import {
    Alert,
    Badge,
    Button,
    Card,
    Col,
    Form,
    Modal,
    Nav,
    ProgressBar,
    Row,
    Spinner,
} from "react-bootstrap";
import { pdf } from "@react-pdf/renderer";
import CVTemplate from "../../Components/CVTemplate";
import FlashAlert from "../../Components/FlashAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";
import Swal from "sweetalert2";
import { profilePhotoUrl } from "../../Helpers/profilePhoto";
import TotpQrCode from "../../Components/TotpQrCode";

function getInitials(name) {
    const parts = String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return "ST";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function roleBadgeBg(role) {
    const r = String(role || "").toLowerCase();
    if (r === "admin") return "danger";
    if (r === "principal") return "warning";
    if (r === "hod") return "info";
    return "primary";
}

function emptyQualification() {
    return { degree: "", institution: "", year: "" };
}
function emptyExperience() {
    return { title: "", organization: "", from: "", to: "", description: "" };
}
function emptyPublication() {
    return { title: "", journal: "", year: "", url: "" };
}

function ArrayEditor({ title, icon, items, setItems, factory, fields, emptyText }) {
    const update = (index, key, value) => {
        setItems((prev) =>
            prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
        );
    };
    const remove = (index) =>
        setItems((prev) => prev.filter((_, i) => i !== index));
    const add = () => setItems((prev) => [...prev, factory()]);

    return (
        <Card className="mb-3 border shadow-none">
            <Card.Header className="bg-light d-flex justify-content-between align-items-center py-2">
                <span className="fw-semibold">
                    {icon && <i className={`bi bi-${icon} me-2 text-primary`}></i>}
                    {title}
                    <Badge bg="secondary" pill className="ms-2">
                        {items.length}
                    </Badge>
                </span>
                <Button size="sm" variant="outline-primary" onClick={add}>
                    <i className="bi bi-plus-lg me-1"></i>Add
                </Button>
            </Card.Header>
            <Card.Body>
                {items.length === 0 && (
                    <div className="text-muted small py-2 text-center">
                        {emptyText || "No entries added yet. Click Add to create one."}
                    </div>
                )}
                {items.map((row, index) => (
                    <div
                        key={index}
                        className="border rounded p-3 mb-2 bg-white position-relative"
                    >
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-muted small fw-semibold">
                                #{index + 1}
                            </span>
                            <Button
                                size="sm"
                                variant="outline-danger"
                                onClick={() => remove(index)}
                                title="Remove"
                            >
                                <i className="bi bi-trash"></i>
                            </Button>
                        </div>
                        <Row className="g-2">
                            {fields.map((field) => (
                                <Col md={field.col || 12} key={field.key}>
                                    <Form.Label className="small text-muted mb-1">
                                        {field.label}
                                    </Form.Label>
                                    <Form.Control
                                        size="sm"
                                        as={field.textarea ? "textarea" : "input"}
                                        rows={field.textarea ? 2 : undefined}
                                        placeholder={field.placeholder || field.label}
                                        value={row[field.key] || ""}
                                        onChange={(e) =>
                                            update(index, field.key, e.target.value)
                                        }
                                    />
                                </Col>
                            ))}
                        </Row>
                    </div>
                ))}
            </Card.Body>
        </Card>
    );
}

export default function Show({ profile, canEdit, totpConfigured = false }) {
    const { settings, flash, auth } = usePage().props;
    const institution = settings?.institution_name || "Master Timetable";
    const isSelf = profile?.emp_id === auth?.user?.emp_id;

    const [downloading, setDownloading] = useState(false);
    const [activeTab, setActiveTab] = useState("basic");
    const [photoPreview, setPhotoPreview] = useState(null);
    const [showTotpModal, setShowTotpModal] = useState(false);
    const [totpSetupData, setTotpSetupData] = useState({ secret: "", otpauthUri: "" });
    const [totpLoading, setTotpLoading] = useState(false);
    const [totpCopied, setTotpCopied] = useState(false);
    const totpForm = useForm({ code: "" });

    const openTotpSetup = async () => {
        setTotpLoading(true);
        try {
            const res = await axios.post("/profile/totp/prepare");
            setTotpSetupData({
                secret: res.data.secret || "",
                otpauthUri: res.data.otpauthUri || "",
            });
            totpForm.reset();
            totpForm.clearErrors();
            setShowTotpModal(true);
        } finally {
            setTotpLoading(false);
        }
    };

    const submitTotpEnable = (e) => {
        e.preventDefault();
        totpForm.post("/profile/totp/enable", {
            preserveScroll: true,
            onSuccess: () => {
                setShowTotpModal(false);
                totpForm.reset();
            },
        });
    };

    const handleDisableTotp = () => {
        Swal.fire({
            title: "Turn off Two-Factor Authentication?",
            text: "Enter your current password to confirm disabling 2FA.",
            icon: "warning",
            input: "password",
            inputPlaceholder: "Current password",
            inputAttributes: { autocomplete: "current-password", autocapitalize: "off" },
            showCancelButton: true,
            confirmButtonColor: "#dc3545",
            confirmButtonText: "Disable TOTP",
            inputValidator: (value) => {
                if (!value) {
                    return "Please enter your current password.";
                }
                return null;
            },
        }).then((r) => {
            if (r.isConfirmed && r.value) {
                router.post(
                    "/profile/totp/disable",
                    { current_password: r.value },
                    { preserveScroll: true },
                );
            }
        });
    };

    const copyTotpSecret = async () => {
        try {
            await navigator.clipboard.writeText(totpSetupData.secret);
            setTotpCopied(true);
            setTimeout(() => setTotpCopied(false), 2000);
        } catch {
            // Clipboard API may be unavailable in non-HTTPS contexts.
        }
    };

    const form = useForm({
        name: profile?.name || "",
        email: profile?.email || "",
        phone: profile?.phone || "",
        bio: profile?.bio || "",
        research_interests: profile?.research_interests || "",
        skills: profile?.skills || "",
        qualifications: profile?.qualifications || [],
        experience: profile?.experience || [],
        publications: profile?.publications || [],
        photo: null,
    });

    const [qualifications, setQualifications] = useState(
        form.data.qualifications || [],
    );
    const [experience, setExperience] = useState(form.data.experience || []);
    const [publications, setPublications] = useState(
        form.data.publications || [],
    );

    useEffect(() => {
        return () => {
            if (photoPreview) URL.revokeObjectURL(photoPreview);
        };
    }, [photoPreview]);

    const handlePhotoChange = (file) => {
        if (photoPreview) URL.revokeObjectURL(photoPreview);
        form.setData("photo", file || null);
        setPhotoPreview(file ? URL.createObjectURL(file) : null);
    };

    const skillTags = useMemo(
        () =>
            (form.data.skills || "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
        [form.data.skills],
    );

    const completion = useMemo(() => {
        const checks = [
            Boolean(form.data.name?.trim()),
            Boolean(form.data.email?.trim()),
            Boolean(form.data.phone?.trim()),
            Boolean(profile?.photo_path || photoPreview),
            Boolean(form.data.bio?.trim()),
            skillTags.length > 0,
            qualifications.length > 0,
            experience.length > 0,
        ];
        const done = checks.filter(Boolean).length;
        return Math.round((done / checks.length) * 100);
    }, [form.data, profile?.photo_path, photoPreview, skillTags.length, qualifications.length, experience.length]);

    const submit = (e) => {
        e.preventDefault();
        form.transform((data) => ({
            ...data,
            qualifications,
            experience,
            publications,
        }));
        form.put(isSelf ? "/profile" : `/profile/${profile.emp_id}`, {
            forceFormData: true,
            preserveScroll: true,
        });
    };

    const downloadCV = async () => {
        setDownloading(true);
        try {
            const blob = await pdf(
                <CVTemplate
                    profile={{
                        ...profile,
                        ...form.data,
                        qualifications,
                        experience,
                        publications,
                    }}
                    institutionName={institution}
                />,
            ).toBlob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `${profile?.name || "cv"}.pdf`;
            link.click();
            URL.revokeObjectURL(url);
        } finally {
            setDownloading(false);
        }
    };

    const [photoError, setPhotoError] = useState(false);
    const avatarSrc =
        photoPreview ||
        (profile?.photo_path ? profilePhotoUrl(profile.photo_path) : null);

    useEffect(() => {
        setPhotoError(false);
    }, [avatarSrc]);

    const displayName = form.data.name || profile?.name || "Staff";
    const initials = useMemo(() => getInitials(displayName), [displayName]);
    const isActive = profile?.is_active !== false;

    const hasReadOnlyDetails = Boolean(
        profile?.bio ||
            profile?.research_interests ||
            (Array.isArray(profile?.qualifications) && profile.qualifications.length > 0) ||
            (Array.isArray(profile?.experience) && profile.experience.length > 0) ||
            (Array.isArray(profile?.publications) && profile.publications.length > 0),
    );

    return (
        <AuthenticatedLayout>
            <Head title={`Profile - ${profile?.name || "Staff"}`} />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Card className="mb-3">
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 pb-3 mb-3 border-bottom">
                        <div className="d-flex align-items-start gap-3">
                            <div
                                className="rounded-3 bg-primary-subtle text-primary d-flex align-items-center justify-content-center flex-shrink-0"
                                style={{ width: 44, height: 44 }}
                            >
                                <i className="bi bi-person-badge fs-5"></i>
                            </div>
                            <div>
                                <div className="d-flex flex-wrap align-items-center gap-2">
                                    <h5 className="mb-0">
                                        {isSelf ? "My Profile" : profile?.name || "Staff Profile"}
                                    </h5>
                                    <Badge
                                        bg={isActive ? "success-subtle" : "secondary-subtle"}
                                        text={isActive ? "success" : "secondary"}
                                    >
                                        <i className={`bi bi-${isActive ? "check-circle" : "pause-circle"} me-1`}></i>
                                        {isActive ? "Active" : "Inactive"}
                                    </Badge>
                                    {canEdit && form.isDirty && (
                                        <Badge bg="warning-subtle" text="warning-emphasis">
                                            <i className="bi bi-dot"></i>Unsaved changes
                                        </Badge>
                                    )}
                                </div>
                                <small className="text-muted">
                                    {profile?.designation || "Staff"}
                                    {profile?.department?.name ? ` • ${profile.department.name}` : ""}
                                    {" • Manage personal details, academic credentials, and downloadable CV."}
                                </small>
                            </div>
                        </div>

                        <div className="d-flex flex-wrap gap-2">
                            <Button
                                variant="outline-primary"
                                onClick={downloadCV}
                                disabled={downloading}
                            >
                                {downloading ? (
                                    <Spinner
                                        animation="border"
                                        size="sm"
                                        className="me-1"
                                    />
                                ) : (
                                    <i className="bi bi-file-earmark-pdf me-1"></i>
                                )}
                                Download CV
                            </Button>
                            {canEdit && (
                                <Button
                                    type="submit"
                                    form="profile-form"
                                    disabled={form.processing}
                                    title="Save Profile (Ctrl+S)"
                                >
                                    {form.processing ? (
                                        <Spinner
                                            animation="border"
                                            size="sm"
                                            className="me-1"
                                        />
                                    ) : (
                                        <i className="bi bi-check2-circle me-1"></i>
                                    )}
                                    Save Profile
                                </Button>
                            )}
                        </div>
                    </div>

                    <Row className="g-4">
                        <Col lg={4}>
                            <Card className="border shadow-none bg-light mb-3">
                                <Card.Body className="text-center">
                                    <div className="position-relative d-inline-block mb-3">
                                        {avatarSrc && !photoError ? (
                                            <img
                                                src={avatarSrc}
                                                alt={displayName}
                                                onError={() => setPhotoError(true)}
                                                style={{
                                                    width: 124,
                                                    height: 124,
                                                    objectFit: "cover",
                                                    borderRadius: "50%",
                                                    border: "3px solid #fff",
                                                    boxShadow:
                                                        "0 2px 10px rgba(15, 23, 42, 0.14)",
                                                }}
                                            />
                                        ) : (
                                            <div
                                                className="bg-primary text-white d-flex align-items-center justify-content-center mx-auto fw-bold fs-2"
                                                style={{
                                                    width: 124,
                                                    height: 124,
                                                    borderRadius: "50%",
                                                    border: "3px solid #fff",
                                                    boxShadow:
                                                        "0 2px 10px rgba(15, 23, 42, 0.14)",
                                                }}
                                            >
                                                {initials}
                                            </div>
                                        )}
                                    </div>

                                    <h5 className="mb-1">{displayName}</h5>
                                    <div className="text-muted small mb-2">
                                        {profile?.designation || "Staff Member"}
                                    </div>
                                    <div className="d-flex flex-wrap justify-content-center gap-1 mb-3">
                                        {profile?.role && (
                                            <Badge bg={roleBadgeBg(profile.role)} className="text-uppercase">
                                                {profile.role}
                                            </Badge>
                                        )}
                                        {profile?.emp_id && (
                                            <Badge bg="secondary">
                                                <i className="bi bi-hash me-1"></i>
                                                {profile.emp_id}
                                            </Badge>
                                        )}
                                        <Badge
                                            bg={isActive ? "success-subtle" : "secondary-subtle"}
                                            text={isActive ? "success" : "secondary"}
                                        >
                                            {isActive ? "Active" : "Inactive"}
                                        </Badge>
                                    </div>

                                    <div className="text-start small border-top pt-3 mb-3">
                                        <div className="d-flex justify-content-between mb-1">
                                            <span className="text-muted">
                                                Profile completeness
                                            </span>
                                            <span className="fw-semibold">
                                                {completion}%
                                            </span>
                                        </div>
                                        <ProgressBar
                                            now={completion}
                                            variant={
                                                completion >= 80
                                                    ? "success"
                                                    : completion >= 50
                                                      ? "primary"
                                                      : "warning"
                                            }
                                            style={{ height: 6 }}
                                        />
                                    </div>

                                    <div className="text-start small text-muted d-flex flex-column gap-2 border-top pt-3">
                                        {form.data.email && (
                                            <div className="text-truncate" title={form.data.email}>
                                                <i className="bi bi-envelope me-2 text-primary"></i>
                                                {form.data.email}
                                            </div>
                                        )}
                                        {form.data.phone && (
                                            <div>
                                                <i className="bi bi-telephone me-2 text-primary"></i>
                                                {form.data.phone}
                                            </div>
                                        )}
                                        {profile?.department?.name && (
                                            <div>
                                                <i className="bi bi-building me-2 text-primary"></i>
                                                {profile.department.name}
                                            </div>
                                        )}
                                    </div>

                                    <Row className="g-2 mt-3 pt-3 border-top text-center">
                                        <Col xs={4}>
                                            <div
                                                className={`bg-white rounded p-2 border ${canEdit ? "cursor-pointer" : ""}`}
                                                style={canEdit ? { cursor: "pointer" } : undefined}
                                                onClick={() => canEdit && setActiveTab("academic")}
                                                title={canEdit ? "View Qualifications" : undefined}
                                            >
                                                <div className="fw-bold text-primary">
                                                    {qualifications.length}
                                                </div>
                                                <div
                                                    className="text-muted"
                                                    style={{ fontSize: "11px" }}
                                                >
                                                    Degrees
                                                </div>
                                            </div>
                                        </Col>
                                        <Col xs={4}>
                                            <div
                                                className="bg-white rounded p-2 border"
                                                style={canEdit ? { cursor: "pointer" } : undefined}
                                                onClick={() => canEdit && setActiveTab("experience")}
                                                title={canEdit ? "View Experience" : undefined}
                                            >
                                                <div className="fw-bold text-primary">
                                                    {experience.length}
                                                </div>
                                                <div
                                                    className="text-muted"
                                                    style={{ fontSize: "11px" }}
                                                >
                                                    Experience
                                                </div>
                                            </div>
                                        </Col>
                                        <Col xs={4}>
                                            <div
                                                className="bg-white rounded p-2 border"
                                                style={canEdit ? { cursor: "pointer" } : undefined}
                                                onClick={() => canEdit && setActiveTab("publications")}
                                                title={canEdit ? "View Publications" : undefined}
                                            >
                                                <div className="fw-bold text-primary">
                                                    {publications.length}
                                                </div>
                                                <div
                                                    className="text-muted"
                                                    style={{ fontSize: "11px" }}
                                                >
                                                    Papers
                                                </div>
                                            </div>
                                        </Col>
                                    </Row>

                                    {skillTags.length > 0 && (
                                        <div className="text-start mt-3 pt-3 border-top">
                                            <div className="text-muted small fw-semibold mb-2">
                                                Skills
                                            </div>
                                            <div className="d-flex flex-wrap gap-1">
                                                {skillTags.map((tag, i) => (
                                                    <Badge
                                                        key={i}
                                                        bg="white"
                                                        text="dark"
                                                        className="border fw-normal"
                                                    >
                                                        {tag}
                                                    </Badge>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </Card.Body>
                            </Card>

                            {isSelf && (
                                <Card className="border shadow-none">
                                    <Card.Header className="bg-light py-2 fw-semibold small">
                                        <i className="bi bi-lightning-charge me-1 text-primary"></i>
                                        Quick Actions
                                    </Card.Header>
                                    <Card.Body className="d-grid gap-2 p-2">
                                        <Link
                                            href="/timetable"
                                            className="btn btn-sm btn-outline-secondary text-start d-flex align-items-center justify-content-between"
                                        >
                                            <span>
                                                <i className="bi bi-calendar3 me-2 text-primary"></i>
                                                My Timetable
                                            </span>
                                            <i className="bi bi-chevron-right small"></i>
                                        </Link>
                                        <Link
                                            href="/leave"
                                            className="btn btn-sm btn-outline-secondary text-start d-flex align-items-center justify-content-between"
                                        >
                                            <span>
                                                <i className="bi bi-calendar-check me-2 text-primary"></i>
                                                Leave Requests
                                            </span>
                                            <i className="bi bi-chevron-right small"></i>
                                        </Link>
                                        <Link
                                            href="/change-password"
                                            className="btn btn-sm btn-outline-secondary text-start d-flex align-items-center justify-content-between"
                                        >
                                            <span>
                                                <i className="bi bi-shield-lock me-2 text-primary"></i>
                                                Change Password
                                            </span>
                                            <i className="bi bi-chevron-right small"></i>
                                        </Link>
                                    </Card.Body>
                                </Card>
                            )}

                            {isSelf && settings?.totp_enabled && (
                                <Card className="border shadow-none mt-3">
                                    <Card.Header className="bg-light py-2 fw-semibold small d-flex justify-content-between align-items-center">
                                        <span>
                                            <i className="bi bi-shield-check me-1 text-primary"></i>
                                            Two-Factor Auth (TOTP)
                                        </span>
                                        <Badge bg={totpConfigured ? "success" : "secondary"}>
                                            {totpConfigured ? "On" : "Off"}
                                        </Badge>
                                    </Card.Header>
                                    <Card.Body className="p-2">
                                        <p className="text-muted small mb-2">
                                            {totpConfigured
                                                ? "Your account asks for a 6-digit authenticator code on login."
                                                : "Optional: protect your account with a 6-digit authenticator app code."}
                                        </p>
                                        {totpConfigured ? (
                                            <Button
                                                size="sm"
                                                variant="outline-danger"
                                                className="w-100"
                                                onClick={handleDisableTotp}
                                            >
                                                <i className="bi bi-shield-x me-1"></i>
                                                Turn Off TOTP
                                            </Button>
                                        ) : (
                                            <Button
                                                size="sm"
                                                variant="outline-primary"
                                                className="w-100"
                                                onClick={openTotpSetup}
                                                disabled={totpLoading}
                                            >
                                                {totpLoading ? (
                                                    <>
                                                        <Spinner animation="border" size="sm" className="me-1" />
                                                        Preparing...
                                                    </>
                                                ) : (
                                                    <>
                                                        <i className="bi bi-shield-plus me-1"></i>
                                                        Turn On TOTP
                                                    </>
                                                )}
                                            </Button>
                                        )}
                                    </Card.Body>
                                </Card>
                            )}
                        </Col>

                        <Col lg={8}>
                            {canEdit ? (
                                <Form id="profile-form" onSubmit={submit}>
                                    <Nav
                                        variant="pills"
                                        className="settings-nav flex-row flex-wrap mb-3 pb-2 border-bottom"
                                    >
                                        <Nav.Item>
                                            <Nav.Link
                                                active={activeTab === "basic"}
                                                onClick={() => setActiveTab("basic")}
                                                role="button"
                                            >
                                                <i className="bi bi-person-vcard me-1"></i>
                                                Basic & Bio
                                            </Nav.Link>
                                        </Nav.Item>
                                        <Nav.Item>
                                            <Nav.Link
                                                active={activeTab === "academic"}
                                                onClick={() =>
                                                    setActiveTab("academic")
                                                }
                                                role="button"
                                            >
                                                <i className="bi bi-mortarboard me-1"></i>
                                                Qualifications ({qualifications.length})
                                            </Nav.Link>
                                        </Nav.Item>
                                        <Nav.Item>
                                            <Nav.Link
                                                active={activeTab === "experience"}
                                                onClick={() =>
                                                    setActiveTab("experience")
                                                }
                                                role="button"
                                            >
                                                <i className="bi bi-briefcase me-1"></i>
                                                Experience ({experience.length})
                                            </Nav.Link>
                                        </Nav.Item>
                                        <Nav.Item>
                                            <Nav.Link
                                                active={activeTab === "publications"}
                                                onClick={() =>
                                                    setActiveTab("publications")
                                                }
                                                role="button"
                                            >
                                                <i className="bi bi-journal-text me-1"></i>
                                                Publications ({publications.length})
                                            </Nav.Link>
                                        </Nav.Item>
                                    </Nav>

                                    <div
                                        className={
                                            activeTab === "basic" ? "" : "d-none"
                                        }
                                    >
                                        <Row className="g-3">
                                            <Col md={6}>
                                                <Form.Group>
                                                    <Form.Label className="fw-semibold">
                                                        Name
                                                    </Form.Label>
                                                    <Form.Control
                                                        value={form.data.name}
                                                        onChange={(e) =>
                                                            form.setData(
                                                                "name",
                                                                e.target.value,
                                                            )
                                                        }
                                                        isInvalid={!!form.errors.name}
                                                    />
                                                    <Form.Control.Feedback type="invalid">
                                                        {form.errors.name}
                                                    </Form.Control.Feedback>
                                                </Form.Group>
                                            </Col>
                                            <Col md={6}>
                                                <Form.Group>
                                                    <Form.Label className="fw-semibold">
                                                        Email
                                                    </Form.Label>
                                                    <Form.Control
                                                        type="email"
                                                        value={form.data.email}
                                                        onChange={(e) =>
                                                            form.setData(
                                                                "email",
                                                                e.target.value,
                                                            )
                                                        }
                                                        isInvalid={!!form.errors.email}
                                                    />
                                                    <Form.Control.Feedback type="invalid">
                                                        {form.errors.email}
                                                    </Form.Control.Feedback>
                                                </Form.Group>
                                            </Col>
                                            <Col md={6}>
                                                <Form.Group>
                                                    <Form.Label className="fw-semibold">
                                                        Phone
                                                    </Form.Label>
                                                    <Form.Control
                                                        value={form.data.phone}
                                                        onChange={(e) =>
                                                            form.setData(
                                                                "phone",
                                                                e.target.value,
                                                            )
                                                        }
                                                        isInvalid={!!form.errors.phone}
                                                    />
                                                    <Form.Control.Feedback type="invalid">
                                                        {form.errors.phone}
                                                    </Form.Control.Feedback>
                                                </Form.Group>
                                            </Col>
                                            <Col md={6}>
                                                <Form.Group>
                                                    <Form.Label className="fw-semibold">
                                                        Profile Photo
                                                    </Form.Label>
                                                    <Form.Control
                                                        type="file"
                                                        accept="image/jpeg,image/png,image/webp"
                                                        onChange={(e) =>
                                                            handlePhotoChange(
                                                                e.target.files[0],
                                                            )
                                                        }
                                                        isInvalid={!!form.errors.photo}
                                                    />
                                                    <Form.Text className="text-muted">
                                                        JPG, PNG or WebP up to 2 MB.
                                                    </Form.Text>
                                                    <Form.Control.Feedback type="invalid">
                                                        {form.errors.photo}
                                                    </Form.Control.Feedback>
                                                </Form.Group>
                                            </Col>
                                            <Col md={12}>
                                                <Form.Group>
                                                    <Form.Label className="fw-semibold">
                                                        Bio / Summary
                                                    </Form.Label>
                                                    <Form.Control
                                                        as="textarea"
                                                        rows={3}
                                                        placeholder="Brief academic biography..."
                                                        value={form.data.bio}
                                                        onChange={(e) =>
                                                            form.setData(
                                                                "bio",
                                                                e.target.value,
                                                            )
                                                        }
                                                        isInvalid={!!form.errors.bio}
                                                    />
                                                </Form.Group>
                                            </Col>
                                            <Col md={12}>
                                                <Form.Group>
                                                    <Form.Label className="fw-semibold">
                                                        Research Interests
                                                    </Form.Label>
                                                    <Form.Control
                                                        as="textarea"
                                                        rows={2}
                                                        placeholder="Areas of research and specialization..."
                                                        value={
                                                            form.data
                                                                .research_interests
                                                        }
                                                        onChange={(e) =>
                                                            form.setData(
                                                                "research_interests",
                                                                e.target.value,
                                                            )
                                                        }
                                                    />
                                                </Form.Group>
                                            </Col>
                                            <Col md={12}>
                                                <Form.Group>
                                                    <Form.Label className="fw-semibold">
                                                        Skills (comma separated)
                                                    </Form.Label>
                                                    <Form.Control
                                                        placeholder="e.g. Data Structures, Machine Learning, Python"
                                                        value={form.data.skills}
                                                        onChange={(e) =>
                                                            form.setData(
                                                                "skills",
                                                                e.target.value,
                                                            )
                                                        }
                                                    />
                                                </Form.Group>
                                            </Col>
                                        </Row>
                                    </div>

                                    <div
                                        className={
                                            activeTab === "academic" ? "" : "d-none"
                                        }
                                    >
                                        <ArrayEditor
                                            title="Qualifications"
                                            icon="mortarboard"
                                            items={qualifications}
                                            setItems={setQualifications}
                                            factory={emptyQualification}
                                            emptyText="No qualifications added yet."
                                            fields={[
                                                { key: "degree", label: "Degree", col: 4 },
                                                {
                                                    key: "institution",
                                                    label: "Institution",
                                                    col: 5,
                                                },
                                                { key: "year", label: "Year", col: 3 },
                                            ]}
                                        />
                                    </div>

                                    <div
                                        className={
                                            activeTab === "experience"
                                                ? ""
                                                : "d-none"
                                        }
                                    >
                                        <ArrayEditor
                                            title="Experience"
                                            icon="briefcase"
                                            items={experience}
                                            setItems={setExperience}
                                            factory={emptyExperience}
                                            emptyText="No experience entries added yet."
                                            fields={[
                                                { key: "title", label: "Title / Role", col: 4 },
                                                {
                                                    key: "organization",
                                                    label: "Organization",
                                                    col: 4,
                                                },
                                                { key: "from", label: "From", col: 2 },
                                                { key: "to", label: "To", col: 2 },
                                                {
                                                    key: "description",
                                                    label: "Description",
                                                    col: 12,
                                                    textarea: true,
                                                },
                                            ]}
                                        />
                                    </div>

                                    <div
                                        className={
                                            activeTab === "publications"
                                                ? ""
                                                : "d-none"
                                        }
                                    >
                                        <ArrayEditor
                                            title="Publications"
                                            icon="journal-text"
                                            items={publications}
                                            setItems={setPublications}
                                            factory={emptyPublication}
                                            emptyText="No publications added yet."
                                            fields={[
                                                { key: "title", label: "Title", col: 6 },
                                                {
                                                    key: "journal",
                                                    label: "Journal / Conference",
                                                    col: 3,
                                                },
                                                { key: "year", label: "Year", col: 3 },
                                                { key: "url", label: "URL", col: 12 },
                                            ]}
                                        />
                                    </div>
                                </Form>
                            ) : (
                                <div className="d-flex flex-column gap-3">
                                    {!hasReadOnlyDetails && (
                                        <Card className="border shadow-none bg-light">
                                            <Card.Body className="text-center text-muted py-4">
                                                <i className="bi bi-person-lines-fill fs-3 d-block mb-2"></i>
                                                No additional profile details have been added yet.
                                            </Card.Body>
                                        </Card>
                                    )}
                                    {profile?.bio && (
                                        <Card className="border shadow-none">
                                            <Card.Header className="bg-light py-2 fw-semibold">
                                                <i className="bi bi-person-vcard me-2 text-primary"></i>
                                                About
                                            </Card.Header>
                                            <Card.Body>
                                                <p className="text-muted mb-0">
                                                    {profile.bio}
                                                </p>
                                            </Card.Body>
                                        </Card>
                                    )}
                                    {profile?.research_interests && (
                                        <Card className="border shadow-none">
                                            <Card.Header className="bg-light py-2 fw-semibold">
                                                <i className="bi bi-lightbulb me-2 text-primary"></i>
                                                Research Interests
                                            </Card.Header>
                                            <Card.Body>
                                                <p className="text-muted mb-0">
                                                    {profile.research_interests}
                                                </p>
                                            </Card.Body>
                                        </Card>
                                    )}
                                    {Array.isArray(profile?.qualifications) &&
                                        profile.qualifications.length > 0 && (
                                            <Card className="border shadow-none">
                                                <Card.Header className="bg-light py-2 fw-semibold d-flex justify-content-between align-items-center">
                                                    <span>
                                                        <i className="bi bi-mortarboard me-2 text-primary"></i>
                                                        Qualifications
                                                    </span>
                                                    <Badge bg="secondary" pill>
                                                        {profile.qualifications.length}
                                                    </Badge>
                                                </Card.Header>
                                                <Card.Body>
                                                    <ul className="mb-0 ps-3">
                                                        {profile.qualifications.map(
                                                            (q, i) => (
                                                                <li key={i} className="mb-1">
                                                                    <span className="fw-medium">{q.degree}</span> —{" "}
                                                                    {q.institution} ({q.year})
                                                                </li>
                                                            ),
                                                        )}
                                                    </ul>
                                                </Card.Body>
                                            </Card>
                                        )}
                                    {Array.isArray(profile?.experience) &&
                                        profile.experience.length > 0 && (
                                            <Card className="border shadow-none">
                                                <Card.Header className="bg-light py-2 fw-semibold d-flex justify-content-between align-items-center">
                                                    <span>
                                                        <i className="bi bi-briefcase me-2 text-primary"></i>
                                                        Experience
                                                    </span>
                                                    <Badge bg="secondary" pill>
                                                        {profile.experience.length}
                                                    </Badge>
                                                </Card.Header>
                                                <Card.Body>
                                                    <ul className="mb-0 ps-3">
                                                        {profile.experience.map(
                                                            (e, i) => (
                                                                <li key={i} className="mb-2">
                                                                    <span className="fw-medium">{e.title}</span> at{" "}
                                                                    {e.organization}{" "}
                                                                    <span className="text-muted">
                                                                        ({e.from} – {e.to || "Present"})
                                                                    </span>
                                                                    {e.description && (
                                                                        <div className="small text-muted mt-1">
                                                                            {e.description}
                                                                        </div>
                                                                    )}
                                                                </li>
                                                            ),
                                                        )}
                                                    </ul>
                                                </Card.Body>
                                            </Card>
                                        )}
                                    {Array.isArray(profile?.publications) &&
                                        profile.publications.length > 0 && (
                                            <Card className="border shadow-none">
                                                <Card.Header className="bg-light py-2 fw-semibold d-flex justify-content-between align-items-center">
                                                    <span>
                                                        <i className="bi bi-journal-text me-2 text-primary"></i>
                                                        Publications
                                                    </span>
                                                    <Badge bg="secondary" pill>
                                                        {profile.publications.length}
                                                    </Badge>
                                                </Card.Header>
                                                <Card.Body>
                                                    <ul className="mb-0 ps-3">
                                                        {profile.publications.map(
                                                            (p, i) => (
                                                                <li key={i} className="mb-1">
                                                                    <span className="fw-medium">{p.title}</span> —{" "}
                                                                    {p.journal} ({p.year})
                                                                    {p.url && (
                                                                        <a
                                                                            href={p.url}
                                                                            className="ms-2 small"
                                                                            target="_blank"
                                                                            rel="noreferrer"
                                                                        >
                                                                            <i className="bi bi-box-arrow-up-right me-1"></i>
                                                                            link
                                                                        </a>
                                                                    )}
                                                                </li>
                                                            ),
                                                        )}
                                                    </ul>
                                                </Card.Body>
                                            </Card>
                                        )}
                                </div>
                            )}
                        </Col>
                    </Row>
                </Card.Body>
            </Card>

            <Modal show={showTotpModal} onHide={() => setShowTotpModal(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-shield-lock me-2 text-primary"></i>
                        Set Up Two-Factor Authentication (TOTP)
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitTotpEnable}>
                    <Modal.Body>
                        <Alert variant="info" className="py-2 px-3 small">
                            Scan the QR code below with Google Authenticator, Microsoft Authenticator, or any TOTP app (or enter the setup key manually), then enter the 6-digit code.
                        </Alert>
                        <TotpQrCode uri={totpSetupData.otpauthUri} size={180} />
                        <div className="p-3 mb-3 border rounded bg-light">
                            <div className="d-flex justify-content-between align-items-center mb-1">
                                <span className="small text-muted fw-semibold">Setup Key (Base32)</span>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline-secondary"
                                    onClick={copyTotpSecret}
                                >
                                    <i className={`bi ${totpCopied ? "bi-check2" : "bi-clipboard"} me-1`}></i>
                                    {totpCopied ? "Copied" : "Copy"}
                                </Button>
                            </div>
                            <div
                                className="font-monospace fw-bold text-center py-2 px-2 bg-white border rounded user-select-all"
                                style={{ letterSpacing: "0.08em", fontSize: "14px", wordBreak: "break-all" }}
                            >
                                {String(totpSetupData.secret || "").replace(/(.{4})/g, "$1 ").trim()}
                            </div>
                            {totpSetupData.otpauthUri && (
                                <div className="mt-2 text-center">
                                    <a href={totpSetupData.otpauthUri} className="small text-decoration-none">
                                        <i className="bi bi-phone me-1"></i>
                                        Open in Authenticator App
                                    </a>
                                </div>
                            )}
                        </div>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">6-Digit Verification Code</Form.Label>
                            <Form.Control
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                placeholder="000000"
                                value={totpForm.data.code}
                                onChange={(e) => totpForm.setData("code", e.target.value.replace(/\D/g, "").slice(0, 6))}
                                isInvalid={!!(totpForm.errors.totp_code || totpForm.errors.code)}
                                autoFocus
                                className="text-center font-monospace fs-5"
                                style={{ letterSpacing: "0.3em" }}
                            />
                            {(totpForm.errors.totp_code || totpForm.errors.code) && (
                                <Form.Control.Feedback type="invalid">
                                    {totpForm.errors.totp_code || totpForm.errors.code}
                                </Form.Control.Feedback>
                            )}
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" size="sm" onClick={() => setShowTotpModal(false)}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            disabled={totpForm.processing || totpForm.data.code.length < 6}
                        >
                            {totpForm.processing ? "Verifying..." : "Verify & Turn On"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
