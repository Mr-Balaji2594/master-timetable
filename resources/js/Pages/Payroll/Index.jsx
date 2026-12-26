import { Head, Link, router, usePage } from "@inertiajs/react";
import { useState } from "react";
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner, Table } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const fmtMoney = (n) =>
    "₹" +
    Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

const statusBadge = {
    draft: { bg: "warning", text: "dark", label: "Draft" },
    finalized: { bg: "info", text: "white", label: "Finalized" },
    paid: { bg: "success", text: "white", label: "Paid" },
};

export default function Index({
    runs = [],
    stats = {},
    defaultWorkingDays = 26,
    defaultSubBonus = 0,
    canEdit = false,
    canApprove = false,
    isAdmin = false,
}) {
    const { flash, settings } = usePage().props;
    const myPayslipsEnabled = settings?.my_payslips_enabled !== false;
    const currentMonth = (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    })();

    const [showGen, setShowGen] = useState(false);
    const [genForm, setGenForm] = useState({
        month: currentMonth,
        working_days: "",
        per_sub_bonus: String(defaultSubBonus ?? 0),
        notes: "",
    });
    const [submitting, setSubmitting] = useState(false);

    const handleGenerate = (e) => {
        e.preventDefault();
        setSubmitting(true);
        router.post("/payroll/generate", genForm, {
            onFinish: () => setSubmitting(false),
            onSuccess: () => setShowGen(false),
        });
    };

    const deleteRun = async (run) => {
        const res = await showConfirmCustom({
            title: `Delete ${run.month_label}?`,
            text: "This draft payroll run and its items will be removed.",
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (!res.isConfirmed) return;
        router.delete(`/payroll/runs/${run.id}`);
    };

    return (
        <AuthenticatedLayout>
            <Head title="Payroll Management" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-wallet2 text-primary me-2"></i>
                        Payroll Management
                    </h4>
                    <div className="text-muted small">
                        Generate monthly payroll using salary structures, approved LOP days, and completed substitutions.
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    {isAdmin && (
                        <Link href="/settings#payroll" className="btn btn-sm btn-outline-secondary">
                            <i className="bi bi-sliders2 me-1"></i>Settings
                        </Link>
                    )}
                    {myPayslipsEnabled && (
                        <Link href="/my-payslips" className="btn btn-sm btn-outline-secondary">
                            <i className="bi bi-receipt me-1"></i>My Payslips
                        </Link>
                    )}
                    {canEdit && (
                        <>
                            <Link href="/payroll/structures" className="btn btn-sm btn-outline-primary">
                                <i className="bi bi-sliders me-1"></i>Salary Structures
                            </Link>
                            <Button size="sm" variant="primary" onClick={() => setShowGen(true)}>
                                <i className="bi bi-plus-lg me-1"></i>Generate Payroll
                            </Button>
                        </>
                    )}
                </div>
            </div>

            <Row className="g-3 mb-3">
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Payroll Runs</div>
                            <div className="fs-4 fw-bold mt-1">{stats.totalRuns ?? 0}</div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                                {stats.paidRuns ?? 0} paid
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Salaries Configured</div>
                            <div className="fs-4 fw-bold text-primary mt-1">
                                {stats.configuredCount ?? 0} / {stats.activeEmployees ?? 0}
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Latest Net Payroll</div>
                            <div className="fs-5 fw-bold text-success mt-1">{fmtMoney(stats.latestNet)}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Pending Setup</div>
                            <div className="fs-4 fw-bold text-warning-emphasis mt-1">
                                {Math.max(0, (stats.activeEmployees ?? 0) - (stats.configuredCount ?? 0))}
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Header className="bg-white py-2.5 fw-semibold">
                    <i className="bi bi-calendar-range text-primary me-2"></i>
                    Monthly Payroll Runs
                </Card.Header>
                <Card.Body className="p-0">
                    {runs.length === 0 ? (
                        <div className="text-center text-muted py-5">
                            No payroll runs yet. Configure <strong>Salary Structures</strong> first, then click <strong>Generate Payroll</strong>.
                        </div>
                    ) : (
                        <Table hover responsive className="mb-0 align-middle">
                            <thead className="table-light">
                                <tr>
                                    <th className="ps-3">Month</th>
                                    <th>Staff</th>
                                    <th>Working Days</th>
                                    <th>Gross</th>
                                    <th>Deductions</th>
                                    <th>Net Pay</th>
                                    <th>Status</th>
                                    <th className="text-end pe-3">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {runs.map((run) => {
                                    const meta = statusBadge[run.status] || statusBadge.draft;
                                    return (
                                        <tr key={run.id}>
                                            <td className="ps-3">
                                                <div className="fw-semibold">{run.month_label}</div>
                                                <div className="text-muted small">{run.month}</div>
                                            </td>
                                            <td>{run.employee_count}</td>
                                            <td>{run.working_days}</td>
                                            <td>{fmtMoney(run.total_gross)}</td>
                                            <td className="text-danger">{fmtMoney(run.total_deductions)}</td>
                                            <td className="fw-semibold text-success">{fmtMoney(run.total_net)}</td>
                                            <td>
                                                <Badge bg={meta.bg} text={meta.text}>
                                                    {meta.label}
                                                </Badge>
                                            </td>
                                            <td className="text-end pe-3">
                                                <div className="d-inline-flex gap-2">
                                                    <Link href={`/payroll/runs/${run.id}`} className="btn btn-sm btn-outline-primary">
                                                        <i className="bi bi-eye me-1"></i>View
                                                    </Link>
                                                    <a href={`/payroll/runs/${run.id}/export`} className="btn btn-sm btn-outline-success" title="Export CSV">
                                                        <i className="bi bi-download"></i>
                                                    </a>
                                                    {isAdmin && run.status === "draft" && (
                                                        <Button size="sm" variant="outline-danger" onClick={() => deleteRun(run)}>
                                                            <i className="bi bi-trash"></i>
                                                        </Button>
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

            <Modal show={showGen} onHide={() => setShowGen(false)}>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-calculator text-primary me-2"></i>
                        Generate Monthly Payroll
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={handleGenerate}>
                    <Modal.Body>
                        <Form.Group className="mb-3">
                            <Form.Label className="small fw-semibold">Payroll Month *</Form.Label>
                            <Form.Control
                                type="month"
                                required
                                value={genForm.month}
                                onChange={(e) => setGenForm((f) => ({ ...f, month: e.target.value }))}
                            />
                        </Form.Group>
                        <Row className="g-2 mb-3">
                            <Col sm={6}>
                                <Form.Group>
                                    <Form.Label className="small fw-semibold">Working Days (optional)</Form.Label>
                                    <Form.Control
                                        type="number"
                                        min={1}
                                        max={31}
                                        placeholder="Auto from calendar"
                                        value={genForm.working_days}
                                        onChange={(e) => setGenForm((f) => ({ ...f, working_days: e.target.value }))}
                                    />
                                    <Form.Text className="text-muted">Defaults to Academic Calendar count (or {defaultWorkingDays}).</Form.Text>
                                </Form.Group>
                            </Col>
                            <Col sm={6}>
                                <Form.Group>
                                    <Form.Label className="small fw-semibold">Bonus / Substitution (₹)</Form.Label>
                                    <Form.Control
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={genForm.per_sub_bonus}
                                        onChange={(e) => setGenForm((f) => ({ ...f, per_sub_bonus: e.target.value }))}
                                    />
                                </Form.Group>
                            </Col>
                        </Row>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Notes (optional)</Form.Label>
                            <Form.Control
                                as="textarea"
                                rows={2}
                                value={genForm.notes}
                                onChange={(e) => setGenForm((f) => ({ ...f, notes: e.target.value }))}
                            />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setShowGen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary" disabled={submitting}>
                            {submitting ? <Spinner size="sm" className="me-1" /> : <i className="bi bi-check2-circle me-1"></i>}
                            Generate Draft
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
