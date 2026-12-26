import { Head, Link } from "@inertiajs/react";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Badge, Button, Card, Col, Form, Row } from "react-bootstrap";

function MiniQr({ url, size = 120 }) {
    const [src, setSrc] = useState("");
    useEffect(() => {
        let alive = true;
        QRCode.toDataURL(url, { width: size, margin: 1 })
            .then((d) => alive && setSrc(d))
            .catch(() => alive && setSrc(""));
        return () => {
            alive = false;
        };
    }, [url, size]);
    if (!src) return null;
    return <img src={src} alt="Timetable QR code" width={size} height={size} className="border rounded p-1 bg-white" />;
}

export default function TimetableDirectory({ classes = [], institution = "Master Timetable", semester = "Odd", academicYear = "" }) {
    const [search, setSearch] = useState("");
    const filtered = classes.filter((c) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return `${c.name} ${c.year} ${c.department}`.toLowerCase().includes(q);
    });

    return (
        <div className="min-vh-100 bg-light py-4">
            <Head title={`Public Class Timetables — ${institution}`} />
            <div className="container">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4 no-print">
                    <div>
                        <h3 className="fw-bold mb-0">{institution}</h3>
                        <div className="text-muted small">
                            Public Read-Only Class Timetable Boards {academicYear ? `• ${academicYear}` : ""} • {semester} Semester
                        </div>
                    </div>
                    <div className="d-flex gap-2">
                        <Form.Control
                            size="sm"
                            placeholder="Filter class or department..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            style={{ width: 220 }}
                        />
                        <Button size="sm" variant="outline-primary" onClick={() => window.print()}>
                            <i className="bi bi-printer me-1"></i>Print QR Sheet
                        </Button>
                        <Link href="/login" className="btn btn-sm btn-outline-secondary">
                            Staff Login
                        </Link>
                    </div>
                </div>

                <Row className="g-3">
                    {filtered.map((c) => (
                        <Col xs={12} sm={6} md={4} lg={3} key={c.id}>
                            <Card className="h-100 text-center shadow-sm border-light-subtle">
                                <Card.Body className="d-flex flex-column align-items-center">
                                    <Badge bg="primary" className="mb-2">{c.department}</Badge>
                                    <h6 className="fw-bold mb-0">{c.name}</h6>
                                    <div className="text-muted small mb-2">Year {c.year}</div>
                                    <div className="my-2">
                                        <MiniQr url={c.url} size={130} />
                                    </div>
                                    <a href={`/public/timetable/${c.id}`} className="btn btn-sm btn-outline-primary mt-auto w-100 no-print">
                                        Open Timetable
                                    </a>
                                </Card.Body>
                            </Card>
                        </Col>
                    ))}
                </Row>
            </div>
        </div>
    );
}
