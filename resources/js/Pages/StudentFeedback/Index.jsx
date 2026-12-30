import { Head, router, useForm, usePage } from "@inertiajs/react";
import axios from "axios";
import { useMemo, useState } from "react";
import {
    Badge,
    Button,
    Card,
    Col,
    Form,
    Modal,
    Row,
    Spinner,
} from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import TotpQrCode from "../../Components/TotpQrCode";
import { showConfirm, toast } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const atrBadge = (status) => {
    if (status === "closed") return <Badge bg="success">ATR Closed</Badge>;
    if (status === "reviewed") return <Badge bg="primary">ATR Reviewed</Badge>;
    return <Badge bg="warning" text="dark">ATR Open</Badge>;
};

export default function Index({
    campaigns = [],
    stats = {},
    classes = [],
    subjects = [],
    employees = [],
    departments = [],
    departmentId = "",
    semesterFilter = "",
    canCreate = false,
    canFilterDept = false,
    defaultSemester = "Odd",
}) {
    const { flash } = usePage().props;
    const [showCreate, setShowCreate] = useState(false);
    const [editingCampaign, setEditingCampaign] = useState(null);
    const [qrTarget, setQrTarget] = useState(null);
    const [atrTarget, setAtrTarget] = useState(null);
    const [commentsTarget, setCommentsTarget] = useState(null);
    const [comments, setComments] = useState([]);
    const [commentsLoading, setCommentsLoading] = useState(false);

    const createForm = useForm({
        title: `Student Feedback — ${defaultSemester} Sem`,
        semester: defaultSemester,
        class_id: "",
        subject_id: "",
        employee_id: "",
        expires_at: "",
        max_responses: "120",
    });

    const atrForm = useForm({
        atr_status: "reviewed",
        atr_notes: "",
    });

    const navigate = (next) => {
        router.get(
            "/student-feedback",
            {
                department_id: next.department_id ?? departmentId,
                semester: next.semester ?? semesterFilter,
            },
            { preserveState: true, replace: true },
        );
    };

    const openCreate = () => {
        setEditingCampaign(null);
        createForm.clearErrors();
        createForm.setData({
            title: `Student Feedback — ${defaultSemester} Sem`,
            semester: defaultSemester,
            class_id: "",
            subject_id: "",
            employee_id: "",
            expires_at: "",
            max_responses: "120",
        });
        setShowCreate(true);
    };

    const openEditCampaign = (c) => {
        setEditingCampaign(c);
        createForm.clearErrors();
        createForm.setData({
            title: c.title || "",
            semester: c.semester || defaultSemester,
            class_id: c.class_id ? String(c.class_id) : "",
            subject_id: c.subject_id ? String(c.subject_id) : "",
            employee_id: c.employee_id ? String(c.employee_id) : "",
            expires_at: c.expires_at || "",
            max_responses: String(c.max_responses || 120),
        });
        setShowCreate(true);
    };

    const submitCreate = (e) => {
        e.preventDefault();
        const opts = {
            preserveScroll: true,
            onSuccess: () => {
                setShowCreate(false);
                setEditingCampaign(null);
                createForm.reset();
            },
        };
        if (editingCampaign) {
            createForm.put(`/student-feedback/${editingCampaign.id}`, opts);
        } else {
            createForm.post("/student-feedback", opts);
        }
    };

    const openAtr = (c) => {
        atrForm.clearErrors();
        atrForm.setData({
            atr_status: c.atr_status === "open" ? "reviewed" : c.atr_status,
            atr_notes: c.atr_notes || "",
        });
        setAtrTarget(c);
    };

    const submitAtr = (e) => {
        e.preventDefault();
        if (!atrTarget) return;
        atrForm.post(`/student-feedback/${atrTarget.id}/atr`, {
            preserveScroll: true,
            onSuccess: () => setAtrTarget(null),
        });
    };

    const openComments = async (c) => {
        setCommentsTarget(c);
        setComments([]);
        setCommentsLoading(true);
        try {
            const res = await axios.get(`/student-feedback/${c.id}/comments`);
            setComments(Array.isArray(res.data?.comments) ? res.data.comments : []);
        } finally {
            setCommentsLoading(false);
        }
    };

    const copyLink = async (url) => {
        try {
            await navigator.clipboard.writeText(url);
            toast.fire({ icon: "success", title: "Feedback link copied!" });
        } catch {
            toast.fire({ icon: "info", title: url });
        }
    };

    const deleteCampaign = (c) => {
        showConfirm("Delete Campaign?", `Delete "${c.title}" and all anonymous responses?`).then((r) => {
            if (r.isConfirmed) {
                router.delete(`/student-feedback/${c.id}`, { preserveScroll: true });
            }
        });
    };

    const columns = useMemo(
        () => [
            {
                header: "Course & Faculty",
                accessorKey: "subject_name",
                cell: ({ row }) => {
                    const c = row.original;
                    return (
                        <div>
                            <div className="fw-semibold">{c.subject_code ? `${c.subject_code} — ` : ""}{c.subject_name}</div>
                            <div className="text-muted small">
                                {c.class_name} • {c.employee_name}
                            </div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                                {c.title} • {c.semester} Sem
                            </div>
                        </div>
                    );
                },
            },
            {
                header: "Status",
                accessorKey: "is_open",
                cell: ({ row }) => {
                    const c = row.original;
                    return (
                        <div>
                            <Badge bg={c.is_open ? "success" : "secondary"}>
                                {c.is_open ? "Open" : "Closed"}
                            </Badge>
                            {c.expires_at && (
                                <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                                    Till {c.expires_at}
                                </div>
                            )}
                        </div>
                    );
                },
            },
            {
                header: "Responses",
                accessorKey: "responses_count",
                cell: ({ row }) => (
                    <span className="fw-semibold">
                        {row.original.responses_count}
                        <span className="text-muted fw-normal small"> / {row.original.max_responses}</span>
                    </span>
                ),
            },
            {
                header: "Avg Rating",
                accessorKey: "avg_overall",
                cell: ({ row }) => {
                    const c = row.original;
                    if (c.avg_overall === null) return <span className="text-muted small">No data</span>;
                    const v = Number(c.avg_overall);
                    return (
                        <div>
                            <Badge bg={v >= 4 ? "success" : v >= 3 ? "warning" : "danger"} text={v >= 3 && v < 4 ? "dark" : "white"}>
                                {v.toFixed(2)} / 5
                            </Badge>
                            <div className="text-muted" style={{ fontSize: "0.68rem" }}>
                                K:{c.avg_knowledge} P:{c.avg_punctuality} C:{c.avg_communication} S:{c.avg_syllabus} M:{c.avg_mentoring}
                            </div>
                        </div>
                    );
                },
            },
            {
                header: "ATR",
                accessorKey: "atr_status",
                cell: ({ row }) => (
                    <div>
                        {atrBadge(row.original.atr_status)}
                        {row.original.atr_notes && (
                            <div className="text-muted small mt-1" style={{ maxWidth: 160 }}>
                                {row.original.atr_notes}
                            </div>
                        )}
                    </div>
                ),
            },
            {
                header: "Actions",
                id: "actions",
                cell: ({ row }) => {
                    const c = row.original;
                    return (
                        <div className="d-flex flex-wrap gap-1">
                            <Button size="sm" variant="outline-primary" title="QR Code & Share Link" onClick={() => setQrTarget(c)}>
                                <i className="bi bi-qr-code"></i>
                            </Button>
                            <Button size="sm" variant="outline-secondary" title="View Anonymous Comments" onClick={() => openComments(c)}>
                                <i className="bi bi-chat-text"></i>
                            </Button>
                            {c.can_manage && (
                                <>
                                    <Button size="sm" variant="outline-secondary" title="Edit Campaign" onClick={() => openEditCampaign(c)}>
                                        <i className="bi bi-pencil"></i>
                                    </Button>
                                    <Button size="sm" variant="outline-success" title="Record Action Taken Report (ATR)" onClick={() => openAtr(c)}>
                                        <i className="bi bi-journal-check"></i>
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline-warning"
                                        title={c.is_active ? "Close Link" : "Reopen Link"}
                                        onClick={() => router.post(`/student-feedback/${c.id}/toggle`, {}, { preserveScroll: true })}
                                    >
                                        <i className={`bi bi-${c.is_active ? "pause-circle" : "play-circle"}`}></i>
                                    </Button>
                                    <Button size="sm" variant="outline-danger" title="Delete" onClick={() => deleteCampaign(c)}>
                                        <i className="bi bi-trash"></i>
                                    </Button>
                                </>
                            )}
                        </div>
                    );
                },
            },
        ],
        [],
    );

    return (
        <AuthenticatedLayout>
            <Head title="Anonymous Student Feedback & ATR" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-chat-square-heart text-primary me-2"></i>
                        Anonymous Student Feedback &amp; ATR
                    </h4>
                    <div className="text-muted small">
                        Share QR/token links with students (no login required, anonymous duplicate check) and document HOD/Principal Action Taken Reports.
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    <a
                        href={`/student-feedback/export?department_id=${encodeURIComponent(departmentId)}`}
                        className="btn btn-sm btn-outline-success"
                    >
                        <i className="bi bi-download me-1"></i>Export ATR CSV
                    </a>
                    {canCreate && (
                        <Button size="sm" variant="primary" onClick={openCreate}>
                            <i className="bi bi-plus-lg me-1"></i>New Feedback Link
                        </Button>
                    )}
                </div>
            </div>

            <Row className="g-2 g-md-3 mb-3">
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">Campaigns</div>
                            <div className="fs-4 fw-bold text-primary">
                                {stats.active || 0}
                                <span className="fs-6 fw-normal text-muted"> / {stats.campaigns || 0}</span>
                            </div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>Currently open</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">Responses</div>
                            <div className="fs-4 fw-bold text-success">{stats.responses || 0}</div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>Anonymous submissions</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">Average Rating</div>
                            <div className="fs-4 fw-bold text-info">
                                {stats.avg_score !== null && stats.avg_score !== undefined ? `${Number(stats.avg_score).toFixed(2)} / 5` : "—"}
                            </div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>Across scored courses</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">Pending ATR</div>
                            <div className="fs-4 fw-bold text-warning-emphasis">{stats.atr_pending || 0}</div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>Awaiting review notes</div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Header className="bg-white border-bottom d-flex flex-wrap justify-content-end gap-2">
                    <Form.Select
                        size="sm"
                        style={{ width: 140 }}
                        value={semesterFilter}
                        onChange={(e) => navigate({ semester: e.target.value })}
                    >
                        <option value="">All Semesters</option>
                        <option value="Odd">Odd</option>
                        <option value="Even">Even</option>
                    </Form.Select>
                    {canFilterDept && (
                        <div style={{ minWidth: 210 }}>
                            <Select2
                                value={departmentId || ""}
                                onChange={(v) => navigate({ department_id: v || "" })}
                                options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
                                placeholder="All Departments"
                                isClearable
                            />
                        </div>
                    )}
                </Card.Header>
                <Card.Body>
                    <DataTable data={campaigns} columns={columns} searchPlaceholder="Search course, class, faculty..." />
                </Card.Body>
            </Card>

            {/* Create / Edit Campaign Modal */}
            <Modal show={showCreate} onHide={() => { setShowCreate(false); setEditingCampaign(null); }} size="lg" centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">
                        {editingCampaign ? "Edit Feedback Campaign" : "Create Anonymous Feedback Link"}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitCreate}>
                    <Modal.Body>
                        <Row className="g-3">
                            <Col md={8}>
                                <Form.Label className="small fw-semibold">Campaign Title *</Form.Label>
                                <Form.Control
                                    required
                                    maxLength={160}
                                    value={createForm.data.title}
                                    onChange={(e) => createForm.setData("title", e.target.value)}
                                />
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Semester *</Form.Label>
                                <Form.Select
                                    value={createForm.data.semester}
                                    onChange={(e) => createForm.setData("semester", e.target.value)}
                                >
                                    <option value="Odd">Odd</option>
                                    <option value="Even">Even</option>
                                </Form.Select>
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Class *</Form.Label>
                                <Select2
                                    value={createForm.data.class_id}
                                    onChange={(v) => createForm.setData("class_id", String(v ?? ""))}
                                    options={classes.map((c) => ({ value: String(c.id), label: `${c.name} ${c.year || ""}`.trim() }))}
                                    placeholder="Select class..."
                                />
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Subject *</Form.Label>
                                <Select2
                                    value={createForm.data.subject_id}
                                    onChange={(v) => createForm.setData("subject_id", String(v ?? ""))}
                                    options={subjects.map((s) => ({ value: String(s.id), label: `${s.code} — ${s.name}` }))}
                                    placeholder="Select subject..."
                                />
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Faculty *</Form.Label>
                                <Select2
                                    value={createForm.data.employee_id}
                                    onChange={(v) => createForm.setData("employee_id", String(v ?? ""))}
                                    options={employees.map((e) => ({ value: String(e.id), label: `${e.name} (${e.emp_id})` }))}
                                    placeholder="Select faculty..."
                                />
                            </Col>
                            <Col xs={6} md={6}>
                                <Form.Label className="small fw-semibold">Expiry Date (optional)</Form.Label>
                                <Form.Control
                                    type="date"
                                    value={createForm.data.expires_at}
                                    onChange={(e) => createForm.setData("expires_at", e.target.value)}
                                />
                            </Col>
                            <Col xs={6} md={6}>
                                <Form.Label className="small fw-semibold">Max Responses</Form.Label>
                                <Form.Control
                                    type="number"
                                    min={1}
                                    max={1000}
                                    value={createForm.data.max_responses}
                                    onChange={(e) => createForm.setData("max_responses", e.target.value)}
                                />
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => { setShowCreate(false); setEditingCampaign(null); }}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={createForm.processing}>
                            {createForm.processing ? "Saving..." : editingCampaign ? "Update Campaign" : "Create Feedback Link"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            {/* QR Code & Share Modal */}
            <Modal show={Boolean(qrTarget)} onHide={() => setQrTarget(null)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">Share Student Feedback QR Code</Modal.Title>
                </Modal.Header>
                <Modal.Body className="text-center">
                    {qrTarget && (
                        <>
                            <div className="fw-bold">{qrTarget.subject_code} — {qrTarget.subject_name}</div>
                            <div className="text-muted small mb-3">
                                {qrTarget.class_name} • {qrTarget.employee_name}
                            </div>
                            <TotpQrCode uri={qrTarget.feedback_url} size={210} />
                            <Form.Control
                                readOnly
                                size="sm"
                                className="text-center mb-2"
                                value={qrTarget.feedback_url}
                            />
                            <div className="d-flex justify-content-center gap-2">
                                <Button size="sm" variant="primary" onClick={() => copyLink(qrTarget.feedback_url)}>
                                    <i className="bi bi-clipboard me-1"></i>Copy Link
                                </Button>
                                <a href={qrTarget.feedback_url} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-secondary">
                                    <i className="bi bi-box-arrow-up-right me-1"></i>Open Form
                                </a>
                            </div>
                        </>
                    )}
                </Modal.Body>
            </Modal>

            {/* ATR Modal */}
            <Modal show={Boolean(atrTarget)} onHide={() => setAtrTarget(null)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">Action Taken Report (ATR)</Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitAtr}>
                    <Modal.Body>
                        {atrTarget && (
                            <div className="mb-3 p-2 bg-light rounded border small">
                                <div className="fw-semibold">{atrTarget.subject_code} — {atrTarget.subject_name}</div>
                                <div className="text-muted">
                                    {atrTarget.employee_name} • {atrTarget.responses_count} responses
                                    {atrTarget.avg_overall !== null ? ` • Avg ${Number(atrTarget.avg_overall).toFixed(2)}/5` : ""}
                                </div>
                            </div>
                        )}
                        <Form.Group className="mb-3">
                            <Form.Label className="small fw-semibold">ATR Status *</Form.Label>
                            <Form.Select
                                value={atrForm.data.atr_status}
                                onChange={(e) => atrForm.setData("atr_status", e.target.value)}
                            >
                                <option value="open">Open</option>
                                <option value="reviewed">Reviewed</option>
                                <option value="closed">Closed (Action Complete)</option>
                            </Form.Select>
                        </Form.Group>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Observations &amp; Action Taken *</Form.Label>
                            <Form.Control
                                as="textarea"
                                rows={4}
                                required
                                maxLength={3000}
                                value={atrForm.data.atr_notes}
                                onChange={(e) => atrForm.setData("atr_notes", e.target.value)}
                                placeholder="Document feedback summary, counseling, mentoring, or corrective actions..."
                            />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setAtrTarget(null)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="success" disabled={atrForm.processing}>
                            {atrForm.processing ? "Saving..." : "Save ATR"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            {/* Anonymous Comments Modal */}
            <Modal show={Boolean(commentsTarget)} onHide={() => setCommentsTarget(null)} centered size="lg">
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">
                        Anonymous Student Comments {commentsTarget ? `— ${commentsTarget.subject_code}` : ""}
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body style={{ maxHeight: 420, overflowY: "auto" }}>
                    {commentsLoading ? (
                        <div className="text-center py-4"><Spinner size="sm" /> Loading comments...</div>
                    ) : comments.length === 0 ? (
                        <div className="text-center text-muted py-4">No written comments submitted yet.</div>
                    ) : (
                        comments.map((cm) => (
                            <div key={cm.id} className="border rounded p-2 mb-2 bg-light-subtle">
                                <div className="d-flex justify-content-between small mb-1">
                                    <Badge bg={cm.overall_score >= 4 ? "success" : cm.overall_score >= 3 ? "warning" : "danger"} text={cm.overall_score >= 3 && cm.overall_score < 4 ? "dark" : "white"}>
                                        {Number(cm.overall_score).toFixed(2)} / 5
                                    </Badge>
                                    <span className="text-muted">{cm.date}</span>
                                </div>
                                <div className="small">{cm.comment}</div>
                            </div>
                        ))
                    )}
                </Modal.Body>
            </Modal>
        </AuthenticatedLayout>
    );
}
