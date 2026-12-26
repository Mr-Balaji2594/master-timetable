import { Head, router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, Row } from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import Select2 from "../../Components/Select2";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Index({ month, monthLabel, rows = [], departments = [] }) {
    const { auth } = usePage().props;
    const user = auth?.user;
    const isStaff = user?.role === "staff";

    const [selectedMonth, setSelectedMonth] = useState(month || "");
    const [deptFilter, setDeptFilter] = useState("");

    const filtered = useMemo(() => {
        return (rows || []).filter((r) => {
            if (deptFilter && String(r.department_id) !== String(deptFilter)) return false;
            return true;
        });
    }, [rows, deptFilter]);

    const totals = useMemo(() => {
        return filtered.reduce(
            (acc, r) => ({
                staff: acc.staff + 1,
                leaveDays: acc.leaveDays + Number(r.total_leave_days || 0),
                lop: acc.lop + Number(r.lop || 0),
                permissions: acc.permissions + Number(r.early_permission || 0) + Number(r.late_permission || 0),
                subsCovered: acc.subsCovered + Number(r.subs_covered || 0),
            }),
            { staff: 0, leaveDays: 0, lop: 0, permissions: 0, subsCovered: 0 },
        );
    }, [filtered]);

    const handleMonthChange = (val) => {
        setSelectedMonth(val);
        if (val) {
            router.get("/monthly-report", { month: val }, { preserveState: true });
        }
    };

    const exportCsv = () => {
        const params = new URLSearchParams({ month: selectedMonth || month });
        if (deptFilter) params.set("department_id", String(deptFilter));
        window.location.href = `/monthly-report/export?${params.toString()}`;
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
            { header: "CL", accessorKey: "casual" },
            { header: "ML", accessorKey: "medical" },
            { header: "OD", accessorKey: "onduty" },
            { header: "EL", accessorKey: "earned" },
            { header: "Dep", accessorKey: "deputation" },
            {
                header: "LOP",
                accessorKey: "lop",
                cell: ({ getValue }) => {
                    const v = Number(getValue() || 0);
                    return v > 0 ? <Badge bg="danger">{v}</Badge> : <span className="text-muted">0</span>;
                },
            },
            {
                header: "Early / Late Perm",
                id: "permissions",
                cell: ({ row }) => `${row.original.early_permission} / ${row.original.late_permission}`,
            },
            {
                header: "Total Leave",
                accessorKey: "total_leave_days",
                cell: ({ getValue }) => <span className="fw-semibold">{getValue()}</span>,
            },
            { header: "Subs Covered", accessorKey: "subs_covered" },
            { header: "Subs Given", accessorKey: "subs_given" },
            { header: "Comp. Done", accessorKey: "compensations_done" },
        ],
        [],
    );

    return (
        <AuthenticatedLayout>
            <Head title={`Monthly HR Report — ${monthLabel}`} />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-file-earmark-spreadsheet text-primary me-2"></i>
                        Monthly HR / Payroll Report
                    </h4>
                    <div className="text-muted small">
                        Consolidated approved leaves, permissions, LOP, substitutions, and compensations for <strong>{monthLabel}</strong>.
                    </div>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2 no-print">
                    <Form.Control
                        type="month"
                        size="sm"
                        value={selectedMonth}
                        onChange={(e) => handleMonthChange(e.target.value)}
                        style={{ width: 170 }}
                    />
                    <Button size="sm" variant="outline-secondary" onClick={() => window.print()}>
                        <i className="bi bi-printer me-1"></i>Print
                    </Button>
                    <Button size="sm" variant="success" onClick={exportCsv}>
                        <i className="bi bi-download me-1"></i>Export CSV
                    </Button>
                </div>
            </div>

            <Row className="g-3 mb-3">
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Total Staff</div>
                            <div className="fs-4 fw-bold mt-1">{totals.staff}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Approved Leave Days</div>
                            <div className="fs-4 fw-bold text-primary mt-1">{totals.leaveDays.toFixed(1)}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Total LOP Days</div>
                            <div className="fs-4 fw-bold text-danger mt-1">{totals.lop.toFixed(1)}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Substitutions Covered</div>
                            <div className="fs-4 fw-bold text-success mt-1">{totals.subsCovered}</div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    {!isStaff && departments.length > 1 && (
                        <Row className="g-2 mb-3 no-print">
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
                    )}

                    <DataTable data={filtered} columns={columns} searchPlaceholder="Search staff ID, name, or department..." />
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
