import { Head, router, useForm, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner, Table } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const STATUS_META = {
    scheduled: { label: "Scheduled", bg: "info" },
    completed: { label: "Completed", bg: "success" },
    cancelled: { label: "Cancelled", bg: "secondary" },
};

const ACTION_STATUS_META = {
    open: { label: "Open", bg: "warning", text: "dark" },
    in_progress: { label: "In Progress", bg: "primary", text: "white" },
    done: { label: "Done", bg: "success", text: "white" },
};

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function Index({
    meetings = [],
    stats = {},
    meetingTypes = {},
    departments = [],
    employees = [],
    filters = {},
    canCreate = false,
}) {
    const { flash } = usePage().props;
    const [search, setSearch] = useState("");
    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState(null);
    const [detail, setDetail] = useState(null);
    const [attachmentFile, setAttachmentFile] = useState(null);
    const [saving, setSaving] = useState(false);

    const emptyForm = {
        title: "",
        meeting_type: "department",
        department_id: "",
        meeting_date: todayStr(),
        start_time: "",
        end_time: "",
        venue: "",
        chairperson_id: "",
        attendee_ids: [],
        agenda: "",
        minutes: "",
        status: "completed",
        notify_attendees: false,
    };
    const [form, setForm] = useState(emptyForm);

    const actionForm = useForm({
        task: "",
        owner_id: "",
        due_date: "",
    });

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return meetings;
        return meetings.filter((m) =>
            [m.title, m.meeting_type_label, m.department_name, m.venue, m.chairperson_name, m.agenda, m.minutes]
                .some((v) => String(v || "").toLowerCase().includes(q)),
        );
    }, [meetings, search]);

    // Keep detail modal in sync after Inertia reloads meetings prop.
    const activeDetail = useMemo(
        () => (detail ? meetings.find((m) => m.id === detail.id) || detail : null),
        [detail, meetings],
    );

    const navigate = (next) => {
        router.get(
            "/meetings",
            {
                meeting_type: next.meeting_type ?? filters.meeting_type ?? "",
                department_id: next.department_id ?? filters.department_id ?? "",
                status: next.status ?? filters.status ?? "",
            },
            { preserveState: true, replace: true },
        );
    };

    const openCreate = () => {
        setEditing(null);
        setForm(emptyForm);
        setAttachmentFile(null);
        setShowModal(true);
    };

    const openEdit = (m) => {
        setEditing(m);
        setForm({
            title: m.title || "",
            meeting_type: m.meeting_type || "department",
            department_id: m.department_id ? String(m.department_id) : "",
            meeting_date: m.meeting_date || todayStr(),
            start_time: m.start_time || "",
            end_time: m.end_time || "",
            venue: m.venue || "",
            chairperson_id: m.chairperson_id ? String(m.chairperson_id) : "",
            attendee_ids: Array.isArray(m.attendee_ids) ? m.attendee_ids.map(String) : [],
            agenda: m.agenda || "",
            minutes: m.minutes || "",
            status: m.status || "completed",
            notify_attendees: false,
        });
        setAttachmentFile(null);
        setShowModal(true);
    };

    const submitMeeting = (e) => {
        e.preventDefault();
        setSaving(true);
        const payload = {
            ...form,
            department_id: form.department_id || null,
            chairperson_id: form.chairperson_id || null,
            attendee_ids: (form.attendee_ids || []).map((id) => Number(id)).filter(Boolean),
            ...(attachmentFile ? { attachment: attachmentFile } : {}),
        };
        const opts = {
            forceFormData: Boolean(attachmentFile),
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => {
                setShowModal(false);
                setEditing(null);
                setAttachmentFile(null);
            },
        };
        if (editing) {
            if (attachmentFile) {
                router.post(`/meetings/${editing.id}`, { ...payload, _method: "put" }, opts);
            } else {
                router.put(`/meetings/${editing.id}`, payload, opts);
            }
        } else {
            router.post("/meetings", payload, opts);
        }
    };

    const deleteMeeting = async (m) => {
        const res = await showConfirmCustom({
            title: "Delete Meeting?",
            text: `Remove "${m.title}" and all linked action items?`,
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (!res.isConfirmed) return;
        router.delete(`/meetings/${m.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (detail?.id === m.id) setDetail(null);
            },
        });
    };

    const submitActionItem = (e) => {
        e.preventDefault();
        if (!activeDetail) return;
        actionForm.post(`/meetings/${activeDetail.id}/actions`, {
            preserveScroll: true,
            onSuccess: () => actionForm.reset(),
        });
    };

    const updateActionStatus = (ai, status) => {
        router.put(`/meetings/actions/${ai.id}`, { status }, { preserveScroll: true });
    };

    const deleteActionItem = (ai) => {
        router.delete(`/meetings/actions/${ai.id}`, { preserveScroll: true });
    };

    const empOptions = useMemo(
        () => employees.map((e) => ({ value: String(e.id), label: `${e.name} (${e.emp_id})` })),
        [employees],
    );

    const deptOptions = useMemo(
        () => [
            { value: "", label: "College-Wide (All Departments)" },
            ...departments.map((d) => ({ value: String(d.id), label: d.name })),
        ],
        [departments],
    );

    return (
        <AuthenticatedLayout>
            <Head title="Meetings & Minutes (MoM)" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3 no-print">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-journal-richtext text-primary me-2"></i>
                        Meetings &amp; Minutes (MoM) Register
                    </h4>
                    <div className="text-muted small">
                        NAAC Criteria 6.1 &amp; 6.5 — record Department, IQAC, BoS, and Committee meetings with resolutions and follow-up action items.
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    <a href="/meetings/export" className="btn btn-sm btn-outline-success">
                        <i className="bi bi-download me-1"></i>Export CSV
                    </a>
                    {canCreate && (
                        <Button size="sm" variant="primary" onClick={openCreate}>
                            <i className="bi bi-plus-lg me-1"></i>New Meeting
                        </Button>
                    )}
                </div>
            </div>

            <Row className="g-2 mb-3 no-print">
                <Col xs={6} md={3}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Body className="py-2.5 px-3">
                            <div className="text-muted small">Total Meetings</div>
                            <div className="fs-4 fw-bold text-primary">{stats.total ?? 0}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Body className="py-2.5 px-3">
                            <div className="text-muted small">Completed</div>
                            <div className="fs-4 fw-bold text-success">{stats.completed ?? 0}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Body className="py-2.5 px-3">
                            <div className="text-muted small">Open Action Items</div>
                            <div className="fs-4 fw-bold text-warning">{stats.open_actions ?? 0}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Body className="py-2.5 px-3">
                            <div className="text-muted small">Actions Completed</div>
                            <div className="fs-4 fw-bold text-info">
                                {stats.done_actions ?? 0} / {stats.total_actions ?? 0}
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card className="mb-3 no-print">
                <Card.Body className="py-2">
                    <Row className="g-2 align-items-center">
                        <Col xs={12} md={4}>
                            <Form.Control
                                size="sm"
                                type="search"
                                placeholder="Search title, agenda, minutes, venue..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </Col>
                        <Col xs={6} md={3}>
                            <Form.Select
                                size="sm"
                                value={filters.meeting_type || ""}
                                onChange={(e) => navigate({ meeting_type: e.target.value })}
                            >
                                <option value="">All Types</option>
                                {Object.entries(meetingTypes).map(([k, label]) => (
                                    <option key={k} value={k}>{label}</option>
                                ))}
                            </Form.Select>
                        </Col>
                        <Col xs={6} md={3}>
                            <Form.Select
                                size="sm"
                                value={filters.department_id || ""}
                                onChange={(e) => navigate({ department_id: e.target.value })}
                            >
                                <option value="">All Scopes</option>
                                <option value="college">College-Wide</option>
                                {departments.map((d) => (
                                    <option key={d.id} value={String(d.id)}>{d.name}</option>
                                ))}
                            </Form.Select>
                        </Col>
                        <Col xs={12} md={2}>
                            <Form.Select
                                size="sm"
                                value={filters.status || ""}
                                onChange={(e) => navigate({ status: e.target.value })}
                            >
                                <option value="">All Status</option>
                                <option value="scheduled">Scheduled</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                            </Form.Select>
                        </Col>
                    </Row>
                </Card.Body>
            </Card>

            <Card>
                <Card.Body className="p-0">
                    {filtered.length === 0 ? (
                        <div className="text-center text-muted py-5">No meetings recorded yet.</div>
                    ) : (
                        <Table responsive hover className="mb-0 align-middle">
                            <thead className="table-light">
                                <tr>
                                    <th className="ps-3">Date</th>
                                    <th>Meeting</th>
                                    <th>Department</th>
                                    <th>Chairperson</th>
                                    <th>Actions</th>
                                    <th>Status</th>
                                    <th className="text-end pe-3 no-print">Manage</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map((m) => {
                                    const sm = STATUS_META[m.status] || { label: m.status, bg: "secondary" };
                                    const doneCnt = (m.action_items || []).filter((a) => a.status === "done").length;
                                    const totalCnt = (m.action_items || []).length;
                                    return (
                                        <tr key={m.id}>
                                            <td className="ps-3 small text-nowrap">
                                                <div className="fw-semibold">{m.meeting_date}</div>
                                                {(m.start_time || m.end_time) && (
                                                    <div className="text-muted">{m.start_time}{m.end_time ? `–${m.end_time}` : ""}</div>
                                                )}
                                            </td>
                                            <td>
                                                <div className="fw-semibold small">{m.title}</div>
                                                <div className="d-flex flex-wrap gap-1 mt-1">
                                                    <Badge bg="primary-subtle" text="primary" className="fw-normal">{m.meeting_type_label}</Badge>
                                                    {m.venue && <Badge bg="light" text="dark" className="border fw-normal">{m.venue}</Badge>}
                                                    {m.has_attachment && (
                                                        <a href={`/meetings/${m.id}/attachment`} target="_blank" rel="noreferrer" className="badge bg-secondary-subtle text-secondary text-decoration-none fw-normal">
                                                            <i className="bi bi-paperclip me-1"></i>File
                                                        </a>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="small">{m.department_name}</td>
                                            <td className="small">{m.chairperson_name}</td>
                                            <td className="small">
                                                {totalCnt > 0 ? (
                                                    <Badge bg={doneCnt === totalCnt ? "success-subtle" : "warning-subtle"} text={doneCnt === totalCnt ? "success" : "warning-emphasis"}>
                                                        {doneCnt}/{totalCnt} done
                                                    </Badge>
                                                ) : (
                                                    <span className="text-muted">—</span>
                                                )}
                                            </td>
                                            <td><Badge bg={sm.bg}>{sm.label}</Badge></td>
                                            <td className="text-end pe-3 text-nowrap no-print">
                                                <div className="d-inline-flex gap-1">
                                                    <Button size="sm" variant="outline-primary" title="View Minutes & Action Items" onClick={() => setDetail(m)}>
                                                        <i className="bi bi-eye"></i>
                                                    </Button>
                                                    {m.can_manage && (
                                                        <>
                                                            <Button size="sm" variant="outline-secondary" title="Edit Meeting" onClick={() => openEdit(m)}>
                                                                <i className="bi bi-pencil"></i>
                                                            </Button>
                                                            <Button size="sm" variant="outline-danger" title="Delete Meeting" onClick={() => deleteMeeting(m)}>
                                                                <i className="bi bi-trash"></i>
                                                            </Button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </Table>
                    )}
                </Card.Body>
            </Card>

            {/* Create / Edit Meeting Modal */}
            <Modal show={showModal} onHide={() => { setShowModal(false); setEditing(null); }} size="lg" centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">
                        {editing ? "Edit Meeting & Minutes" : "Record Meeting & Minutes"}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitMeeting}>
                    <Modal.Body>
                        <Row className="g-2">
                            <Col md={8}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Title *</Form.Label>
                                    <Form.Control required maxLength={200} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Odd Semester IQAC Review Meeting" />
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Meeting Type *</Form.Label>
                                    <Form.Select value={form.meeting_type} onChange={(e) => setForm((f) => ({ ...f, meeting_type: e.target.value }))}>
                                        {Object.entries(meetingTypes).map(([k, label]) => (
                                            <option key={k} value={k}>{label}</option>
                                        ))}
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Date *</Form.Label>
                                    <Form.Control type="date" required value={form.meeting_date} onChange={(e) => setForm((f) => ({ ...f, meeting_date: e.target.value }))} />
                                </Form.Group>
                            </Col>
                            <Col xs={6} md={2}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Start</Form.Label>
                                    <Form.Control type="time" value={form.start_time} onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))} />
                                </Form.Group>
                            </Col>
                            <Col xs={6} md={2}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">End</Form.Label>
                                    <Form.Control type="time" value={form.end_time} onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))} />
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Status</Form.Label>
                                    <Form.Select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                                        <option value="scheduled">Scheduled</option>
                                        <option value="completed">Completed</option>
                                        <option value="cancelled">Cancelled</option>
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Department / Scope</Form.Label>
                                    <Select2
                                        value={form.department_id}
                                        onChange={(v) => setForm((f) => ({ ...f, department_id: String(v ?? "") }))}
                                        options={deptOptions}
                                        placeholder="College-Wide"
                                    />
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Venue</Form.Label>
                                    <Form.Control maxLength={120} value={form.venue} onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))} placeholder="e.g. Conference Hall" />
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Chairperson</Form.Label>
                                    <Select2
                                        value={form.chairperson_id}
                                        onChange={(v) => setForm((f) => ({ ...f, chairperson_id: String(v ?? "") }))}
                                        options={empOptions}
                                        isClearable
                                        placeholder="Select chair..."
                                    />
                                </Form.Group>
                            </Col>
                            <Col md={12}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Attendees (optional)</Form.Label>
                                    <Select2
                                        isMulti
                                        value={form.attendee_ids}
                                        onChange={(vals) => setForm((f) => ({ ...f, attendee_ids: Array.isArray(vals) ? vals.map(String) : [] }))}
                                        options={empOptions}
                                        placeholder="Select staff attendees..."
                                    />
                                </Form.Group>
                            </Col>
                            <Col md={12}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Agenda</Form.Label>
                                    <Form.Control as="textarea" rows={2} value={form.agenda} onChange={(e) => setForm((f) => ({ ...f, agenda: e.target.value }))} placeholder="Key discussion points..." />
                                </Form.Group>
                            </Col>
                            <Col md={12}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Minutes &amp; Resolutions</Form.Label>
                                    <Form.Control as="textarea" rows={4} value={form.minutes} onChange={(e) => setForm((f) => ({ ...f, minutes: e.target.value }))} placeholder="Summary of discussions and decisions taken..." />
                                </Form.Group>
                            </Col>
                            <Col md={12}>
                                <Form.Group className="mb-2">
                                    <Form.Label className="small fw-semibold">Signed Minutes / Attendance Sheet Attachment (optional)</Form.Label>
                                    <Form.Control type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.ppt,.pptx" onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)} />
                                    {editing?.has_attachment && !attachmentFile && (
                                        <div className="form-text">Current: {editing.attachment_name}</div>
                                    )}
                                </Form.Group>
                            </Col>
                            {!editing && (
                                <Col md={12}>
                                    <Form.Check
                                        type="switch"
                                        id="meeting-notify"
                                        label="Send in-app notification to selected attendees"
                                        checked={Boolean(form.notify_attendees)}
                                        onChange={(e) => setForm((f) => ({ ...f, notify_attendees: e.target.checked }))}
                                    />
                                </Col>
                            )}
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={saving}>
                            {saving && <Spinner size="sm" className="me-1" />}{editing ? "Update Meeting" : "Save Meeting"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            {/* Minutes & Action Items Modal */}
            <Modal show={Boolean(activeDetail)} onHide={() => setDetail(null)} size="lg" centered>
                {activeDetail && (
                    <>
                        <Modal.Header closeButton>
                            <Modal.Title className="fs-6 fw-bold">{activeDetail.title}</Modal.Title>
                        </Modal.Header>
                        <Modal.Body>
                            <div className="d-flex flex-wrap gap-2 mb-3 small">
                                <Badge bg="primary">{activeDetail.meeting_type_label}</Badge>
                                <Badge bg="light" text="dark" className="border">{activeDetail.department_name}</Badge>
                                <Badge bg="light" text="dark" className="border">{activeDetail.meeting_date}</Badge>
                                {activeDetail.venue && <Badge bg="light" text="dark" className="border">{activeDetail.venue}</Badge>}
                                <Badge bg={(STATUS_META[activeDetail.status] || {}).bg || "secondary"}>
                                    {(STATUS_META[activeDetail.status] || {}).label || activeDetail.status}
                                </Badge>
                            </div>
                            <div className="small text-muted mb-2">
                                <strong>Chairperson:</strong> {activeDetail.chairperson_name} · <strong>Recorded by:</strong> {activeDetail.creator_name}
                            </div>
                            {activeDetail.attendee_names?.length > 0 && (
                                <div className="mb-3">
                                    <div className="small fw-semibold mb-1">Attendees ({activeDetail.attendee_names.length})</div>
                                    <div className="d-flex flex-wrap gap-1">
                                        {activeDetail.attendee_names.map((name, i) => (
                                            <Badge key={i} bg="secondary-subtle" text="secondary" className="fw-normal">{name}</Badge>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {activeDetail.agenda && (
                                <div className="mb-3">
                                    <div className="small fw-semibold">Agenda</div>
                                    <div className="small text-muted" style={{ whiteSpace: "pre-wrap" }}>{activeDetail.agenda}</div>
                                </div>
                            )}
                            <div className="mb-3">
                                <div className="small fw-semibold">Minutes &amp; Resolutions</div>
                                <div className="small border rounded p-2 bg-light" style={{ whiteSpace: "pre-wrap" }}>
                                    {activeDetail.minutes || "No minutes recorded yet."}
                                </div>
                            </div>
                            {activeDetail.has_attachment && (
                                <div className="mb-3">
                                    <a href={`/meetings/${activeDetail.id}/attachment`} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary">
                                        <i className="bi bi-paperclip me-1"></i>{activeDetail.attachment_name || "Download Attachment"}
                                    </a>
                                </div>
                            )}

                            <hr />
                            <div className="small fw-semibold mb-2">
                                <i className="bi bi-check2-square text-primary me-1"></i>Action Items ({activeDetail.action_items?.length || 0})
                            </div>
                            {(activeDetail.action_items || []).length > 0 && (
                                <Table size="sm" responsive className="align-middle mb-3">
                                    <thead className="table-light">
                                        <tr>
                                            <th>Task</th>
                                            <th>Owner</th>
                                            <th>Due</th>
                                            <th>Status</th>
                                            {activeDetail.can_manage && <th className="text-end"></th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {activeDetail.action_items.map((ai) => {
                                            const am = ACTION_STATUS_META[ai.status] || { label: ai.status, bg: "secondary", text: "white" };
                                            return (
                                                <tr key={ai.id}>
                                                    <td className="small">{ai.task}</td>
                                                    <td className="small">{ai.owner_name}</td>
                                                    <td className="small text-nowrap">{ai.due_date || "—"}</td>
                                                    <td>
                                                        <Form.Select
                                                            size="sm"
                                                            value={ai.status}
                                                            onChange={(e) => updateActionStatus(ai, e.target.value)}
                                                            style={{ width: 120 }}
                                                        >
                                                            <option value="open">Open</option>
                                                            <option value="in_progress">In Progress</option>
                                                            <option value="done">Done</option>
                                                        </Form.Select>
                                                    </td>
                                                    {activeDetail.can_manage && (
                                                        <td className="text-end">
                                                            <Button size="sm" variant="link" className="text-danger p-0" onClick={() => deleteActionItem(ai)}>
                                                                <i className="bi bi-trash"></i>
                                                            </Button>
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </Table>
                            )}

                            {activeDetail.can_manage && (
                                <Form onSubmit={submitActionItem} className="border rounded p-2 bg-light no-print">
                                    <div className="small fw-semibold mb-2">Add Follow-Up Action Item</div>
                                    <Row className="g-2">
                                        <Col md={5}>
                                            <Form.Control size="sm" required maxLength={255} placeholder="Action item task..." value={actionForm.data.task} onChange={(e) => actionForm.setData("task", e.target.value)} />
                                        </Col>
                                        <Col md={4}>
                                            <Select2
                                                value={actionForm.data.owner_id}
                                                onChange={(v) => actionForm.setData("owner_id", String(v ?? ""))}
                                                options={empOptions}
                                                isClearable
                                                placeholder="Assign owner..."
                                            />
                                        </Col>
                                        <Col xs={8} md={2}>
                                            <Form.Control size="sm" type="date" value={actionForm.data.due_date} onChange={(e) => actionForm.setData("due_date", e.target.value)} />
                                        </Col>
                                        <Col xs={4} md={1} className="d-grid">
                                            <Button size="sm" type="submit" variant="primary" disabled={actionForm.processing}>+</Button>
                                        </Col>
                                    </Row>
                                </Form>
                            )}
                        </Modal.Body>
                        <Modal.Footer className="no-print">
                            <Button size="sm" variant="outline-secondary" onClick={() => window.print()}>
                                <i className="bi bi-printer me-1"></i>Print
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => setDetail(null)}>Close</Button>
                        </Modal.Footer>
                    </>
                )}
            </Modal>
        </AuthenticatedLayout>
    );
}
