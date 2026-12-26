import { Head, Link, router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner } from "react-bootstrap";
import DataTable from "../../Components/DataTable";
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

export default function RunDetail({ run, items = [], canEdit = false, canApprove = false }) {
    const { flash } = usePage().props;
    const [editingItem, setEditingItem] = useState(null);
    const [adjForm, setAdjForm] = useState({});
    const [saving, setSaving] = useState(false);

    const meta = statusBadge[run?.status] || statusBadge.draft;

    const openAdjust = (item) => {
        setEditingItem(item);
        setAdjForm({
            substitution_bonus: String(item.substitution_bonus ?? 0),
            other_earnings: String(item.other_earnings ?? 0),
            lop_days: String(item.lop_days ?? 0),
            tds_amount: String(item.tds_amount ?? 0),
            other_deductions: String(item.other_deductions ?? 0),
            remarks: item.remarks || "",
        });
    };

    const saveAdjust = (e) => {
        e.preventDefault();
        if (!editingItem) return;
        setSaving(true);
        router.put(`/payroll/items/${editingItem.id}`, adjForm, {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => setEditingItem(null),
        });
    };

    const handleFinalize = async () => {
        const res = await showConfirmCustom({
            title: `Finalize ${run.month_label}?`,
            text: "After finalizing, line items cannot be edited.",
            confirmText: "Finalize Payroll",
            confirmColor: "#0d6efd",
        });
        if (!res.isConfirmed) return;
        router.post(`/payroll/runs/${run.id}/finalize`, {}, { preserveScroll: true });
    };

    const handleMarkPaid = async () => {
        const res = await showConfirmCustom({
            title: `Mark ${run.month_label} as Paid?`,
            text: "All employees in this run will be notified that their payslip is ready.",
            confirmText: "Mark Paid",
            confirmColor: "#198754",
        });
        if (!res.isConfirmed) return;
        router.post(`/payroll/runs/${run.id}/mark-paid`, {}, { preserveScroll: true });
    };

    const columns = useMemo(
        () => [
            {
                header: "Staff",
                id: "staff_name",
                accessorFn: (r) => r.employee?.name || "",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.employee?.name}</div>
                        <div className="text-muted small">
                            {row.original.employee?.emp_id} • {row.original.employee?.department?.name || "—"}
                        </div>
                    </div>
                ),
            },
            { header: "Gross", accessorKey: "gross_earnings", cell: ({ getValue }) => fmtMoney(getValue()) },
            {
                header: "LOP Days",
                accessorKey: "lop_days",
                cell: ({ row }) => (
                    <span>
                        {row.original.lop_days}
                        {row.original.lop_deduction > 0 && (
                            <span className="text-danger small ms-1">(-{fmtMoney(row.original.lop_deduction)})</span>
                        )}
                    </span>
                ),
            },
            { header: "Deductions", accessorKey: "total_deductions", cell: ({ getValue }) => <span className="text-danger">{fmtMoney(getValue())}</span> },
            { header: "Net Pay", accessorKey: "net_pay", cell: ({ getValue }) => <span className="fw-bold text-success">{fmtMoney(getValue())}</span> },
            {
                header: "Actions",
                id: "actions",
                enableSorting: false,
                cell: ({ row }) => (
                    <div className="d-inline-flex gap-1">
                        {canEdit && (
                            <Button size="sm" variant="outline-primary" onClick={() => openAdjust(row.original)} title="Adjust">
                                <i className="bi bi-pencil-square"></i>
                            </Button>
                        )}
                        <Link href={`/payroll/payslip/${row.original.id}`} className="btn btn-sm btn-outline-secondary" title="View Payslip">
                            <i className="bi bi-receipt"></i>
                        </Link>
                    </div>
                ),
            },
        ],
        [canEdit],
    );

    return (
        <AuthenticatedLayout>
            <Head title={`Payroll — ${run?.month_label}`} />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <div className="d-flex flex-wrap align-items-center gap-2">
                        <h4 className="mb-0 fw-bold">Payroll: {run?.month_label}</h4>
                        <Badge bg={meta.bg} text={meta.text}>{meta.label}</Badge>
                    </div>
                    <div className="text-muted small">
                        {run?.employee_count} employees • {run?.working_days} working days
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    <Link href="/payroll" className="btn btn-sm btn-outline-secondary">
                        <i className="bi bi-arrow-left me-1"></i>Back
                    </Link>
                    <a href={`/payroll/runs/${run?.id}/export`} className="btn btn-sm btn-outline-success">
                        <i className="bi bi-download me-1"></i>Export CSV
                    </a>
                    <a href={`/payroll/runs/${run?.id}/export-neft`} className="btn btn-sm btn-outline-primary">
                        <i className="bi bi-bank me-1"></i>NEFT Bank Sheet
                    </a>
                    {canApprove && run?.status === "draft" && (
                        <Button size="sm" variant="primary" onClick={handleFinalize}>
                            <i className="bi bi-lock me-1"></i>Finalize
                        </Button>
                    )}
                    {canApprove && run?.status === "finalized" && (
                        <Button size="sm" variant="success" onClick={handleMarkPaid}>
                            <i className="bi bi-check2-all me-1"></i>Mark Paid &amp; Notify
                        </Button>
                    )}
                </div>
            </div>

            <Row className="g-3 mb-3">
                <Col xs={6} md={4}>
                    <Card className="border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Total Gross Earnings</div>
                            <div className="fs-5 fw-bold mt-1">{fmtMoney(run?.total_gross)}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={4}>
                    <Card className="border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Total Deductions</div>
                            <div className="fs-5 fw-bold text-danger mt-1">{fmtMoney(run?.total_deductions)}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={12} md={4}>
                    <Card className="border border-success-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Total Net Payable</div>
                            <div className="fs-5 fw-bold text-success mt-1">{fmtMoney(run?.total_net)}</div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <DataTable data={items} columns={columns} searchPlaceholder="Search staff or department..." />
                </Card.Body>
            </Card>

            <Modal show={Boolean(editingItem)} onHide={() => setEditingItem(null)}>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        Adjust — {editingItem?.employee?.name}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={saveAdjust}>
                    <Modal.Body>
                        <Row className="g-2 mb-3">
                            <Col sm={6}>
                                <Form.Label className="small mb-1">Substitution Bonus (₹)</Form.Label>
                                <Form.Control
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={adjForm.substitution_bonus ?? ""}
                                    onChange={(e) => setAdjForm((f) => ({ ...f, substitution_bonus: e.target.value }))}
                                />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small mb-1">Other Earnings (₹)</Form.Label>
                                <Form.Control
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={adjForm.other_earnings ?? ""}
                                    onChange={(e) => setAdjForm((f) => ({ ...f, other_earnings: e.target.value }))}
                                />
                            </Col>
                            <Col sm={4}>
                                <Form.Label className="small mb-1">LOP Days</Form.Label>
                                <Form.Control
                                    type="number"
                                    min={0}
                                    max={31}
                                    step="0.5"
                                    value={adjForm.lop_days ?? ""}
                                    onChange={(e) => setAdjForm((f) => ({ ...f, lop_days: e.target.value }))}
                                />
                            </Col>
                            <Col sm={4}>
                                <Form.Label className="small mb-1">TDS (₹)</Form.Label>
                                <Form.Control
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={adjForm.tds_amount ?? ""}
                                    onChange={(e) => setAdjForm((f) => ({ ...f, tds_amount: e.target.value }))}
                                />
                            </Col>
                            <Col sm={4}>
                                <Form.Label className="small mb-1">Other Ded. (₹)</Form.Label>
                                <Form.Control
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={adjForm.other_deductions ?? ""}
                                    onChange={(e) => setAdjForm((f) => ({ ...f, other_deductions: e.target.value }))}
                                />
                            </Col>
                        </Row>
                        <Form.Group>
                            <Form.Label className="small mb-1">Remarks</Form.Label>
                            <Form.Control
                                value={adjForm.remarks ?? ""}
                                onChange={(e) => setAdjForm((f) => ({ ...f, remarks: e.target.value }))}
                            />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setEditingItem(null)}>Cancel</Button>
                        <Button type="submit" variant="primary" disabled={saving}>
                            {saving ? <Spinner size="sm" className="me-1" /> : null}
                            Save &amp; Recalculate
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
