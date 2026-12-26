import { Head } from "@inertiajs/react";
import { useMemo } from "react";
import { Badge, Card, Col, ProgressBar, Row } from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const bandBadge = (band) => {
    if (band === "overloaded") return <Badge bg="danger">Overloaded</Badge>;
    if (band === "heavy") return <Badge bg="warning" text="dark">Heavy</Badge>;
    if (band === "balanced") return <Badge bg="success">Balanced</Badge>;
    return <Badge bg="info">Light</Badge>;
};

export default function FairnessRadar({ rows = [], semester = "Odd", avgLoad = 0, stats = {} }) {
    const columns = useMemo(
        () => [
            {
                header: "Faculty",
                accessorKey: "name",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.name}</div>
                        <div className="text-muted small">{row.original.emp_id} • {row.original.department_name}</div>
                    </div>
                ),
            },
            { header: "Hrs/Wk", accessorKey: "weekly_hours" },
            {
                header: "Max Streak",
                accessorKey: "max_streak",
                cell: ({ getValue }) => {
                    const s = Number(getValue() || 0);
                    return <span className={s >= 4 ? "text-danger fw-bold" : s >= 3 ? "text-warning-emphasis fw-semibold" : ""}>{s} hrs</span>;
                },
            },
            { header: "Subs (Mo)", accessorKey: "monthly_subs" },
            { header: "Exam Duties", accessorKey: "exam_duties" },
            { header: "Admin Load", accessorKey: "admin_load" },
            {
                header: "True Load Index",
                accessorKey: "load_index",
                cell: ({ row }) => {
                    const v = Number(row.original.load_index || 0);
                    const variant = row.original.band === "overloaded" ? "danger" : row.original.band === "heavy" ? "warning" : row.original.band === "balanced" ? "success" : "info";
                    return (
                        <div style={{ minWidth: 130 }}>
                            <div className="small fw-bold">{v}</div>
                            <ProgressBar now={Math.min(100, v)} variant={variant} style={{ height: 6 }} />
                        </div>
                    );
                },
            },
            { header: "Status", accessorKey: "band", cell: ({ getValue }) => bandBadge(getValue()) },
        ],
        [],
    );

    return (
        <AuthenticatedLayout>
            <Head title="Fairness & Burnout Radar" />

            <div className="mb-3">
                <h4 className="mb-0 fw-bold">
                    <i className="bi bi-speedometer text-primary me-2"></i>
                    Fairness &amp; Burnout Radar
                </h4>
                <div className="text-muted small">
                    True Faculty Load Index ({semester} Semester) combining scheduled hours, consecutive-period streaks, monthly substitutions, exam invigilation, and HOD/Acting admin load.
                </div>
            </div>

            <Row className="g-2 g-md-3 mb-3">
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">Average Load Index</div>
                        <div className="fs-4 fw-bold text-primary">{avgLoad}</div>
                    </Card.Body></Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">Overloaded (85+)</div>
                        <div className="fs-4 fw-bold text-danger">{stats.overloaded || 0}</div>
                    </Card.Body></Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">Heavy (60–84)</div>
                        <div className="fs-4 fw-bold text-warning-emphasis">{stats.heavy || 0}</div>
                    </Card.Body></Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle"><Card.Body className="py-2 px-3">
                        <div className="text-muted small">Balanced / Light</div>
                        <div className="fs-4 fw-bold text-success">{(stats.balanced || 0) + (stats.light || 0)}</div>
                    </Card.Body></Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <DataTable data={rows} columns={columns} searchPlaceholder="Search faculty, department..." />
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
