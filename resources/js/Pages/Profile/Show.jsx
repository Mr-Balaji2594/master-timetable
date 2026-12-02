import { Head, useForm, usePage } from "@inertiajs/react";
import { useEffect, useMemo, useState } from "react";
import {
    Badge,
    Button,
    Card,
    Col,
    Form,
    Nav,
    ProgressBar,
    Row,
    Spinner,
} from "react-bootstrap";
import { pdf } from "@react-pdf/renderer";
import CVTemplate from "../../Components/CVTemplate";
import FlashAlert from "../../Components/FlashAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";
import { profilePhotoUrl } from "../../Helpers/profilePhoto";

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

export default function Show({ profile, canEdit }) {
    const { settings, flash, auth } = usePage().props;
    const institution = settings?.institution_name || "Master Timetable";
    const isSelf = profile?.emp_id === auth?.user?.emp_id;

    const [downloading, setDownloading] = useState(false);
    const [activeTab, setActiveTab] = useState("basic");
    const [photoPreview, setPhotoPreview] = useState(null);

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

    const avatarSrc =
        photoPreview ||
        (profile?.photo_path ? profilePhotoUrl(profile.photo_path) : null);

    return (
        <AuthenticatedLayout>
            <Head title={`Profile - ${profile?.name || "Staff"}`} />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Card className="mb-3">
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-3 mb-3 border-bottom">
                        <div>
                            <h5 className="mb-0">
                                {isSelf ? "My Profile" : profile?.name}
                            </h5>
                            <small className="text-muted">
                                {profile?.designation || "Staff"}
                                {profile?.department?.name
                                    ? ` • ${profile.department.name}`
                                    : ""}
                            </small>
                        </div>
                        <div className="d-flex gap-2">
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
                            <div className="border rounded p-3 bg-light text-center">
                                <div className="position-relative d-inline-block mb-3">
                                    {avatarSrc ? (
                                        <img
                                            src={avatarSrc}
                                            alt={profile?.name}
                                            style={{
                                                width: 132,
                                                height: 132,
                                                objectFit: "cover",
                                                borderRadius: "50%",
                                                border: "3px solid #fff",
                                                boxShadow:
                                                    "0 2px 8px rgba(15, 23, 42, 0.12)",
                                            }}
                                        />
                                    ) : (
                                        <div
                                            className="bg-white d-flex align-items-center justify-content-center mx-auto border"
                                            style={{
                                                width: 132,
                                                height: 132,
                                                borderRadius: "50%",
                                            }}
                                        >
                                            <i className="bi bi-person fs-1 text-muted"></i>
                                        </div>
                                    )}
                                </div>

                                <h5 className="mb-1">{form.data.name || profile?.name}</h5>
                                <div className="text-muted small mb-2">
                                    {profile?.designation}
                                </div>
                                <div className="d-flex justify-content-center gap-1 mb-3">
                                    <Badge bg="primary">{profile?.role}</Badge>
                                    {profile?.emp_id && (
                                        <Badge bg="secondary">
                                            {profile.emp_id}
                                        </Badge>
                                    )}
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

                                <div className="text-start small text-muted d-flex flex-column gap-1 border-top pt-3">
                                    {form.data.email && (
                                        <div className="text-truncate">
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
                                        <div className="bg-white rounded p-2 border">
                                            <div className="fw-bold">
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
                                        <div className="bg-white rounded p-2 border">
                                            <div className="fw-bold">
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
                                        <div className="bg-white rounded p-2 border">
                                            <div className="fw-bold">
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
                            </div>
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
                                    {profile?.bio && (
                                        <div>
                                            <h6 className="fw-semibold">About</h6>
                                            <p className="text-muted mb-0">
                                                {profile.bio}
                                            </p>
                                        </div>
                                    )}
                                    {profile?.research_interests && (
                                        <div>
                                            <h6 className="fw-semibold">
                                                Research Interests
                                            </h6>
                                            <p className="text-muted mb-0">
                                                {profile.research_interests}
                                            </p>
                                        </div>
                                    )}
                                    {Array.isArray(profile?.qualifications) &&
                                        profile.qualifications.length > 0 && (
                                            <div>
                                                <h6 className="fw-semibold">
                                                    Qualifications
                                                </h6>
                                                <ul className="mb-0">
                                                    {profile.qualifications.map(
                                                        (q, i) => (
                                                            <li key={i}>
                                                                {q.degree} —{" "}
                                                                {q.institution} (
                                                                {q.year})
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                            </div>
                                        )}
                                    {Array.isArray(profile?.experience) &&
                                        profile.experience.length > 0 && (
                                            <div>
                                                <h6 className="fw-semibold">
                                                    Experience
                                                </h6>
                                                <ul className="mb-0">
                                                    {profile.experience.map(
                                                        (e, i) => (
                                                            <li key={i}>
                                                                {e.title} at{" "}
                                                                {e.organization}{" "}
                                                                ({e.from} –{" "}
                                                                {e.to ||
                                                                    "Present"}
                                                                )
                                                                {e.description && (
                                                                    <div className="small text-muted">
                                                                        {
                                                                            e.description
                                                                        }
                                                                    </div>
                                                                )}
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                            </div>
                                        )}
                                    {Array.isArray(profile?.publications) &&
                                        profile.publications.length > 0 && (
                                            <div>
                                                <h6 className="fw-semibold">
                                                    Publications
                                                </h6>
                                                <ul className="mb-0">
                                                    {profile.publications.map(
                                                        (p, i) => (
                                                            <li key={i}>
                                                                {p.title} —{" "}
                                                                {p.journal} (
                                                                {p.year})
                                                                {p.url && (
                                                                    <a
                                                                        href={
                                                                            p.url
                                                                        }
                                                                        className="ms-2 small"
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                    >
                                                                        link
                                                                    </a>
                                                                )}
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                            </div>
                                        )}
                                </div>
                            )}
                        </Col>
                    </Row>
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
