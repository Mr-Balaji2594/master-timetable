import { Head, router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, InputGroup, Modal, Nav, ProgressBar, Row, Spinner, Table } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import { showConfirmCustom, toast } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const CATEGORY_META = {
    general: { label: "General", bg: "secondary" },
    academic: { label: "Academic", bg: "primary" },
    exam: { label: "Exam", bg: "info" },
    hr: { label: "HR / Admin", bg: "dark" },
    urgent: { label: "Urgent", bg: "danger" },
};

const PRIORITY_META = {
    normal: { label: "Normal", bg: "light", text: "dark" },
    important: { label: "Important", bg: "warning", text: "dark" },
    urgent: { label: "Urgent", bg: "danger", text: "white" },
};

const emptyForm = {
    title: "",
    body: "",
    category: "general",
    priority: "normal",
    target_role: "",
    target_department_id: "",
    is_pinned: false,
    expires_at: "",
    send_notification: true,
};

export default function Index({
    notices = [],
    unreadCount = 0,
    showExpired = false,
    departments = [],
    roles = [],
    canPublish = false,
}) {
    const { flash, settings } = usePage().props;
    const [search, setSearch] = useState("");
    const [catFilter, setCatFilter] = useState("all");
    const [onlyUnread, setOnlyUnread] = useState(false);

    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [file, setFile] = useState(null);
    const [saving, setSaving] = useState(false);

    const [showReaders, setShowReaders] = useState(false);
    const [readersTitle, setReadersTitle] = useState("");
    const [readers, setReaders] = useState([]);
    const [unreadStaff, setUnreadStaff] = useState([]);
    const [receiptsTab, setReceiptsTab] = useState("read");
    const [receiptsSearch, setReceiptsSearch] = useState("");
    const [loadingReaders, setLoadingReaders] = useState(false);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return notices.filter((n) => {
            if (catFilter !== "all" && n.category !== catFilter) return false;
            if (onlyUnread && n.is_read) return false;
            if (q) {
                const hay = `${n.title} ${n.body} ${n.creator_name || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [notices, search, catFilter, onlyUnread]);

    const openCreate = () => {
        setEditing(null);
        setForm(emptyForm);
        setFile(null);
        setShowModal(true);
    };

    const openEdit = (n) => {
        setEditing(n);
        setForm({
            title: n.title || "",
            body: n.body || "",
            category: n.category || "general",
            priority: n.priority || "normal",
            target_role: n.target_role || "",
            target_department_id: n.target_department_id ? String(n.target_department_id) : "",
            is_pinned: Boolean(n.is_pinned),
            expires_at: n.expires_at || "",
            send_notification: false,
        });
        setFile(null);
        setShowModal(true);
    };

    const submit = (e) => {
        e.preventDefault();
        setSaving(true);
        const payload = {
            ...form,
            target_role: form.target_role || null,
            target_department_id: form.target_department_id || null,
            expires_at: form.expires_at || null,
            ...(file ? { attachment: file } : {}),
        };
        if (editing) {
            if (file) {
                router.post(`/notices/${editing.id}`, { ...payload, _method: "put" }, {
                    forceFormData: true,
                    preserveScroll: true,
                    onFinish: () => setSaving(false),
                    onSuccess: () => setShowModal(false),
                });
            } else {
                router.put(`/notices/${editing.id}`, payload, {
                    preserveScroll: true,
                    onFinish: () => setSaving(false),
                    onSuccess: () => setShowModal(false),
                });
            }
        } else {
            router.post("/notices", payload, {
                forceFormData: Boolean(file),
                preserveScroll: true,
                onFinish: () => setSaving(false),
                onSuccess: () => setShowModal(false),
            });
        }
    };

    const markRead = (n) => {
        router.post(`/notices/${n.id}/read`, {}, { preserveScroll: true });
    };

    const togglePin = (n) => {
        router.post(`/notices/${n.id}/toggle-pin`, {}, { preserveScroll: true });
    };

    const deleteNotice = async (n) => {
        const res = await showConfirmCustom({
            title: "Delete Notice?",
            text: `"${n.title}" will be permanently removed.`,
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (!res.isConfirmed) return;
        router.delete(`/notices/${n.id}`, { preserveScroll: true });
    };

    const openReaders = async (n) => {
        setReadersTitle(n.title);
        setReaders([]);
        setUnreadStaff([]);
        setReceiptsTab("read");
        setReceiptsSearch("");
        setShowReaders(true);
        setLoadingReaders(true);
        try {
            const res = await fetch(`/notices/${n.id}/readers`, { headers: { Accept: "application/json" } });
            if (res.ok) {
                const json = await res.json();
                setReaders(Array.isArray(json.readers) ? json.readers : []);
                setUnreadStaff(Array.isArray(json.unread) ? json.unread : []);
            }
        } finally {
            setLoadingReaders(false);
        }
    };

    const filteredReaders = useMemo(() => {
        const q = receiptsSearch.trim().toLowerCase();
        if (!q) return readers;
        return readers.filter((r) =>
            [r.name, r.emp_id, r.department, r.role].some((v) => String(v || "").toLowerCase().includes(q)),
        );
    }, [readers, receiptsSearch]);

    const filteredUnread = useMemo(() => {
        const q = receiptsSearch.trim().toLowerCase();
        if (!q) return unreadStaff;
        return unreadStaff.filter((r) =>
            [r.name, r.emp_id, r.department, r.role].some((v) => String(v || "").toLowerCase().includes(q)),
        );
    }, [unreadStaff, receiptsSearch]);

    const copyUnreadNames = async () => {
        const text = unreadStaff.map((u) => `${u.name} (${u.department})`).join("\n");
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            toast.fire({ icon: "success", title: `Copied ${unreadStaff.length} unread staff name(s).` });
        } catch {
            toast.fire({ icon: "warning", title: "Could not access clipboard." });
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title="Circulars & Notices" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-megaphone text-primary me-2"></i>
                        Circulars &amp; Notices
                        {unreadCount > 0 && (
                            <Badge bg="danger" pill className="ms-2 fs-6">
                                {unreadCount} unread
                            </Badge>
                        )}
                    </h4>
                    <div className="text-muted small">
                        Official campus announcements, exam circulars, and department notices.
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    {canPublish && (
                        <>
                            <Button
                                size="sm"
                                variant={showExpired ? "secondary" : "outline-secondary"}
                                onClick={() =>
                                    router.get(
                                        "/notices",
                                        { show_expired: showExpired ? "0" : "1" },
                                        { preserveState: true, replace: true },
                                    )
                                }
                            >
                                <i className="bi bi-archive me-1"></i>
                                {showExpired ? "Hide Expired" : "Show Expired"}
                            </Button>
                            <Button size="sm" variant="primary" onClick={openCreate}>
                                <i className="bi bi-plus-lg me-1"></i>New Circular
                            </Button>
                        </>
                    )}
                </div>
            </div>

            <Card className="mb-3">
                <Card.Body className="py-2 d-flex flex-wrap align-items-center gap-2 justify-content-between">
                    <div className="d-flex flex-wrap gap-1">
                        {["all", ...Object.keys(CATEGORY_META)].map((k) => (
                            <Button
                                key={k}
                                size="sm"
                                className="rounded-pill"
                                variant={catFilter === k ? "primary" : "outline-secondary"}
                                onClick={() => setCatFilter(k)}
                            >
                                {k === "all" ? "All" : CATEGORY_META[k].label}
                            </Button>
                        ))}
                        <Button
                            size="sm"
                            className="rounded-pill"
                            variant={onlyUnread ? "danger" : "outline-danger"}
                            onClick={() => setOnlyUnread((u) => !u)}
                        >
                            Unread Only
                        </Button>
                    </div>
                    <InputGroup size="sm" style={{ maxWidth: 260 }}>
                        <InputGroup.Text className="bg-white">
                            <i className="bi bi-search text-muted"></i>
                        </InputGroup.Text>
                        <Form.Control
                            placeholder="Search circulars..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </InputGroup>
                </Card.Body>
            </Card>

            {filtered.length === 0 ? (
                <Card>
                    <Card.Body className="text-center text-muted py-5">
                        <i className="bi bi-megaphone fs-2 d-block mb-2 opacity-50"></i>
                        No circulars or notices found.
                    </Card.Body>
                </Card>
            ) : (
                <div className="d-flex flex-column gap-3">
                    {filtered.map((n) => {
                        const cat = CATEGORY_META[n.category] || CATEGORY_META.general;
                        const pri = PRIORITY_META[n.priority] || PRIORITY_META.normal;
                        return (
                            <Card
                                key={n.id}
                                className={`shadow-sm border ${n.is_pinned ? "border-primary" : !n.is_read ? "border-warning" : "border-light-subtle"}`}
                            >
                                <Card.Body>
                                    <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                                        <div>
                                            <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                                {n.is_pinned && (
                                                    <Badge bg="primary">
                                                        <i className="bi bi-pin-angle-fill me-1"></i>Pinned
                                                    </Badge>
                                                )}
                                                <Badge bg={cat.bg}>{cat.label}</Badge>
                                                {n.priority !== "normal" && (
                                                    <Badge bg={pri.bg} text={pri.text}>
                                                        {pri.label}
                                                    </Badge>
                                                )}
                                                {!n.is_read && <Badge bg="warning" text="dark">New</Badge>}
                                                {n.is_expired && <Badge bg="secondary">Expired</Badge>}
                                            </div>
                                            <h6 className="mb-0 fw-bold">{n.title}</h6>
                                            <div className="text-muted small mt-1">
                                                Posted by <strong>{n.creator_name}</strong> • {n.created_at}
                                                {n.target_role && ` • Role: ${n.target_role.replace(/_/g, " ")}`}
                                                {n.department_name && ` • Dept: ${n.department_name}`}
                                                {n.expires_at && ` • Valid till: ${n.expires_at}`}
                                            </div>
                                        </div>
                                        <div className="d-flex flex-wrap gap-1">
                                            {!n.is_read && (
                                                <Button size="sm" variant="outline-success" onClick={() => markRead(n)}>
                                                    <i className="bi bi-check2 me-1"></i>Mark Read
                                                </Button>
                                            )}
                                            {canPublish && (
                                                <Button
                                                    size="sm"
                                                    variant="outline-info"
                                                    onClick={() => openReaders(n)}
                                                    title="View read receipts"
                                                >
                                                    <i className="bi bi-eye me-1"></i>{n.reads_count}
                                                </Button>
                                            )}
                                            {n.can_manage && (
                                                <>
                                                    <Button
                                                        size="sm"
                                                        variant="outline-secondary"
                                                        onClick={() => togglePin(n)}
                                                        title={n.is_pinned ? "Unpin" : "Pin"}
                                                    >
                                                        <i className={`bi bi-pin-angle${n.is_pinned ? "-fill" : ""}`}></i>
                                                    </Button>
                                                    <Button size="sm" variant="outline-primary" onClick={() => openEdit(n)}>
                                                        <i className="bi bi-pencil"></i>
                                                    </Button>
                                                    <Button size="sm" variant="outline-danger" onClick={() => deleteNotice(n)}>
                                                        <i className="bi bi-trash"></i>
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    <div className="mt-2" style={{ whiteSpace: "pre-wrap", fontSize: "0.95rem" }}>
                                        {n.body}
                                    </div>

                                    {n.has_attachment && (
                                        <div className="mt-3">
                                            <a
                                                href={`/notices/${n.id}/attachment`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn btn-sm btn-outline-primary"
                                            >
                                                <i className="bi bi-paperclip me-1"></i>
                                                {n.attachment_name || "Download Attachment"}
                                            </a>
                                        </div>
                                    )}
                                </Card.Body>
                            </Card>
                        );
                    })}
                </div>
            )}

            <Modal show={showModal} onHide={() => setShowModal(false)} size="lg" centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-megaphone text-primary me-2"></i>
                        {editing ? "Edit Circular / Notice" : "Publish New Circular / Notice"}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <Form.Group className="mb-3">
                            <Form.Label className="small fw-semibold">Title *</Form.Label>
                            <Form.Control
                                required
                                maxLength={200}
                                value={form.title}
                                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                                placeholder="e.g. Internal Exam Schedule — Dec 2026"
                            />
                        </Form.Group>
                        <Row className="g-2 mb-3">
                            <Col sm={4}>
                                <Form.Label className="small fw-semibold">Category</Form.Label>
                                <Form.Select
                                    value={form.category}
                                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                                >
                                    {Object.entries(CATEGORY_META).map(([k, v]) => (
                                        <option key={k} value={k}>{v.label}</option>
                                    ))}
                                </Form.Select>
                            </Col>
                            <Col sm={4}>
                                <Form.Label className="small fw-semibold">Priority</Form.Label>
                                <Form.Select
                                    value={form.priority}
                                    onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                                >
                                    <option value="normal">Normal</option>
                                    <option value="important">Important</option>
                                    <option value="urgent">Urgent</option>
                                </Form.Select>
                            </Col>
                            <Col sm={4}>
                                <Form.Label className="small fw-semibold">Expires On (optional)</Form.Label>
                                <Form.Control
                                    type="date"
                                    value={form.expires_at}
                                    onChange={(e) => setForm((f) => ({ ...f, expires_at: e.target.value }))}
                                />
                            </Col>
                        </Row>
                        <Row className="g-2 mb-3">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Target Role (optional)</Form.Label>
                                <Select2
                                    value={form.target_role}
                                    onChange={(v) => setForm((f) => ({ ...f, target_role: v || "" }))}
                                    options={roles.map((r) => ({ value: String(r.key), label: r.label }))}
                                    placeholder="All Roles"
                                    isClearable
                                />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Target Department (optional)</Form.Label>
                                <Select2
                                    value={form.target_department_id}
                                    onChange={(v) => setForm((f) => ({ ...f, target_department_id: v || "" }))}
                                    options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
                                    placeholder="All Departments"
                                    isClearable
                                />
                            </Col>
                        </Row>
                        <Form.Group className="mb-3">
                            <Form.Label className="small fw-semibold">Message / Circular Body *</Form.Label>
                            <Form.Control
                                as="textarea"
                                rows={5}
                                required
                                value={form.body}
                                onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                                placeholder="Write the announcement details..."
                            />
                        </Form.Group>
                        {settings?.field_notice_attachment_enabled !== false && (
                            <Form.Group className="mb-3">
                                <Form.Label className="small fw-semibold">Attachment (PDF/Image/DOC/PPT, max 5 MB)</Form.Label>
                                <Form.Control
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.ppt,.pptx"
                                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                                />
                                {editing?.has_attachment && !file && (
                                    <div className="small mt-1">
                                        Current:{" "}
                                        <a href={`/notices/${editing.id}/attachment`} target="_blank" rel="noopener noreferrer">
                                            {editing.attachment_name}
                                        </a>
                                    </div>
                                )}
                            </Form.Group>
                        )}
                        <div className="d-flex flex-wrap gap-4">
                            <Form.Check
                                type="switch"
                                id="notice-pin"
                                label="Pin to top"
                                checked={Boolean(form.is_pinned)}
                                onChange={(e) => setForm((f) => ({ ...f, is_pinned: e.target.checked }))}
                            />
                            {!editing && (
                                <Form.Check
                                    type="switch"
                                    id="notice-notify"
                                    label="Send bell notification to recipients"
                                    checked={Boolean(form.send_notification)}
                                    onChange={(e) => setForm((f) => ({ ...f, send_notification: e.target.checked }))}
                                />
                            )}
                        </div>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowModal(false)}>
                            Cancel
                        </Button>
                        <Button size="sm" type="submit" variant="primary" disabled={saving}>
                            {saving && <Spinner size="sm" className="me-1" />}
                            {editing ? "Update Notice" : "Publish Notice"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal show={showReaders} onHide={() => setShowReaders(false)} size="lg" centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-check2-all text-success me-2"></i>
                        Read Receipts — {readersTitle}
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body className="p-0">
                    {loadingReaders ? (
                        <div className="text-center py-4">
                            <Spinner size="sm" className="me-2" />Loading...
                        </div>
                    ) : (
                        <>
                            {(() => {
                                const total = readers.length + unreadStaff.length;
                                const pct = total > 0 ? Math.round((readers.length / total) * 100) : 0;
                                return (
                                    <div className="px-3 pt-3 pb-2 border-bottom bg-light">
                                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2 small">
                                            <div className="d-flex flex-wrap gap-2">
                                                <Badge bg="secondary-subtle" text="secondary">Total: {total}</Badge>
                                                <Badge bg="success-subtle" text="success">Read: {readers.length}</Badge>
                                                <Badge bg={unreadStaff.length > 0 ? "danger-subtle" : "success-subtle"} text={unreadStaff.length > 0 ? "danger" : "success"}>
                                                    Unread: {unreadStaff.length}
                                                </Badge>
                                            </div>
                                            <span className="fw-semibold text-muted">{pct}% acknowledged</span>
                                        </div>
                                        <ProgressBar now={pct} variant={pct === 100 ? "success" : "primary"} style={{ height: 6 }} />
                                    </div>
                                );
                            })()}

                            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 border-bottom">
                                <Nav variant="pills" className="gap-1">
                                    <Nav.Item>
                                        <Nav.Link
                                            eventKey="read"
                                            active={receiptsTab === "read"}
                                            onClick={() => setReceiptsTab("read")}
                                            className="py-1 px-3 small"
                                        >
                                            <i className="bi bi-check2-circle me-1"></i>
                                            Read ({readers.length})
                                        </Nav.Link>
                                    </Nav.Item>
                                    <Nav.Item>
                                        <Nav.Link
                                            eventKey="unread"
                                            active={receiptsTab === "unread"}
                                            onClick={() => setReceiptsTab("unread")}
                                            className="py-1 px-3 small"
                                        >
                                            <i className="bi bi-hourglass-split me-1"></i>
                                            Unread ({unreadStaff.length})
                                        </Nav.Link>
                                    </Nav.Item>
                                </Nav>
                                <div className="d-flex align-items-center gap-2">
                                    <Form.Control
                                        size="sm"
                                        type="search"
                                        placeholder="Search name or dept..."
                                        value={receiptsSearch}
                                        onChange={(e) => setReceiptsSearch(e.target.value)}
                                        style={{ maxWidth: 200 }}
                                    />
                                    {receiptsTab === "unread" && unreadStaff.length > 0 && (
                                        <Button size="sm" variant="outline-secondary" onClick={copyUnreadNames} title="Copy all unread staff names">
                                            <i className="bi bi-clipboard me-1"></i>Copy
                                        </Button>
                                    )}
                                </div>
                            </div>

                            <div style={{ maxHeight: 360, overflowY: "auto" }}>
                                {receiptsTab === "read" ? (
                                    filteredReaders.length === 0 ? (
                                        <div className="text-center text-muted py-4 small">
                                            {readers.length === 0 ? "No one has acknowledged this notice yet." : "No matching read staff found."}
                                        </div>
                                    ) : (
                                        <Table size="sm" responsive hover className="mb-0 align-middle">
                                            <thead className="table-light sticky-top">
                                                <tr>
                                                    <th className="ps-3">Staff</th>
                                                    <th>Department</th>
                                                    <th>Role</th>
                                                    <th className="pe-3 text-end">Read At</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredReaders.map((r, i) => (
                                                    <tr key={`${r.emp_id}-${i}`}>
                                                        <td className="ps-3">
                                                            <div className="fw-semibold small">{r.name}</div>
                                                            <div className="text-muted" style={{ fontSize: "0.75rem" }}>{r.emp_id}</div>
                                                        </td>
                                                        <td className="small">{r.department}</td>
                                                        <td className="small text-capitalize">{String(r.role || "").replace(/_/g, " ")}</td>
                                                        <td className="pe-3 text-end small text-muted">{r.read_at}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </Table>
                                    )
                                ) : filteredUnread.length === 0 ? (
                                    <div className="text-center text-muted py-4 small">
                                        {unreadStaff.length === 0 ? (
                                            <span className="text-success fw-semibold">
                                                <i className="bi bi-check-circle me-1"></i>Everyone has read this notice!
                                            </span>
                                        ) : "No matching unread staff found."}
                                    </div>
                                ) : (
                                    <Table size="sm" responsive hover className="mb-0 align-middle">
                                        <thead className="table-light sticky-top">
                                            <tr>
                                                <th className="ps-3">Staff</th>
                                                <th>Department</th>
                                                <th>Role</th>
                                                <th className="pe-3 text-end">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredUnread.map((r, i) => (
                                                <tr key={`${r.emp_id}-${i}`}>
                                                    <td className="ps-3">
                                                        <div className="fw-semibold small">{r.name}</div>
                                                        <div className="text-muted" style={{ fontSize: "0.75rem" }}>{r.emp_id}</div>
                                                    </td>
                                                    <td className="small">{r.department}</td>
                                                    <td className="small text-capitalize">{String(r.role || "").replace(/_/g, " ")}</td>
                                                    <td className="pe-3 text-end">
                                                        <Badge bg="warning-subtle" text="warning-emphasis">Unread</Badge>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </Table>
                                )}
                            </div>
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button size="sm" variant="secondary" onClick={() => setShowReaders(false)}>Close</Button>
                </Modal.Footer>
            </Modal>
        </AuthenticatedLayout>
    );
}
