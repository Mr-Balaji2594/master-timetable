import { Head, Link, router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, Modal, Nav, Row, Spinner } from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const statusBadge = {
    present: { bg: "success", label: "Present" },
    on_leave: { bg: "info", label: "On Leave" },
    absent: { bg: "danger", label: "Absent" },
    holiday: { bg: "secondary", label: "Holiday / Non-Working" },
};

export default function Index({
    tab = "daily",
    date,
    month,
    departmentId = "",
    statusFilter = "all",
    rows = [],
    summary = {},
    dayMeta = null,
    departments = [],
    startTime = "09:00",
    endTime = "14:00",
    graceMinutes = 15,
    canManage = false,
    canViewAll = false,
    isAdmin = false,
}) {
    const { flash } = usePage().props;
    const [activeFilter, setActiveFilter] = useState(statusFilter || "all");
    const [showPunch, setShowPunch] = useState(false);
    const [saving, setSaving] = useState(false);
    const [punchForm, setPunchForm] = useState({
        employee_id: "",
        attendance_date: date,
        check_in: "",
        check_out: "",
        employee_name: "",
    });

    const navigate = (params) => {
        router.get(
            "/attendance",
            {
                tab: params.tab ?? tab,
                date: params.date ?? date,
                month: params.month ?? month,
                department_id: params.department_id ?? departmentId,
                status: params.status ?? activeFilter,
            },
            { preserveState: true, replace: true },
        );
    };

    const filteredRows = useMemo(() => {
        if (tab === "monthly" || activeFilter === "all") return rows;
        return rows.filter((r) => {
            if (activeFilter === "late") return r.is_late;
            if (activeFilter === "early_out") return r.is_early_out;
            if (activeFilter === "missing_punch") return r.missing_punch;
            if (activeFilter === "alerts") return Boolean(r.alert);
            return r.status === activeFilter;
        });
    }, [rows, tab, activeFilter]);

    const openPunchModal = (row) => {
        setPunchForm({
            employee_id: String(row.employee_id),
            employee_name: `${row.name} (${row.emp_id})`,
            attendance_date: row.attendance_date || date,
            check_in: row.check_in || "",
            check_out: row.check_out || "",
        });
        setShowPunch(true);
    };

    const submitPunch = (e) => {
        e.preventDefault();
        setSaving(true);
        router.post(
            "/attendance/quick-punch",
            {
                employee_id: punchForm.employee_id,
                attendance_date: punchForm.attendance_date,
                check_in: punchForm.check_in || null,
                check_out: punchForm.check_out || null,
            },
            {
                preserveScroll: true,
                onFinish: () => setSaving(false),
                onSuccess: () => setShowPunch(false),
            },
        );
    };

    const dailyColumns = useMemo(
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
            {
                header: "Check-In",
                accessorKey: "check_in",
                cell: ({ row }) => (
                    <div>
                        <span className={row.original.is_late ? "text-warning-emphasis fw-semibold" : ""}>
                            {row.original.check_in || "—"}
                        </span>
                        {row.original.is_late && (
                            <Badge bg="warning" text="dark" className="ms-1">
                                +{row.original.late_minutes}m late
                            </Badge>
                        )}
                    </div>
                ),
            },
            {
                header: "Check-Out",
                accessorKey: "check_out",
                cell: ({ row }) => (
                    <div>
                        <span className={row.original.is_early_out ? "text-danger fw-semibold" : ""}>
                            {row.original.check_out || "—"}
                        </span>
                        {row.original.is_early_out && (
                            <Badge bg="danger-subtle" text="danger" className="ms-1">
                                -{row.original.early_minutes}m early
                            </Badge>
                        )}
                    </div>
                ),
            },
            {
                header: "Status",
                accessorKey: "status",
                cell: ({ row }) => {
                    const m = statusBadge[row.original.status] || statusBadge.absent;
                    return (
                        <div>
                            <Badge bg={m.bg}>{m.label}</Badge>
                            {row.original.leave_nature && (
                                <div className="text-muted small">
                                    {String(row.original.leave_nature).replace(/_/g, " ")}
                                </div>
                            )}
                        </div>
                    );
                },
            },
            {
                header: "Cross-Check Alert",
                accessorKey: "alert",
                cell: ({ getValue }) =>
                    getValue() ? (
                        <Badge bg="danger-subtle" text="danger">
                            <i className="bi bi-exclamation-triangle me-1"></i>
                            {getValue()}
                        </Badge>
                    ) : (
                        <span className="text-muted small">OK</span>
                    ),
            },
            ...(canManage
                ? [
                      {
                          header: "Action",
                          id: "actions",
                          enableSorting: false,
                          cell: ({ row }) => (
                              <Button size="sm" variant="outline-primary" onClick={() => openPunchModal(row.original)}>
                                  <i className="bi bi-clock me-1"></i>Log / Fix
                              </Button>
                          ),
                      },
                  ]
                : []),
        ],
        [canManage],
    );

    const monthlyColumns = useMemo(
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
            { header: "Working", accessorKey: "working_days" },
            {
                header: "Present",
                accessorKey: "present_days",
                cell: ({ getValue }) => <span className="fw-semibold text-success">{getValue()}</span>,
            },
            { header: "Leave", accessorKey: "leave_days" },
            {
                header: "Est. Absent",
                accessorKey: "absent_days",
                cell: ({ getValue }) => (
                    <span className={Number(getValue()) > 0 ? "text-danger fw-semibold" : "text-muted"}>
                        {getValue()}
                    </span>
                ),
            },
            {
                header: "Late",
                accessorKey: "late_count",
                cell: ({ getValue }) =>
                    Number(getValue()) > 0 ? <Badge bg="warning" text="dark">{getValue()}</Badge> : 0,
            },
            {
                header: "Early Out",
                accessorKey: "early_out_count",
                cell: ({ getValue }) =>
                    Number(getValue()) > 0 ? <Badge bg="secondary">{getValue()}</Badge> : 0,
            },
            {
                header: "Missing Punch",
                accessorKey: "missing_punch_count",
                cell: ({ getValue }) =>
                    Number(getValue()) > 0 ? <Badge bg="danger">{getValue()}</Badge> : 0,
            },
            {
                header: "Attendance %",
                accessorKey: "attendance_percent",
                cell: ({ getValue }) => {
                    const pct = Number(getValue() || 0);
                    return (
                        <Badge bg={pct >= 85 ? "success" : pct >= 60 ? "warning" : "danger"} text={pct >= 60 && pct < 85 ? "dark" : "white"}>
                            {pct}%
                        </Badge>
                    );
                },
            },
        ],
        [],
    );

    const exportHref = `/attendance/export?tab=${encodeURIComponent(tab)}&date=${encodeURIComponent(date)}&month=${encodeURIComponent(month)}&department_id=${encodeURIComponent(departmentId || "")}`;

    return (
        <AuthenticatedLayout>
            <Head title="Biometric Attendance Dashboard" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-fingerprint text-primary me-2"></i>
                        Biometric Attendance &amp; Late Tracker
                    </h4>
                    <div className="text-muted small">
                        Expected shift: <strong>{startTime}</strong>–<strong>{endTime}</strong> (late grace: {graceMinutes} mins).
                        {tab === "daily" && dayMeta && (
                            <span className="ms-2">
                                <Badge bg={dayMeta.is_working_day ? "success-subtle" : "secondary-subtle"} text={dayMeta.is_working_day ? "success" : "secondary"}>
                                    {dayMeta.is_working_day
                                        ? `Working Day${dayMeta.day_order ? ` (Day ${dayMeta.day_order})` : ""}`
                                        : dayMeta.remarks || "Non-Working Day"}
                                </Badge>
                            </span>
                        )}
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    {isAdmin && (
                        <Link href="/earned-leave" className="btn btn-sm btn-outline-primary">
                            <i className="bi bi-upload me-1"></i>Import Biometric CSV
                        </Link>
                    )}
                    <a href={exportHref} className="btn btn-sm btn-outline-success">
                        <i className="bi bi-download me-1"></i>Export CSV
                    </a>
                </div>
            </div>

            <Card className="mb-3">
                <Card.Body className="py-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                        <Nav variant="pills" className="gap-1">
                            <Nav.Item>
                                <Nav.Link
                                    active={tab === "daily"}
                                    onClick={() => navigate({ tab: "daily" })}
                                    className="py-1 px-3"
                                >
                                    Daily View
                                </Nav.Link>
                            </Nav.Item>
                            <Nav.Item>
                                <Nav.Link
                                    active={tab === "monthly"}
                                    onClick={() => navigate({ tab: "monthly" })}
                                    className="py-1 px-3"
                                >
                                    Monthly Summary
                                </Nav.Link>
                            </Nav.Item>
                        </Nav>

                        <div className="d-flex flex-wrap align-items-center gap-2">
                            {tab === "daily" ? (
                                <Form.Control
                                    type="date"
                                    size="sm"
                                    style={{ width: 165 }}
                                    value={date}
                                    onChange={(e) => navigate({ date: e.target.value })}
                                />
                            ) : (
                                <Form.Control
                                    type="month"
                                    size="sm"
                                    style={{ width: 165 }}
                                    value={month}
                                    onChange={(e) => navigate({ month: e.target.value })}
                                />
                            )}

                            {canViewAll && departments.length > 0 && (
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
                        </div>
                    </div>
                </Card.Body>
            </Card>

            {tab === "daily" ? (
                <Row className="g-2 g-md-3 mb-3">
                    {[
                        { key: "present", label: "Present", val: summary.present ?? 0, color: "success" },
                        { key: "absent", label: "Absent", val: summary.absent ?? 0, color: "danger" },
                        { key: "late", label: "Late-In", val: summary.late ?? 0, color: "warning" },
                        { key: "on_leave", label: "On Leave", val: summary.on_leave ?? 0, color: "info" },
                        { key: "missing_punch", label: "Missing Punch", val: summary.missing_punch ?? 0, color: "secondary" },
                        { key: "alerts", label: "Alerts", val: summary.alerts ?? 0, color: "danger" },
                    ].map((card) => (
                        <Col xs={6} sm={4} lg={2} key={card.key}>
                            <Card
                                role="button"
                                className={`h-100 border ${activeFilter === card.key ? `border-${card.color} bg-light` : "border-light-subtle"}`}
                                onClick={() => setActiveFilter((prev) => (prev === card.key ? "all" : card.key))}
                            >
                                <Card.Body className="py-2 px-3">
                                    <div className="text-muted small">{card.label}</div>
                                    <div className={`fs-4 fw-bold text-${card.color}`}>{card.val}</div>
                                </Card.Body>
                            </Card>
                        </Col>
                    ))}
                </Row>
            ) : (
                <Row className="g-2 g-md-3 mb-3">
                    <Col xs={6} md={3}>
                        <Card className="h-100 border border-light-subtle">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Working Days (so far)</div>
                                <div className="fs-4 fw-bold text-primary">{summary.working_days ?? 0}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="h-100 border border-light-subtle">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Total Present Punches</div>
                                <div className="fs-4 fw-bold text-success">{summary.total_present ?? 0}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="h-100 border border-light-subtle">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Total Late-Ins</div>
                                <div className="fs-4 fw-bold text-warning-emphasis">{summary.total_late ?? 0}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="h-100 border border-light-subtle">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Missing Punches</div>
                                <div className="fs-4 fw-bold text-danger">{summary.total_missing ?? 0}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                </Row>
            )}

            <Card>
                <Card.Body>
                    {tab === "daily" && activeFilter !== "all" && (
                        <div className="mb-2 d-flex align-items-center gap-2">
                            <Badge bg="primary">Filter: {activeFilter.replace(/_/g, " ")}</Badge>
                            <Button size="sm" variant="link" className="p-0" onClick={() => setActiveFilter("all")}>
                                Clear
                            </Button>
                        </div>
                    )}
                    <DataTable
                        data={filteredRows}
                        columns={tab === "monthly" ? monthlyColumns : dailyColumns}
                        searchPlaceholder="Search staff..."
                    />
                </Card.Body>
            </Card>

            <Modal show={showPunch} onHide={() => setShowPunch(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-clock text-primary me-2"></i>
                        Log / Fix Biometric Punch
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitPunch}>
                    <Modal.Body>
                        <div className="mb-3 small">
                            <strong>{punchForm.employee_name}</strong> — {punchForm.attendance_date}
                        </div>
                        <Row className="g-2">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Check-In Time</Form.Label>
                                <Form.Control
                                    type="time"
                                    value={punchForm.check_in}
                                    onChange={(e) => setPunchForm((f) => ({ ...f, check_in: e.target.value }))}
                                />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Check-Out Time</Form.Label>
                                <Form.Control
                                    type="time"
                                    value={punchForm.check_out}
                                    onChange={(e) => setPunchForm((f) => ({ ...f, check_out: e.target.value }))}
                                />
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowPunch(false)}>
                            Cancel
                        </Button>
                        <Button size="sm" type="submit" variant="primary" disabled={saving}>
                            {saving && <Spinner size="sm" className="me-1" />}
                            Save Punch
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
