import { Head, Link } from "@inertiajs/react";
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Badge, Button, Card, Table } from "react-bootstrap";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

export default function ClassTimetable({
    schoolClass,
    slots = [],
    periodsPerDay = 6,
    timings = [],
    institution = "Master Timetable",
    semester = "Odd",
    academicYear = "",
}) {
    const [qrSrc, setQrSrc] = useState("");
    useEffect(() => {
        if (!schoolClass?.url) return;
        QRCode.toDataURL(schoolClass.url, { width: 96, margin: 1 })
            .then(setQrSrc)
            .catch(() => setQrSrc(""));
    }, [schoolClass?.url]);

    const grid = useMemo(() => {
        const map = {};
        slots.forEach((s) => {
            const key = `${s.day_of_week}-${s.period_no}`;
            if (!map[key]) map[key] = [];
            map[key].push(s);
        });
        return map;
    }, [slots]);

    const periods = Array.from({ length: periodsPerDay }, (_, i) => i + 1);

    return (
        <div className="min-vh-100 bg-light py-4">
            <Head title={`${schoolClass?.name} Timetable — ${institution}`} />
            <div className="container-fluid" style={{ maxWidth: 1200 }}>
                <Card className="shadow-sm border-0">
                    <Card.Body className="p-4">
                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 pb-3 mb-3 border-bottom">
                            <div>
                                <div className="text-muted small">{institution}</div>
                                <h4 className="fw-bold mb-1">
                                    {schoolClass?.name} — Year {schoolClass?.year}
                                </h4>
                                <div className="d-flex flex-wrap gap-2">
                                    <Badge bg="primary">{schoolClass?.department}</Badge>
                                    <Badge bg="secondary">{semester} Semester</Badge>
                                    {academicYear && <Badge bg="light" text="dark" className="border">{academicYear}</Badge>}
                                </div>
                            </div>
                            <div className="d-flex align-items-center gap-3">
                                {qrSrc && <img src={qrSrc} alt="Scan QR" width={88} height={88} className="border rounded p-1 bg-white" />}
                                <div className="d-flex flex-column gap-1 no-print">
                                    <Button size="sm" variant="primary" onClick={() => window.print()}>
                                        <i className="bi bi-printer me-1"></i>Print Board
                                    </Button>
                                    <Link href="/public/timetables" className="btn btn-sm btn-outline-secondary">
                                        All Classes
                                    </Link>
                                </div>
                            </div>
                        </div>

                        <Table bordered responsive className="align-middle mb-0">
                            <thead className="table-light text-center">
                                <tr>
                                    <th style={{ width: 90 }}>Day Order</th>
                                    {periods.map((p) => (
                                        <th key={p}>
                                            <div>Period {ROMAN[p - 1] || p}</div>
                                            {timings[p - 1] && (
                                                <div className="fw-normal text-muted" style={{ fontSize: "0.72rem" }}>
                                                    {timings[p - 1]}
                                                </div>
                                            )}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {[1, 2, 3, 4, 5, 6].map((day) => (
                                    <tr key={day}>
                                        <td className="text-center fw-bold bg-light">Day {ROMAN[day - 1]}</td>
                                        {periods.map((p) => {
                                            const items = grid[`${day}-${p}`] || [];
                                            return (
                                                <td key={p} className="p-2" style={{ minWidth: 130, verticalAlign: "top" }}>
                                                    {items.length === 0 ? (
                                                        <div className="text-center text-muted small">—</div>
                                                    ) : (
                                                        items.map((it) => (
                                                            <div key={it.id} className="mb-1 last:mb-0">
                                                                <div className="fw-semibold small">{it.subject_name}</div>
                                                                <div className="text-muted" style={{ fontSize: "0.74rem" }}>
                                                                    {it.faculty_name}
                                                                    {it.room_no ? ` • ${it.room_no}` : ""}
                                                                </div>
                                                            </div>
                                                        ))
                                                    )}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    </Card.Body>
                </Card>
            </div>
        </div>
    );
}
