import { Head, router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner } from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const STATUS_META = {
    open: { bg: "danger", label: "Open" },
    in_progress: { bg: "warning", text: "dark", label: "In Progress" },
    resolved: { bg: "success", label: "Resolved" },
    closed: { bg: "secondary", label: "Closed" },
};

const PRIORITY_META = {
    low: { bg: "light", text: "dark" },
    normal: { bg: "info", text: "white" },
    high: { bg: "warning", text: "dark" },
    urgent: { bg: "danger", text: "white" },
};

export default function Index({ tickets = [], stats = {}, assignees = [], canManage = false }) {
    const { auth, flash } = usePage().props;
    const [showNew, setShowNew] = useState(false);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [newForm, setNewForm] = useState({
        category: "it",
        location: "",
        priority: "normal",
        subject: "",
        description: "",
    });
    const [updForm, setUpdForm] = useState({ status: "in_progress", assigned_to: "", resolution_note: "" });

    const submitNew = (e) => {
        e.preventDefault();
        setSaving(true);
        router.post("/helpdesk", newForm, {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => {
                setShowNew(false);
                setNewForm({ category: "it", location: "", priority: "normal", subject: "", description: "" });
            },
        });
    };

    const submitUpdate = (e) => {
        e.preventDefault();
        if (!editing) return;
        setSaving(true);
        router.put(`/helpdesk/${editing.id}`, { ...updForm, assigned_to: updForm.assigned_to || null }, {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => setEditing(null),
        });
    };

    const remove = async (t) => {
        const res = await showConfirmCustom({
            title: `Delete ${t.ticket_number}?`,
            text: "This ticket will be removed permanently.",
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (!res.isConfirmed) return;
        router.delete(`/helpdesk/${t.id}`, { preserveScroll: true });
    };

    const columns = useMemo(
        () => [
            {
                header: "Ticket",
                accessorKey: "ticket_number",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold font-monospace small">{row.original.ticket_number}</div>
                        <div className="text-muted" style={{ fontSize: "0.75rem" }}>{row.original.created_at}</div>
                    </div>
                ),
            },
            {
                header: "Issue",
                accessorKey: "subject",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.subject}</div>
                        <div className="text-muted small">
                            <span className="text-uppercase">{row.original.category}</span> • {row.original.location}
                        </div>
                    </div>
                ),
            },
            {
                header: "Reporter",
                accessorKey: "reporter_name",
                cell: ({ row }) => (
                    <div className="small">
                        <div>{row.original.reporter_name}</div>
                        <div className="text-muted">{row.original.department_name}</div>
                    </div>
                ),
            },
            {
                header: "Priority",
                accessorKey: "priority",
                cell: ({ getValue }) => {
                    const m = PRIORITY_META[getValue()] || PRIORITY_META.normal;
                    return <Badge bg={m.bg} text={m.text}>{String(getValue()).toUpperCase()}</Badge>;
                },
            },
            {
                header: "Status",
                accessorKey: "status",
                cell: ({ row }) => {
                    const m = STATUS_META[row.original.status] || STATUS_META.open;
                    return (
                        <div>
                            <Badge bg={m.bg} text={m.text}>{m.label}</Badge>
                            {row.original.assignee_name && (
                                <div className="text-muted" style={{ fontSize: "0.72rem" }}>{row.original.assignee_name}</div>
                            )}
                        </div>
                    );
                },
            },
            {
                header: "Actions",
                id: "actions",
                enableSorting: false,
                cell: ({ row }) => {
                    const t = row.original;
                    const canDel = auth?.user?.role === "admin" || (t.employee_id === auth?.user?.id && t.status === "open");
                    return (
                        <div className="d-inline-flex gap-1">
                            {canManage && (
                                <Button
                                    size="sm"
                                    variant="outline-primary"
                                    onClick={() => {
                                        setEditing(t);
                                        setUpdForm({
                                            status: t.status,
                                            assigned_to: t.assigned_to ? String(t.assigned_to) : "",
                                            resolution_note: t.resolution_note || "",
                                        });
                                    }}
                                >
                                    <i className="bi bi-pencil-square me-1"></i>Update
                                </Button>
                            )}
                            {canDel && (
                                <Button size="sm" variant="outline-danger" onClick={() => remove(t)}>
                                    <i className="bi bi-trash"></i>
                                </Button>
                            )}
                        </div>
                    );
                },
            },
        ],
        [canManage, auth?.user],
    );

    return (
        <AuthenticatedLayout>
            <Head title="IT & Maintenance Helpdesk" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-life-preserver text-primary me-2"></i>
                        IT &amp; Maintenance Helpdesk
                    </h4>
                    <div className="text-muted small">
                        Report classroom, lab, projector, network, or facility issues and track resolution status.
                    </div>
                </div>
                <Button size="sm" variant="primary" onClick={() => setShowNew(true)}>
                    <i className="bi bi-plus-lg me-1"></i>New Ticket
                </Button>
            </div>

            <Row className="g-2 g-md-3 mb-3">
                <Col xs={6} md={3}>
                    <Card className="border border-light-subtle h-100"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">Open</div>
                        <div className="fs-4 fw-bold text-danger">{stats.open ?? 0}</div>
                    </Card.Body></Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="border border-light-subtle h-100"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">In Progress</div>
                        <div className="fs-4 fw-bold text-warning-emphasis">{stats.in_progress ?? 0}</div>
                    </Card.Body></Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="border border-light-subtle h-100"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">Resolved</div>
                        <div className="fs-4 fw-bold text-success">{stats.resolved ?? 0}</div>
                    </Card.Body></Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="border border-light-subtle h-100"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">Total</div>
                        <div className="fs-4 fw-bold text-primary">{stats.total ?? 0}</div>
                    </Card.Body></Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <DataTable data={tickets} columns={columns} searchPlaceholder="Search ticket, location, issue..." />
                </Card.Body>
            </Card>

            <Modal show={showNew} onHide={() => setShowNew(false)} centered>
                <Modal.Header closeButton><Modal.Title className="fs-6">Submit Helpdesk Ticket</Modal.Title></Modal.Header>
                <Form onSubmit={submitNew}>
                    <Modal.Body>
                        <Row className="g-2 mb-2">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Category</Form.Label>
                                <Form.Select value={newForm.category} onChange={(e) => setNewForm((f) => ({ ...f, category: e.target.value }))}>
                                    <option value="it">IT / Computer</option>
                                    <option value="projector">Projector / AV</option>
                                    <option value="network">Wi-Fi / Network</option>
                                    <option value="electrical">Electrical / AC / Fan</option>
                                    <option value="furniture">Furniture</option>
                                    <option value="plumbing">Plumbing / Water</option>
                                    <option value="other">Other</option>
                                </Form.Select>
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Priority</Form.Label>
                                <Form.Select value={newForm.priority} onChange={(e) => setNewForm((f) => ({ ...f, priority: e.target.value }))}>
                                    <option value="low">Low</option>
                                    <option value="normal">Normal</option>
                                    <option value="high">High</option>
                                    <option value="urgent">Urgent</option>
                                </Form.Select>
                            </Col>
                        </Row>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Room / Lab / Location *</Form.Label>
                            <Form.Control required placeholder="e.g. CS Lab 2, Room 105" value={newForm.location} onChange={(e) => setNewForm((f) => ({ ...f, location: e.target.value }))} />
                        </Form.Group>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Subject *</Form.Label>
                            <Form.Control required placeholder="Short summary of the issue" value={newForm.subject} onChange={(e) => setNewForm((f) => ({ ...f, subject: e.target.value }))} />
                        </Form.Group>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Description *</Form.Label>
                            <Form.Control as="textarea" rows={3} required value={newForm.description} onChange={(e) => setNewForm((f) => ({ ...f, description: e.target.value }))} />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowNew(false)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={saving}>{saving && <Spinner size="sm" className="me-1" />}Submit Ticket</Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal show={Boolean(editing)} onHide={() => setEditing(null)} centered>
                <Modal.Header closeButton><Modal.Title className="fs-6">Update {editing?.ticket_number}</Modal.Title></Modal.Header>
                <Form onSubmit={submitUpdate}>
                    <Modal.Body>
                        <div className="p-2 rounded bg-light border small mb-3">
                            <div className="fw-semibold">{editing?.subject}</div>
                            <div className="text-muted">{editing?.description}</div>
                        </div>
                        <Row className="g-2 mb-2">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Status</Form.Label>
                                <Form.Select value={updForm.status} onChange={(e) => setUpdForm((f) => ({ ...f, status: e.target.value }))}>
                                    <option value="open">Open</option>
                                    <option value="in_progress">In Progress</option>
                                    <option value="resolved">Resolved</option>
                                    <option value="closed">Closed</option>
                                </Form.Select>
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Assign To</Form.Label>
                                <Select2
                                    value={updForm.assigned_to}
                                    onChange={(v) => setUpdForm((f) => ({ ...f, assigned_to: v || "" }))}
                                    options={assignees.map((a) => ({ value: String(a.id), label: a.name }))}
                                    placeholder="Unassigned"
                                    isClearable
                                />
                            </Col>
                        </Row>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Resolution / Status Note</Form.Label>
                            <Form.Control as="textarea" rows={3} value={updForm.resolution_note} onChange={(e) => setUpdForm((f) => ({ ...f, resolution_note: e.target.value }))} />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={saving}>Save Update</Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
