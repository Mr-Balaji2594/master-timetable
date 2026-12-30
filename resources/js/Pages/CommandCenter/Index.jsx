import { Head, Link, router, usePage } from "@inertiajs/react";
import { useState } from "react";
import {
    Alert,
    Badge,
    Button,
    Card,
    Col,
    Form,
    ProgressBar,
    Row,
    Table,
} from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

export default function Index({ board = {} }) {
    const { flash } = usePage().props;
    const [pickedSub, setPickedSub] = useState({});
    const [busySlot, setBusySlot] = useState(null);
    const [autoBusy, setAutoBusy] = useState(false);

    const gaps = board.gaps || [];
    const stats = board.stats || {};

    const navigateDate = (nextDate) => {
        router.get("/command-center", { date: nextDate }, { preserveState: true, replace: true });
    };

    const assignGap = (gap) => {
        const subId = pickedSub[gap.slot_id] || gap.candidates?.[0]?.id;
        if (!subId) return;
        setBusySlot(gap.slot_id);
        router.post(
            "/command-center/assign",
            {
                date: board.date,
                original_employee_id: gap.original_employee_id,
                substitute_employee_id: Number(subId),
                class_id: gap.class_id,
                subject_id: gap.subject_id,
                day_of_week: board.day_order,
                period_no: gap.period_no,
            },
            {
                preserveScroll: true,
                onFinish: () => setBusySlot(null),
            },
        );
    };

    const autoCoverAll = () => {
        setAutoBusy(true);
        router.post(
            "/command-center/auto-cover",
            { date: board.date },
            {
                preserveScroll: true,
                onFinish: () => setAutoBusy(false),
            },
        );
    };

    return (
        <AuthenticatedLayout>
            <Head title="Zero-Free-Class Command Center" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-radar text-danger me-2"></i>
                        Zero-Free-Class Command Center
                    </h4>
                    <div className="text-muted small">
                        Live disruption board pairing approved leaves &amp; exam duties against today&apos;s Day Order timetable with fairness-ranked substitutes.
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2 align-items-center">
                    <Form.Control
                        type="date"
                        size="sm"
                        style={{ width: 155 }}
                        value={board.date || ""}
                        onChange={(e) => navigateDate(e.target.value)}
                    />
                    {board.is_working_day && stats.uncovered > 0 && (
                        <Button
                            size="sm"
                            variant="danger"
                            disabled={autoBusy}
                            onClick={autoCoverAll}
                        >
                            <i className="bi bi-magic me-1"></i>
                            {autoBusy ? "Assigning..." : `Auto-Cover All (${stats.uncovered})`}
                        </Button>
                    )}
                </div>
            </div>

            <Row className="g-2 g-md-3 mb-3">
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">Day Order</div>
                            <div className="fs-4 fw-bold text-primary">
                                {board.is_working_day && board.day_order ? `Day ${ROMAN[board.day_order - 1] || board.day_order}` : "Holiday"}
                            </div>
                            <div className="text-muted small text-truncate">{board.remarks || board.date}</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">Unavailable Faculty</div>
                            <div className="fs-4 fw-bold text-warning-emphasis">{stats.absent_faculty || 0}</div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>Leaves &amp; exam duties</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">Uncovered Periods</div>
                            <div className={`fs-4 fw-bold ${stats.uncovered > 0 ? "text-danger" : "text-success"}`}>
                                {stats.uncovered || 0}
                                <span className="fs-6 fw-normal text-muted"> / {stats.total_at_risk || 0}</span>
                            </div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>Need substitute now</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="d-flex justify-content-between small text-muted mb-1">
                                <span>Coverage</span>
                                <span className="fw-bold text-dark">{stats.coverage_pct ?? 100}%</span>
                            </div>
                            <ProgressBar
                                now={stats.coverage_pct ?? 100}
                                variant={(stats.coverage_pct ?? 100) === 100 ? "success" : (stats.coverage_pct ?? 100) >= 60 ? "warning" : "danger"}
                                style={{ height: 10 }}
                            />
                            <div className="text-muted mt-1" style={{ fontSize: "0.72rem" }}>
                                {stats.covered || 0} covered today
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            {!board.is_working_day ? (
                <Alert variant="info">
                    <strong>{board.date}</strong> is marked as a non-working day / holiday in the Academic Calendar. Zero classes scheduled.
                </Alert>
            ) : gaps.length === 0 ? (
                <Card className="border-success">
                    <Card.Body className="text-center py-5">
                        <i className="bi bi-check-circle-fill text-success" style={{ fontSize: "2.5rem" }}></i>
                        <h5 className="fw-bold mt-2">All Clear — Zero Free Classes Today!</h5>
                        <div className="text-muted small">
                            No scheduled classes are impacted by approved leaves or exam invigilation duties on {board.date}.
                        </div>
                    </Card.Body>
                </Card>
            ) : (
                <Card>
                    <Card.Body className="p-0">
                        <div className="table-responsive">
                            <Table hover className="align-middle mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th>Period</th>
                                        <th>Class / Room</th>
                                        <th>Subject</th>
                                        <th>Absent Faculty</th>
                                        <th style={{ minWidth: 280 }}>Coverage / Best-Fit Free Faculty</th>
                                        <th className="text-end">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {gaps.map((g) => (
                                        <tr key={g.slot_id} className={g.substitution_id ? "table-success bg-opacity-25" : ""}>
                                            <td className="text-nowrap">
                                                <div className="fw-bold">P{g.period_no}</div>
                                                <div className="text-muted" style={{ fontSize: "0.72rem" }}>{g.timing}</div>
                                            </td>
                                            <td>
                                                <div className="fw-semibold">{g.class_name}</div>
                                                <div className="text-muted small">Room: {g.room_no}</div>
                                            </td>
                                            <td>
                                                <div className="fw-semibold">{g.subject_name}</div>
                                                <div className="text-muted small">{g.subject_code}</div>
                                            </td>
                                            <td>
                                                <div className="fw-semibold">{g.original_name}</div>
                                                <Badge bg="warning-subtle" text="warning-emphasis" className="small">
                                                    {g.reason}
                                                </Badge>
                                            </td>
                                            <td>
                                                {g.substitution_id ? (
                                                    <div>
                                                        <Badge bg="success" className="me-1">Covered</Badge>
                                                        <span className="fw-semibold small">{g.substitute_name}</span>
                                                    </div>
                                                ) : g.candidates.length === 0 ? (
                                                    <span className="text-danger small">No free faculty available for P{g.period_no}</span>
                                                ) : (
                                                    <Select2
                                                        value={String(pickedSub[g.slot_id] ?? g.candidates[0].id)}
                                                        onChange={(v) => setPickedSub((prev) => ({ ...prev, [g.slot_id]: String(v ?? "") }))}
                                                        options={g.candidates.map((c) => ({
                                                            value: String(c.id),
                                                            label: `${c.name} — ${c.reason} (${c.monthly_subs} sub/mo)`,
                                                        }))}
                                                    />
                                                )}
                                            </td>
                                            <td className="text-end text-nowrap">
                                                {g.substitution_id ? (
                                                    <Link
                                                        href={`/substitution/${g.substitution_id}/handover`}
                                                        className="btn btn-sm btn-outline-primary"
                                                    >
                                                        <i className="bi bi-file-earmark-medical me-1"></i>Handover Pack
                                                    </Link>
                                                ) : (
                                                    <Button
                                                        size="sm"
                                                        variant="primary"
                                                        disabled={busySlot === g.slot_id || g.candidates.length === 0}
                                                        onClick={() => assignGap(g)}
                                                    >
                                                        {busySlot === g.slot_id ? "Assigning..." : "Assign"}
                                                    </Button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </div>
                    </Card.Body>
                </Card>
            )}
        </AuthenticatedLayout>
    );
}
