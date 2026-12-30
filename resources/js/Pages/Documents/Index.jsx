import { Head, Link, router, useForm, usePage } from "@inertiajs/react";
import { useState } from "react";
import { Badge, Button, Card, Form, Modal, Table } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Index({ documents = [], employees = [], docTypes = {}, canIssue = false, canDelete = false }) {
    const { flash } = usePage().props;
    const [showNew, setShowNew] = useState(false);
    const form = useForm({
        doc_type: "on_duty_order",
        employee_id: "",
        purpose: "",
        effective_date: new Date().toISOString().slice(0, 10),
    });

    const submit = (e) => {
        e.preventDefault();
        form.post("/documents", { onSuccess: () => setShowNew(false) });
    };

    const removeDocument = async (d) => {
        const res = await showConfirmCustom({
            title: "Delete Certificate?",
            text: `Permanently delete ${d.reference_no} (${d.employee_name})? Its QR verification link will stop validating.`,
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (!res.isConfirmed) return;
        router.delete(`/documents/${d.id}`, { preserveScroll: true });
    };

    return (
        <AuthenticatedLayout>
            <Head title="Digital Certificate & Order Studio" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-file-earmark-lock2 text-primary me-2"></i>
                        Digital Letter &amp; QR-Verifiable Certificate Studio
                    </h4>
                    <div className="text-muted small">
                        Issue SHA-256 signed On-Duty orders, Service Certificates, Salary Certificates, and Exam Duty orders with public QR authenticity verification.
                    </div>
                </div>
                {canIssue && (
                    <Button size="sm" variant="primary" onClick={() => setShowNew(true)}>
                        <i className="bi bi-plus-lg me-1"></i>Issue Digital Document
                    </Button>
                )}
            </div>

            <Card>
                <Card.Body className="p-0">
                    <div className="table-responsive">
                        <Table hover className="align-middle mb-0">
                            <thead className="table-light">
                                <tr>
                                    <th>Reference</th>
                                    <th>Document</th>
                                    <th>Employee</th>
                                    <th>SHA-256 Seal</th>
                                    <th>Issued</th>
                                    <th className="text-end">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {documents.length === 0 ? (
                                    <tr><td colSpan={6} className="text-center text-muted py-5">No digital certificates issued yet.</td></tr>
                                ) : (
                                    documents.map((d) => (
                                        <tr key={d.id}>
                                            <td className="font-monospace small fw-semibold">{d.reference_no}</td>
                                            <td>
                                                <div className="fw-semibold small">{d.doc_label}</div>
                                                <div className="text-muted" style={{ fontSize: "0.72rem" }}>By {d.issuer_name}</div>
                                            </td>
                                            <td className="small">
                                                <div className="fw-semibold">{d.employee_name}</div>
                                                <div className="text-muted">{d.department_name}</div>
                                            </td>
                                            <td><Badge bg="dark" className="font-monospace">{d.short_checksum}…</Badge></td>
                                            <td className="small text-nowrap">{d.issued_at}</td>
                                            <td className="text-end text-nowrap">
                                                <Link href={`/documents/${d.id}`} className="btn btn-sm btn-outline-primary me-1">
                                                    <i className="bi bi-printer me-1"></i>Open / Print
                                                </Link>
                                                <a href={d.verify_url} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-success me-1">
                                                    Verify
                                                </a>
                                                {canDelete && (
                                                    <Button size="sm" variant="outline-danger" title="Delete Certificate" onClick={() => removeDocument(d)}>
                                                        <i className="bi bi-trash"></i>
                                                    </Button>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </Table>
                    </div>
                </Card.Body>
            </Card>

            <Modal show={showNew} onHide={() => setShowNew(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">Issue Signed Digital Document</Modal.Title>
                </Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Document Type *</Form.Label>
                            <Form.Select value={form.data.doc_type} onChange={(e) => form.setData("doc_type", e.target.value)}>
                                {Object.entries(docTypes).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                            </Form.Select>
                        </Form.Group>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Employee *</Form.Label>
                            <Select2
                                value={form.data.employee_id}
                                onChange={(v) => form.setData("employee_id", String(v ?? ""))}
                                options={employees.map((e) => ({ value: String(e.id), label: `${e.name} (${e.emp_id})` }))}
                                placeholder="Select employee..."
                            />
                        </Form.Group>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Effective Date</Form.Label>
                            <Form.Control type="date" value={form.data.effective_date} onChange={(e) => form.setData("effective_date", e.target.value)} />
                        </Form.Group>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Purpose / Remarks</Form.Label>
                            <Form.Control as="textarea" rows={3} maxLength={500} value={form.data.purpose} onChange={(e) => form.setData("purpose", e.target.value)} placeholder="e.g. Attending University Board of Studies Meeting" />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowNew(false)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={form.processing}>Issue &amp; Sign</Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
