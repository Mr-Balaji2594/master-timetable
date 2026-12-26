import { Head, router } from "@inertiajs/react";
import { useMemo } from "react";
import { Alert, Badge, Card, Col, Form, ProgressBar, Row } from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const riskBadge = (risk) => {
    if (risk === "behind") return <Badge bg="danger">Behind</Badge>;
    if (risk === "at_risk") return <Badge bg="warning" text="dark">At Risk</Badge>;
    return <Badge bg="success">On Track</Badge>;
};

export default function SyllabusDrift({
    rows = [],
    semester = "Odd",
    targetWeeks = 15,
    calendarMode = "calendar",
    remainingWorkingDays = 0,
    stats = {},
}) {
    const columns = useMemo(
        () => [
            {
                header: "Subject & Class",
                accessorKey: "subject_name",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.subject_code ? `${row.original.subject_code} — ` : ""}{row.original.subject_name}</div>
                        <div className="text-muted small">{row.original.class_name} • {row.original.employee_name}</div>
                    </div>
                ),
            },
            { header: "Hrs/Wk", accessorKey: "weekly_hours" },
            {
                header: "Progress",
                accessorKey: "progress_pct",
                cell: ({ row }) => (
                    <div style={{ minWidth: 130 }}>
                        <div className="small fw-semibold">
                            {row.original.delivered_hours} / {row.original.target_hours} hrs ({row.original.progress_pct}%)
                        </div>
                        <ProgressBar
                            now={row.original.progress_pct}
                            variant={row.original.risk === "behind" ? "danger" : row.original.risk === "at_risk" ? "warning" : "success"}
                            style={{ height: 6 }}
                        />
                    </div>
                ),
            },
            { header: "Remaining Cap.", accessorKey: "remaining_capacity", cell: ({ getValue }) => `${getValue()} hrs` },
            { header: "Projected Finish", accessorKey: "projected_total", cell: ({ getValue }) => `${getValue()} hrs` },
            {
                header: "Surplus / Deficit",
                accessorKey: "gap_hours",
                cell: ({ row }) => {
                    const g = row.original.gap_hours;
                    return (
                        <span className={`fw-bold ${g >= 0 ? "text-success" : "text-danger"}`}>
                            {g >= 0 ? `+${g}` : g} hrs
                            {row.original.extra_per_week > 0 && (
                                <div className="text-muted fw-normal" style={{ fontSize: "0.7rem" }}>
                                    Need +{row.original.extra_per_week}/wk
                                </div>
                            )}
                        </span>
                    );
                },
            },
            { header: "Forecast", accessorKey: "risk", cell: ({ getValue }) => riskBadge(getValue()) },
        ],
        [],
    );

    return (
        <AuthenticatedLayout>
            <Head title="Syllabus Drift Predictor" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-graph-down-arrow text-primary me-2"></i>
                        Syllabus Drift Predictor
                    </h4>
                    <div className="text-muted small">
                        Forecasts semester completion using remaining Academic Calendar working days × scheduled timetable periods ({semester} Semester).
                    </div>
                </div>
                <div className="d-inline-flex align-items-center gap-2 bg-white border rounded px-2 py-1 small">
                    <span className="text-muted">Target Weeks:</span>
                    <Form.Control
                        type="number"
                        size="sm"
                        min={1}
                        max={30}
                        style={{ width: 64 }}
                        value={targetWeeks}
                        onChange={(e) => router.get("/syllabus-drift", { weeks: e.target.value }, { preserveState: true })}
                    />
                </div>
            </div>

            {calendarMode === "estimated" && (
                <Alert variant="warning" className="small py-2">
                    No future working days found in Academic Calendar — using an estimate of <strong>36 remaining working days</strong> (6 per Day Order). Populate the Academic Calendar for exact forecasts.
                </Alert>
            )}

            <Row className="g-2 g-md-3 mb-3">
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">Remaining Working Days</div>
                        <div className="fs-4 fw-bold text-primary">{remainingWorkingDays}</div>
                    </Card.Body></Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">On Track</div>
                        <div className="fs-4 fw-bold text-success">{stats.on_track || 0}</div>
                    </Card.Body></Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">At Risk (-1 to -6h)</div>
                        <div className="fs-4 fw-bold text-warning-emphasis">{stats.at_risk || 0}</div>
                    </Card.Body></Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">Behind (&lt;-6h)</div>
                        <div className="fs-4 fw-bold text-danger">{stats.behind || 0}</div>
                    </Card.Body></Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <DataTable data={rows} columns={columns} searchPlaceholder="Search subject, class, faculty..." />
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
