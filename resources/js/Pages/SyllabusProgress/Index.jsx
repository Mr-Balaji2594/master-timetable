import { Head, router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, Modal, ProgressBar, Row, Table } from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import Select2 from "../../Components/Select2";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const healthMeta = {
    on_track: { label: "On Track", variant: "success" },
    in_progress: { label: "In Progress", variant: "warning" },
    behind: { label: "Behind", variant: "danger" },
};

export default function Index({ rows = [], departments = [], targetWeeks = 15, activeSemester = "Odd" }) {
    const { auth } = usePage().props;
    const user = auth?.user;
    const isStaff = user?.role === "staff";

    const [deptFilter, setDeptFilter] = useState("");
    const [healthFilter, setHealthFilter] = useState("all");
    const [weeks, setWeeks] = useState(String(targetWeeks));
    const [selectedRow, setSelectedRow] = useState(null);

    const filtered = useMemo(() => {
        return (rows || []).filter((r) => {
            if (deptFilter && String(r.department_id) !== String(deptFilter)) return false;
            if (healthFilter !== "all" && r.health !== healthFilter) return false;
            return true;
        });
    }, [rows, deptFilter, healthFilter]);

    const stats = useMemo(() => {
        const list = filtered;
        const total = list.length;
        const avgPct = total > 0 ? Math.round(list.reduce((s, r) => s + r.percent, 0) / total) : 0;
        const onTrack = list.filter((r) => r.health === "on_track").length;
        const behind = list.filter((r) => r.health === "behind").length;
        const totalCompleted = list.reduce((s, r) => s + r.completed_hours, 0);
        const totalPlanned = list.reduce((s, r) => s + r.planned_hours, 0);
        return { total, avgPct, onTrack, behind, totalCompleted, totalPlanned };
    }, [filtered]);

    const applyWeeks = (e) => {
        e.preventDefault();
        const w = Math.max(1, Math.min(30, Number(weeks) || 15));
        router.get("/syllabus-progress", { weeks: w }, { preserveState: true });
    };

    const columns = useMemo(
        () => [
            {
                header: "Subject",
                accessorKey: "subject_name",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.subject_name}</div>
                        <div className="text-muted small">
                            {row.original.subject_code ? `${row.original.subject_code} • ` : ""}
                            {row.original.class_name}
                        </div>
                    </div>
                ),
            },
            {
                header: "Staff",
                accessorKey: "employee_name",
                cell: ({ row }) => (
                    <div>
                        <div>{row.original.employee_name}</div>
                        <div className="text-muted small">{row.original.department_name}</div>
                    </div>
                ),
            },
            {
                header: "Hours (Done / Pending / Target)",
                id: "hours",
                accessorKey: "completed_hours",
                cell: ({ row }) => (
                    <div className="small">
                        <span className="fw-semibold text-success">{row.original.completed_hours}</span>
                        {" / "}
                        <span className="text-warning-emphasis">{row.original.pending_hours}</span>
                        {" / "}
                        <span className="text-muted">{row.original.planned_hours}</span>
                        <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                            {row.original.weekly_hours} hrs/wk • {row.original.units_count} unit(s)
                        </div>
                    </div>
                ),
            },
            {
                header: "Completion",
                accessorKey: "percent",
                cell: ({ row }) => {
                    const meta = healthMeta[row.original.health] || healthMeta.behind;
                    return (
                        <div style={{ minWidth: 150 }}>
                            <div className="d-flex justify-content-between align-items-center small mb-1">
                                <span className="fw-semibold">{row.original.percent}%</span>
                                <Badge bg={meta.variant} className="rounded-pill">
                                    {meta.label}
                                </Badge>
                            </div>
                            <ProgressBar
                                now={row.original.percent}
                                variant={meta.variant}
                                style={{ height: 7 }}
                            />
                        </div>
                    );
                },
            },
            {
                header: "Last Lesson",
                accessorKey: "last_plan_date",
                cell: ({ getValue }) => getValue() || <span className="text-muted">—</span>,
            },
            {
                header: "Units",
                id: "actions",
                enableSorting: false,
                cell: ({ row }) => (
                    <Button
                        size="sm"
                        variant="outline-primary"
                        onClick={() => setSelectedRow(row.original)}
                    >
                        <i className="bi bi-list-ul me-1"></i>Breakdown
                    </Button>
                ),
            },
        ],
        [],
    );

    return (
        <AuthenticatedLayout>
            <Head title="Syllabus Progress Tracker" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-graph-up-arrow text-primary me-2"></i>
                        Syllabus Progress Tracker
                    </h4>
                    <div className="text-muted small">
                        Planned vs. approved lesson hours and unit coverage for <strong>{activeSemester}</strong> semester ({targetWeeks}-week target).
                    </div>
                </div>
                <Form onSubmit={applyWeeks} className="d-flex flex-wrap align-items-center gap-2">
                    <Form.Label className="mb-0 small text-muted text-nowrap">Semester weeks:</Form.Label>
                    <Form.Control
                        type="number"
                        size="sm"
                        min={1}
                        max={30}
                        value={weeks}
                        onChange={(e) => setWeeks(e.target.value)}
                        style={{ width: 72 }}
                    />
                    <Button type="submit" size="sm" variant="outline-primary">
                        Apply
                    </Button>
                </Form>
            </div>

            <Row className="g-3 mb-3">
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Subject Allocations</div>
                            <div className="fs-4 fw-bold mt-1">{stats.total}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Average Completion</div>
                            <div className="fs-4 fw-bold text-primary mt-1">{stats.avgPct}%</div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                                {stats.totalCompleted} / {stats.totalPlanned} hrs approved
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">On Track (≥75%)</div>
                            <div className="fs-4 fw-bold text-success mt-1">{stats.onTrack}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="h-100 border border-light-subtle">
                        <Card.Body className="py-3">
                            <div className="text-muted small">Behind Schedule (&lt;40%)</div>
                            <div className="fs-4 fw-bold text-danger mt-1">{stats.behind}</div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <Row className="g-2 align-items-center mb-3">
                        {!isStaff && departments.length > 1 && (
                            <Col md={3}>
                                <Select2
                                    value={deptFilter}
                                    onChange={(v) => setDeptFilter(String(v ?? ""))}
                                    options={departments.map((d) => ({ value: d.id, label: d.name }))}
                                    placeholder="All Departments"
                                    isClearable
                                />
                            </Col>
                        )}
                        <Col md={6}>
                            <div className="d-flex flex-wrap gap-2">
                                {[
                                    { key: "all", label: "All", variant: "primary" },
                                    { key: "on_track", label: "On Track", variant: "success" },
                                    { key: "in_progress", label: "In Progress", variant: "warning" },
                                    { key: "behind", label: "Behind", variant: "danger" },
                                ].map((f) => (
                                    <Button
                                        key={f.key}
                                        size="sm"
                                        variant={healthFilter === f.key ? f.variant : "outline-secondary"}
                                        className="rounded-pill px-3"
                                        onClick={() => setHealthFilter(f.key)}
                                    >
                                        {f.label}
                                    </Button>
                                ))}
                            </div>
                        </Col>
                    </Row>

                    <DataTable data={filtered} columns={columns} searchPlaceholder="Search subject, class, or staff..." />
                </Card.Body>
            </Card>

            <Modal show={Boolean(selectedRow)} onHide={() => setSelectedRow(null)} size="lg">
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-journal-bookmark text-primary me-2"></i>
                        {selectedRow?.subject_name} — Unit Breakdown
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {selectedRow && (
                        <>
                            <div className="mb-3 small text-muted">
                                <strong>{selectedRow.employee_name}</strong> • {selectedRow.class_name} • {selectedRow.department_name}
                            </div>
                            {selectedRow.units.length === 0 ? (
                                <div className="text-center text-muted py-4">
                                    No lesson plans recorded for this subject yet.
                                </div>
                            ) : (
                                <Table bordered hover size="sm" responsive className="mb-0">
                                    <thead className="table-light">
                                        <tr>
                                            <th>Unit</th>
                                            <th className="text-center">Topics Logged</th>
                                            <th className="text-center">Approved Hours</th>
                                            <th className="text-center">Pending Hours</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {selectedRow.units.map((u) => (
                                            <tr key={u.unit}>
                                                <td className="fw-medium">{u.unit}</td>
                                                <td className="text-center">{u.topics}</td>
                                                <td className="text-center text-success fw-semibold">{u.approved_hours}</td>
                                                <td className="text-center text-warning-emphasis">{u.pending_hours}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            )}
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={() => setSelectedRow(null)}>
                        Close
                    </Button>
                </Modal.Footer>
            </Modal>
        </AuthenticatedLayout>
    );
}
