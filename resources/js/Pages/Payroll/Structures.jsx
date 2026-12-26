import { Head, Link, router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner, Table } from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const fmtMoney = (n) =>
    "₹" +
    Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

export default function Structures({ rows = [], departments = [], defaultPfPercent = 12, defaultEsiPercent = 0 }) {
    const { flash } = usePage().props;
    const [deptFilter, setDeptFilter] = useState("");
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({});
    const [historyTarget, setHistoryTarget] = useState(null);
    const [revisions, setRevisions] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    const openHistory = async (row) => {
        setHistoryTarget(row);
        setRevisions([]);
        setLoadingHistory(true);
        try {
            const res = await fetch(`/payroll/structures/${row.employee_id}/revisions`, {
                headers: { Accept: "application/json" },
            });
            if (res.ok) {
                const json = await res.json();
                setRevisions(Array.isArray(json.revisions) ? json.revisions : []);
            }
        } finally {
            setLoadingHistory(false);
        }
    };

    const filtered = useMemo(() => {
        return rows.filter((r) => !deptFilter || String(r.department_id) === String(deptFilter));
    }, [rows, deptFilter]);

    const openEdit = (row) => {
        setEditing(row);
        setForm({
            basic_pay: String(row.basic_pay ?? 0),
            hra: String(row.hra ?? 0),
            da: String(row.da ?? 0),
            ta: String(row.ta ?? 0),
            special_allowance: String(row.special_allowance ?? 0),
            pf_percent: String(row.pf_percent ?? defaultPfPercent),
            esi_percent: String(row.esi_percent ?? defaultEsiPercent),
            professional_tax: String(row.professional_tax ?? 0),
            tds_amount: String(row.tds_amount ?? 0),
            other_deductions: String(row.other_deductions ?? 0),
            bank_name: row.bank_name || "",
            bank_account_no: row.bank_account_no || "",
            ifsc_code: row.ifsc_code || "",
            pan_number: row.pan_number || "",
            effective_from: row.effective_from || "",
            revision_reason: "",
        });
    };

    const preview = useMemo(() => {
        const num = (k) => Number(form[k] || 0);
        const gross = num("basic_pay") + num("hra") + num("da") + num("ta") + num("special_allowance");
        const pf = (num("basic_pay") * num("pf_percent")) / 100;
        const esi = (gross * num("esi_percent")) / 100;
        const ded = pf + esi + num("professional_tax") + num("tds_amount") + num("other_deductions");
        return { gross, pf, esi, ded, net: Math.max(0, gross - ded) };
    }, [form]);

    const save = (e) => {
        e.preventDefault();
        if (!editing) return;
        setSaving(true);
        router.put(`/payroll/structures/${editing.employee_id}`, form, {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => setEditing(null),
        });
    };

    const columns = useMemo(
        () => [
            {
                header: "Staff",
                accessorKey: "name",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.name}</div>
                        <div className="text-muted small">
                            {row.original.emp_id} • {row.original.department_name}
                        </div>
                    </div>
                ),
            },
            { header: "Basic", accessorKey: "basic_pay", cell: ({ getValue }) => fmtMoney(getValue()) },
            { header: "Gross / mo", accessorKey: "gross_monthly", cell: ({ getValue }) => fmtMoney(getValue()) },
            {
                header: "Deductions / mo",
                accessorKey: "deductions_monthly",
                cell: ({ getValue }) => <span className="text-danger">{fmtMoney(getValue())}</span>,
            },
            {
                header: "Net / mo",
                accessorKey: "net_monthly",
                cell: ({ getValue }) => <span className="fw-semibold text-success">{fmtMoney(getValue())}</span>,
            },
            {
                header: "Status",
                accessorKey: "configured",
                cell: ({ getValue }) =>
                    getValue() ? (
                        <Badge bg="success">Configured</Badge>
                    ) : (
                        <Badge bg="warning" text="dark">Pending</Badge>
                    ),
            },
            {
                header: "Action",
                id: "action",
                enableSorting: false,
                cell: ({ row }) => (
                    <div className="d-inline-flex gap-1">
                        <Button size="sm" variant="outline-primary" onClick={() => openEdit(row.original)}>
                            <i className="bi bi-pencil-square me-1"></i>Configure
                        </Button>
                        <Button size="sm" variant="outline-secondary" title="Revision History" onClick={() => openHistory(row.original)}>
                            <i className="bi bi-clock-history"></i>
                        </Button>
                    </div>
                ),
            },
        ],
        [],
    );

    const setField = (key, val) => setForm((f) => ({ ...f, [key]: val }));

    return (
        <AuthenticatedLayout>
            <Head title="Salary Structures" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-sliders text-primary me-2"></i>
                        Salary Structures
                    </h4>
                    <div className="text-muted small">
                        Configure basic pay, allowances, statutory deductions (PF/ESI/PT/TDS), and bank details per staff member.
                    </div>
                </div>
                <Link href="/payroll" className="btn btn-sm btn-outline-secondary">
                    <i className="bi bi-arrow-left me-1"></i>Back to Payroll
                </Link>
            </div>

            <Card>
                <Card.Body>
                    <Row className="g-2 mb-3">
                        <Col md={3}>
                            <Select2
                                value={deptFilter}
                                onChange={(v) => setDeptFilter(String(v ?? ""))}
                                options={departments.map((d) => ({ value: d.id, label: d.name }))}
                                placeholder="All Departments"
                                isClearable
                            />
                        </Col>
                    </Row>
                    <DataTable data={filtered} columns={columns} searchPlaceholder="Search staff or department..." />
                </Card.Body>
            </Card>

            <Modal show={Boolean(editing)} onHide={() => setEditing(null)} size="lg">
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        Salary Structure — {editing?.name} ({editing?.emp_id})
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={save}>
                    <Modal.Body>
                        <h6 className="text-primary small fw-bold text-uppercase mb-2">Earnings</h6>
                        <Row className="g-2 mb-3">
                            {[
                                ["basic_pay", "Basic Pay *"],
                                ["hra", "HRA"],
                                ["da", "DA"],
                                ["ta", "TA"],
                                ["special_allowance", "Special Allowance"],
                            ].map(([key, label]) => (
                                <Col sm={6} md={4} key={key}>
                                    <Form.Label className="small mb-1">{label}</Form.Label>
                                    <Form.Control
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        required={key === "basic_pay"}
                                        value={form[key] ?? ""}
                                        onChange={(e) => setField(key, e.target.value)}
                                    />
                                </Col>
                            ))}
                        </Row>

                        <h6 className="text-danger small fw-bold text-uppercase mb-2">Deductions</h6>
                        <Row className="g-2 mb-3">
                            {[
                                ["pf_percent", "PF (% of Basic)"],
                                ["esi_percent", "ESI (% of Gross)"],
                                ["professional_tax", "Professional Tax (₹)"],
                                ["tds_amount", "TDS / Income Tax (₹)"],
                                ["other_deductions", "Other Deductions (₹)"],
                            ].map(([key, label]) => (
                                <Col sm={6} md={4} key={key}>
                                    <Form.Label className="small mb-1">{label}</Form.Label>
                                    <Form.Control
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={form[key] ?? ""}
                                        onChange={(e) => setField(key, e.target.value)}
                                    />
                                </Col>
                            ))}
                        </Row>

                        <div className="p-2.5 px-3 mb-3 rounded bg-light border d-flex flex-wrap justify-content-between gap-2 small">
                            <span>Gross: <strong>{fmtMoney(preview.gross)}</strong></span>
                            <span>Deductions: <strong className="text-danger">{fmtMoney(preview.ded)}</strong></span>
                            <span>Est. Net Pay: <strong className="text-success">{fmtMoney(preview.net)}</strong></span>
                        </div>

                        <h6 className="text-secondary small fw-bold text-uppercase mb-2">Bank &amp; Tax Details</h6>
                        <Row className="g-2">
                            <Col sm={6}>
                                <Form.Label className="small mb-1">Bank Name</Form.Label>
                                <Form.Control value={form.bank_name ?? ""} onChange={(e) => setField("bank_name", e.target.value)} />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small mb-1">Account Number</Form.Label>
                                <Form.Control value={form.bank_account_no ?? ""} onChange={(e) => setField("bank_account_no", e.target.value)} />
                            </Col>
                            <Col sm={4}>
                                <Form.Label className="small mb-1">IFSC Code</Form.Label>
                                <Form.Control value={form.ifsc_code ?? ""} onChange={(e) => setField("ifsc_code", e.target.value.toUpperCase())} />
                            </Col>
                            <Col sm={4}>
                                <Form.Label className="small mb-1">PAN Number</Form.Label>
                                <Form.Control value={form.pan_number ?? ""} onChange={(e) => setField("pan_number", e.target.value.toUpperCase())} />
                            </Col>
                            <Col sm={4}>
                                <Form.Label className="small mb-1">Effective From</Form.Label>
                                <Form.Control type="date" value={form.effective_from ?? ""} onChange={(e) => setField("effective_from", e.target.value)} />
                            </Col>
                            <Col sm={12}>
                                <Form.Label className="small mb-1">Revision Reason (recorded in history)</Form.Label>
                                <Form.Control placeholder="e.g. Annual increment, DA revision..." maxLength={255} value={form.revision_reason ?? ""} onChange={(e) => setField("revision_reason", e.target.value)} />
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setEditing(null)}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary" disabled={saving}>
                            {saving ? <Spinner size="sm" className="me-1" /> : <i className="bi bi-check2-circle me-1"></i>}
                            Save Structure
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal show={Boolean(historyTarget)} onHide={() => setHistoryTarget(null)} size="lg" centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-clock-history text-primary me-2"></i>
                        Salary Revision History — {historyTarget?.name}
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body className="p-0">
                    {loadingHistory ? (
                        <div className="text-center py-4"><Spinner size="sm" className="me-2" />Loading...</div>
                    ) : revisions.length === 0 ? (
                        <div className="text-center text-muted py-4">No revisions logged yet.</div>
                    ) : (
                        <Table size="sm" responsive className="mb-0 align-middle">
                            <thead className="table-light">
                                <tr>
                                    <th className="ps-3">Date</th>
                                    <th>Basic</th>
                                    <th>Gross</th>
                                    <th>Net</th>
                                    <th>Reason</th>
                                    <th className="pe-3">Updated By</th>
                                </tr>
                            </thead>
                            <tbody>
                                {revisions.map((rev) => (
                                    <tr key={rev.id}>
                                        <td className="ps-3 small">
                                            <div>{rev.created_at}</div>
                                            {rev.effective_from && <div className="text-muted">Eff: {rev.effective_from}</div>}
                                        </td>
                                        <td className="small">{fmtMoney(rev.basic_pay)}</td>
                                        <td className="small">{fmtMoney(rev.gross_monthly)}</td>
                                        <td className="small fw-semibold text-success">{fmtMoney(rev.net_monthly)}</td>
                                        <td className="small">{rev.reason || "—"}</td>
                                        <td className="pe-3 small text-muted">{rev.changed_by}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button size="sm" variant="secondary" onClick={() => setHistoryTarget(null)}>Close</Button>
                </Modal.Footer>
            </Modal>
        </AuthenticatedLayout>
    );
}
