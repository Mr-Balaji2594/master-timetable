import { Head, Link } from "@inertiajs/react";
import { Badge, Button, Card, Col, Row } from "react-bootstrap";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

export default function Handover({
    institution = "Master Timetable",
    duty = {},
    recentPlans = [],
    nextPlanned = null,
}) {
    return (
        <AuthenticatedLayout>
            <Head title={`Proxy Handover Pack — ${duty.class_name || ""}`} />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 no-print">
                <Link href="/substitution" className="btn btn-sm btn-outline-secondary">
                    <i className="bi bi-arrow-left me-1"></i>Back to Substitutions
                </Link>
                <Button size="sm" variant="primary" onClick={() => window.print()}>
                    <i className="bi bi-printer me-1"></i>Print Handover Card
                </Button>
            </div>

            <div id="print-area">
                <Card className="shadow-sm border">
                    <Card.Header className="bg-primary text-white py-3">
                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                            <div>
                                <div className="small text-white-50 text-uppercase">{institution}</div>
                                <h5 className="fw-bold mb-0">Proxy Handover Pack</h5>
                            </div>
                            <Badge bg="light" text="dark" className="fs-6">
                                {duty.leave_date} • Day {ROMAN[(duty.day_of_week || 1) - 1] || duty.day_of_week} • Period {duty.period_no}
                            </Badge>
                        </div>
                    </Card.Header>
                    <Card.Body>
                        <Row className="g-3 mb-4">
                            <Col md={4}>
                                <div className="p-3 bg-light rounded border h-100">
                                    <div className="text-muted small">Class &amp; Subject</div>
                                    <div className="fw-bold">{duty.class_name}</div>
                                    <div className="small">{duty.subject_code ? `${duty.subject_code} — ` : ""}{duty.subject_name}</div>
                                    <div className="text-muted small mt-1">{duty.department_name}</div>
                                </div>
                            </Col>
                            <Col md={4}>
                                <div className="p-3 bg-light rounded border h-100">
                                    <div className="text-muted small">Absent Faculty</div>
                                    <div className="fw-bold">{duty.original_name}</div>
                                    <div className="text-muted small">{duty.original_emp_id}</div>
                                </div>
                            </Col>
                            <Col md={4}>
                                <div className="p-3 bg-success-subtle rounded border border-success-subtle h-100">
                                    <div className="text-success-emphasis small">Covering Substitute</div>
                                    <div className="fw-bold text-success-emphasis">{duty.substitute_name}</div>
                                    <div className="small text-success-emphasis">{duty.substitute_emp_id}</div>
                                </div>
                            </Col>
                        </Row>

                        {nextPlanned && (
                            <Card className="border-primary mb-4">
                                <Card.Header className="bg-primary-subtle fw-semibold small text-primary-emphasis">
                                    <i className="bi bi-arrow-right-circle me-1"></i>
                                    Suggested Topic for This Class ({nextPlanned.plan_date})
                                </Card.Header>
                                <Card.Body>
                                    <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                        <span className="fw-bold">{nextPlanned.topic}</span>
                                        <Badge bg="light" text="dark" className="border">Unit {nextPlanned.unit}</Badge>
                                        {nextPlanned.co_code && <Badge bg="primary">{nextPlanned.co_code}</Badge>}
                                        {nextPlanned.bloom_level && <Badge bg="secondary">{nextPlanned.bloom_level}</Badge>}
                                    </div>
                                    {nextPlanned.description && <p className="small text-muted mb-2">{nextPlanned.description}</p>}
                                    <div className="d-flex flex-wrap gap-2 no-print">
                                        {nextPlanned.has_attachment && (
                                            <a href={`/lesson-plans/${nextPlanned.id}/attachment`} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary">
                                                <i className="bi bi-paperclip me-1"></i>Open Lesson File
                                            </a>
                                        )}
                                        {nextPlanned.resource_url && (
                                            <a href={nextPlanned.resource_url} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-secondary">
                                                <i className="bi bi-link-45deg me-1"></i>Open Reference Slides
                                            </a>
                                        )}
                                    </div>
                                </Card.Body>
                            </Card>
                        )}

                        <h6 className="fw-bold mb-2">
                            <i className="bi bi-clock-history text-secondary me-1"></i>
                            Where the Class Stopped (Recent Approved Lesson Plans)
                        </h6>
                        {recentPlans.length === 0 ? (
                            <div className="text-muted small border rounded p-3 bg-light">
                                No previous approved lesson plans recorded for this class &amp; subject yet. You may conduct revision, problem-solving, or unit Q&amp;A.
                            </div>
                        ) : (
                            recentPlans.map((p) => (
                                <div key={p.id} className="border rounded p-3 mb-2">
                                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                                        <div className="fw-semibold">
                                            {p.topic}{" "}
                                            <Badge bg="light" text="dark" className="border ms-1">Unit {p.unit}</Badge>
                                            {p.co_code && <Badge bg="info-subtle" text="info-emphasis" className="ms-1">{p.co_code}</Badge>}
                                            {p.bloom_level && <Badge bg="secondary-subtle" text="secondary-emphasis" className="ms-1">{p.bloom_level}</Badge>}
                                        </div>
                                        <span className="text-muted small">{p.plan_date}</span>
                                    </div>
                                    {p.description && <div className="small text-muted mt-1">{p.description}</div>}
                                    {(p.has_attachment || p.resource_url) && (
                                        <div className="d-flex flex-wrap gap-2 mt-2 no-print">
                                            {p.has_attachment && (
                                                <a href={`/lesson-plans/${p.id}/attachment`} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary py-0">
                                                    <i className="bi bi-paperclip me-1"></i>{p.attachment_name || "Attachment"}
                                                </a>
                                            )}
                                            {p.resource_url && (
                                                <a href={p.resource_url} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-secondary py-0">
                                                    <i className="bi bi-box-arrow-up-right me-1"></i>Slides / Link
                                                </a>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </Card.Body>
                </Card>
            </div>
        </AuthenticatedLayout>
    );
}
