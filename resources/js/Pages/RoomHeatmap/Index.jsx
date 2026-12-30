import { Head, router } from "@inertiajs/react";
import { Badge, Button, Card, Col, Row, Table } from "react-bootstrap";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

export default function Index({
    semester = "Odd",
    periodsPerDay = 6,
    selectedDay = 1,
    rooms = [],
    stats = {},
    usingFallback = false,
    partialFallback = false,
}) {
    const periods = Array.from({ length: periodsPerDay }, (_, i) => i + 1);

    return (
        <AuthenticatedLayout>
            <Head title="Room & Lab Occupancy Heatmap" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-grid-3x2-gap-fill text-primary me-2"></i>
                        Classroom &amp; Lab Occupancy Heatmap
                    </h4>
                    <div className="text-muted small">
                        Weekly utilization percentages and per-period room occupancy ({semester} Semester).
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-1">
                    {ROMAN.map((r, i) => (
                        <Button
                            key={r}
                            size="sm"
                            variant={selectedDay === i + 1 ? "primary" : "outline-secondary"}
                            onClick={() => router.get("/room-heatmap", { day: i + 1 }, { preserveState: true })}
                        >
                            Day {r}
                        </Button>
                    ))}
                </div>
            </div>

            <Row className="g-2 g-md-3 mb-3">
                <Col xs={6} lg={3}><Card className="border-light-subtle"><Card.Body className="py-2 px-3"><div className="text-muted small">Active Rooms</div><div className="fs-4 fw-bold text-primary">{stats.total_rooms || 0}</div></Card.Body></Card></Col>
                <Col xs={6} lg={3}><Card className="border-light-subtle"><Card.Body className="py-2 px-3"><div className="text-muted small">Avg Weekly Utilization</div><div className="fs-4 fw-bold text-success">{stats.avg_utilization || 0}%</div></Card.Body></Card></Col>
                <Col xs={6} lg={3}><Card className="border-light-subtle"><Card.Body className="py-2 px-3"><div className="text-muted small">Peak Period (Day {ROMAN[selectedDay - 1]})</div><div className="fs-4 fw-bold text-warning-emphasis">{stats.peak_period ? `P${stats.peak_period}` : "-"}</div></Card.Body></Card></Col>
                <Col xs={6} lg={3}><Card className="border-light-subtle"><Card.Body className="py-2 px-3"><div className="text-muted small">Underutilized (&lt;30%)</div><div className="fs-4 fw-bold text-info">{stats.underutilized || 0}</div></Card.Body></Card></Col>
            </Row>

            {usingFallback && (
                <div className="alert alert-info py-2 px-3 small mb-3">
                    <i className="bi bi-info-circle me-1"></i>
                    {partialFallback
                        ? "Some timetable slots are missing Room No., so those entries are grouped by class block/name."
                        : "No explicit room numbers were found on timetable slots, so occupancy is grouped by class block/name."}{" "}
                    Assign <strong>Room No.</strong> on timetable slots for exact room-level tracking.
                </div>
            )}

            <Card>
                <Card.Body className="p-0">
                    <div className="table-responsive">
                        <Table bordered size="sm" className="align-middle mb-0">
                            <thead className="table-light">
                                <tr>
                                    <th style={{ minWidth: 110 }}>Room</th>
                                    <th style={{ width: 100 }} className="text-center">Weekly %</th>
                                    {periods.map((p) => (
                                        <th key={p} className="text-center" style={{ minWidth: 130 }}>Period {p}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {rooms.length === 0 ? (
                                    <tr>
                                        <td colSpan={periods.length + 2} className="text-center text-muted py-5">
                                            No room numbers assigned to approved timetable slots yet.
                                        </td>
                                    </tr>
                                ) : (
                                    rooms.map((rm) => (
                                        <tr key={rm.room_no}>
                                            <td className="fw-bold">{rm.room_no}</td>
                                            <td className="text-center">
                                                <Badge bg={rm.utilization_pct >= 70 ? "danger" : rm.utilization_pct >= 40 ? "warning" : "success"} text={rm.utilization_pct >= 40 && rm.utilization_pct < 70 ? "dark" : "white"}>
                                                    {rm.utilization_pct}%
                                                </Badge>
                                                <div className="text-muted" style={{ fontSize: "0.68rem" }}>{rm.used_slots}/{rm.total_slots}</div>
                                            </td>
                                            {periods.map((p) => {
                                                const cell = rm.day_periods?.[p];
                                                const entries = cell?.entries || (cell ? [cell] : []);
                                                const isShared = entries.length > 1;
                                                return (
                                                    <td
                                                        key={p}
                                                        className="small"
                                                        style={{
                                                            background: !cell
                                                                ? "rgba(34,197,94,0.08)"
                                                                : isShared
                                                                  ? "rgba(245,158,11,0.16)"
                                                                  : "rgba(79,70,229,0.12)",
                                                        }}
                                                    >
                                                        {cell ? (
                                                            <div className="d-flex flex-column gap-1">
                                                                {entries.map((entry, idx) => (
                                                                    <div key={`${entry.class_name}-${entry.subject_code}-${idx}`}>
                                                                        <div className="fw-semibold text-primary-emphasis">{entry.class_name}</div>
                                                                        <div className="text-muted" style={{ fontSize: "0.7rem" }}>
                                                                            {entry.subject_code} • {entry.faculty_name}
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <div className="text-center text-success fw-semibold" style={{ fontSize: "0.75rem" }}>Free</div>
                                                        )}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </Table>
                    </div>
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
