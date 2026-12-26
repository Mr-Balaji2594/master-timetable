import { Head, router, usePage } from "@inertiajs/react";
import { useState } from "react";
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner, Table } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Index({ delegations = [], hods = [], staff = [], departments = [] }) {
    const { flash } = usePage().props;
    const today = new Date().toISOString().slice(0, 10);
    const [show, setShow] = useState(false);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const emptyForm = {
        from_employee_id: "",
        to_employee_id: "",
        department_id: "",
        starts_on: today,
        ends_on: today,
        reason: "",
    };
    const [form, setForm] = useState(emptyForm);

    const openNew = () => {
        setEditing(null);
        setForm(emptyForm);
        setShow(true);
    };

    const openEdit = (d) => {
        setEditing(d);
        setForm({
            from_employee_id: d.from_employee_id ? String(d.from_employee_id) : "",
            to_employee_id: d.to_employee_id ? String(d.to_employee_id) : "",
            department_id: d.department_id ? String(d.department_id) : "",
            starts_on: d.starts_on || today,
            ends_on: d.ends_on || today,
            reason: d.reason || "",
        });
        setShow(true);
    };

    const submit = (e) => {
        e.preventDefault();
        setSaving(true);
        const payload = { ...form, department_id: form.department_id || null };
        const opts = {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => {
                setShow(false);
                setEditing(null);
                setForm(emptyForm);
            },
        };
        if (editing) {
            router.put(`/delegations/${editing.id}`, payload, opts);
        } else {
            router.post("/delegations", payload, opts);
        }
    };

    const remove = async (d) => {
        const res = await showConfirmCustom({
            title: "Delete Delegation?",
            text: `Remove delegation from ${d.from_name} to ${d.to_name}?`,
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (!res.isConfirmed) return;
        router.delete(`/delegations/${d.id}`, { preserveScroll: true });
    };

    return (
        <AuthenticatedLayout>
            <Head title="Acting HOD Delegations" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-person-badge text-primary me-2"></i>
                        Acting HOD Delegations
                    </h4>
                    <div className="text-muted small">
                        Temporarily delegate an HOD&apos;s department scope so Leave, Lesson Plan, and Timetable reviews don&apos;t miss the approval window.
                    </div>
                </div>
                <Button size="sm" variant="primary" onClick={openNew}>
                    <i className="bi bi-plus-lg me-1"></i>New Delegation
                </Button>
            </div>

            <Card>
                <Card.Body className="p-0">
                    {delegations.length === 0 ? (
                        <div className="text-center text-muted py-5">No delegations configured yet.</div>
                    ) : (
                        <Table responsive hover className="mb-0 align-middle">
                            <thead className="table-light">
                                <tr>
                                    <th className="ps-3">From HOD</th>
                                    <th>Acting Delegate</th>
                                    <th>Department</th>
                                    <th>Date Range</th>
                                    <th>Status</th>
                                    <th className="text-end pe-3">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {delegations.map((d) => (
                                    <tr key={d.id}>
                                        <td className="ps-3">
                                            <div className="fw-semibold">{d.from_name}</div>
                                            <div className="text-muted small">{d.from_emp_id}</div>
                                        </td>
                                        <td>
                                            <div className="fw-semibold text-primary">{d.to_name}</div>
                                            <div className="text-muted small">{d.to_emp_id}</div>
                                        </td>
                                        <td>{d.department_name}</td>
                                        <td className="small">{d.starts_on} → {d.ends_on}</td>
                                        <td>
                                            {d.is_current ? (
                                                <Badge bg="success">Active Now</Badge>
                                            ) : d.is_active ? (
                                                <Badge bg="info">Scheduled / Past</Badge>
                                            ) : (
                                                <Badge bg="secondary">Revoked</Badge>
                                            )}
                                        </td>
                                        <td className="text-end pe-3">
                                            <div className="d-inline-flex gap-1">
                                                <Button size="sm" variant="outline-secondary" title="Edit Delegation" onClick={() => openEdit(d)}>
                                                    <i className="bi bi-pencil"></i>
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant={d.is_active ? "outline-warning" : "outline-success"}
                                                    onClick={() => router.post(`/delegations/${d.id}/toggle`, {}, { preserveScroll: true })}
                                                >
                                                    {d.is_active ? "Revoke" : "Activate"}
                                                </Button>
                                                <Button size="sm" variant="outline-danger" onClick={() => remove(d)}>
                                                    <i className="bi bi-trash"></i>
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => { setShow(false); setEditing(null); }} centered>
                <Modal.Header closeButton><Modal.Title className="fs-6">{editing ? "Edit Acting HOD Delegation" : "Assign Acting HOD"}</Modal.Title></Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">From HOD (absent) *</Form.Label>
                            <Select2
                                value={form.from_employee_id}
                                onChange={(v) => setForm((f) => ({ ...f, from_employee_id: String(v ?? "") }))}
                                options={hods.map((h) => ({ value: String(h.id), label: `${h.name} (${h.emp_id})` }))}
                                placeholder="Select HOD..."
                            />
                        </Form.Group>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">To Acting Staff *</Form.Label>
                            <Select2
                                value={form.to_employee_id}
                                onChange={(v) => setForm((f) => ({ ...f, to_employee_id: String(v ?? "") }))}
                                options={staff.filter((s) => String(s.id) !== form.from_employee_id).map((s) => ({ value: String(s.id), label: `${s.name} (${s.emp_id} • ${s.role})` }))}
                                placeholder="Select delegate..."
                            />
                        </Form.Group>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Specific Department (optional)</Form.Label>
                            <Select2
                                value={form.department_id}
                                onChange={(v) => setForm((f) => ({ ...f, department_id: String(v ?? "") }))}
                                options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
                                isClearable
                                placeholder="Default: HOD's department"
                            />
                        </Form.Group>
                        <Row className="g-2 mb-2">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Starts On *</Form.Label>
                                <Form.Control type="date" required value={form.starts_on} onChange={(e) => setForm((f) => ({ ...f, starts_on: e.target.value }))} />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Ends On *</Form.Label>
                                <Form.Control type="date" required value={form.ends_on} onChange={(e) => setForm((f) => ({ ...f, ends_on: e.target.value }))} />
                            </Col>
                        </Row>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Reason (optional)</Form.Label>
                            <Form.Control maxLength={255} placeholder="e.g. HOD on medical leave" value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => { setShow(false); setEditing(null); }}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={saving || !form.from_employee_id || !form.to_employee_id}>
                            {saving && <Spinner size="sm" className="me-1" />}{editing ? "Update" : "Save"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
