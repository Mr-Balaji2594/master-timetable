import { Head, Link, router } from "@inertiajs/react";
import { Badge, Button, Card, Col, Form, ProgressBar, Row } from "react-bootstrap";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Readiness({
    year = "2026",
    semester = "Odd",
    score = 0,
    checks = [],
    noSlotsCount = 0,
    noSlotsSamples = [],
}) {
    const currentYear = new Date().getFullYear();
    const yearOptions = [0, 1, 2, 3].map((o) => String(currentYear - o));

    const scoreColor = score >= 85 ? "success" : score >= 60 ? "warning" : "danger";

    return (
        <AuthenticatedLayout>
            <Head title="NAAC / IQAC Readiness Detector" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-shield-check text-primary me-2"></i>
                        NAAC / IQAC Readiness &amp; Anomaly Detector
                    </h4>
                    <div className="text-muted small">
                        Continuous inspection audit for {year} ({semester} Semester) — catches missing proofs, CO–PO gaps, and unclosed ATRs early.
                    </div>
                </div>
                <Form.Select
                    size="sm"
                    style={{ width: 110 }}
                    value={year}
                    onChange={(e) => router.get("/iqac-readiness", { year: e.target.value }, { preserveState: true })}
                >
                    {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
                </Form.Select>
            </div>

            <Card className="mb-3 border-0 shadow-sm">
                <Card.Body className="d-flex flex-wrap align-items-center gap-4">
                    <div className="text-center px-3">
                        <div className={`display-4 fw-bold text-${scoreColor}`}>{score}%</div>
                        <div className="small text-muted fw-semibold">Readiness Score</div>
                    </div>
                    <div className="flex-grow-1" style={{ minWidth: 220 }}>
                        <ProgressBar now={score} variant={scoreColor} style={{ height: 18 }} className="mb-2" />
                        <div className="small text-muted">
                            {checks.filter((c) => c.passed).length} of {checks.length} automated NAAC / AISHE checks passed.
                            {noSlotsCount > 0 && ` • ${noSlotsCount} active faculty currently have no approved timetable slots.`}
                        </div>
                    </div>
                    <Link href="/iqac-reports" className="btn btn-sm btn-outline-primary">
                        <i className="bi bi-file-earmark-bar-graph me-1"></i>Open IQAC Reports
                    </Link>
                </Card.Body>
            </Card>

            <Row className="g-3">
                {checks.map((c) => (
                    <Col md={6} key={c.key}>
                        <Card className={`h-100 border ${c.passed ? "border-success-subtle" : c.severity === "high" ? "border-danger-subtle" : "border-warning-subtle"}`}>
                            <Card.Body>
                                <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                                    <div>
                                        <div className="text-muted" style={{ fontSize: "0.72rem" }}>{c.criterion}</div>
                                        <div className="fw-bold">{c.title}</div>
                                    </div>
                                    <Badge bg={c.passed ? "success" : c.severity === "high" ? "danger" : "warning"} text={!c.passed && c.severity !== "high" ? "dark" : "white"}>
                                        {c.passed ? "OK" : `${c.issues_count} issue(s)`}
                                    </Badge>
                                </div>
                                <div className="small text-muted mb-2">
                                    Score: <strong>{c.score}</strong> / {c.weight} pts
                                </div>
                                {c.samples?.length > 0 && (
                                    <div className="bg-light rounded p-2 mb-2 small" style={{ maxHeight: 120, overflowY: "auto" }}>
                                        {c.samples.map((s, idx) => (
                                            <div key={idx} className="d-flex justify-content-between gap-2">
                                                <span className="text-truncate">{s.name} ({s.emp_id})</span>
                                                <span className="text-muted text-nowrap">{s.detail}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <Link href={c.href} className="btn btn-sm btn-outline-primary">
                                    {c.passed ? "View Records" : "Fix Now"} <i className="bi bi-arrow-right ms-1"></i>
                                </Link>
                            </Card.Body>
                        </Card>
                    </Col>
                ))}
            </Row>

            {noSlotsSamples.length > 0 && (
                <Card className="mt-3 border-light-subtle">
                    <Card.Header className="bg-white fw-semibold small">
                        <i className="bi bi-info-circle text-info me-1"></i>
                        Active Faculty Without Approved Timetable Slots ({noSlotsCount})
                    </Card.Header>
                    <Card.Body className="py-2 small">
                        <div className="d-flex flex-wrap gap-2">
                            {noSlotsSamples.map((s) => (
                                <Badge key={s.emp_id} bg="light" text="dark" className="border">
                                    {s.name} ({s.dept})
                                </Badge>
                            ))}
                        </div>
                    </Card.Body>
                </Card>
            )}
        </AuthenticatedLayout>
    );
}
