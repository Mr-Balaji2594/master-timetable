import { Head, router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, Modal, Row, Table } from "react-bootstrap";
import Select2 from "../../Components/Select2";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const natureLabels = {
    casual: "CL",
    medical: "ML",
    onduty: "OD",
    early_permission: "Early",
    late_permission: "Late",
    deputation: "Dep",
    earned: "EL",
    loss_of_pay: "LOP",
};

const statusColors = {
    approved: "success",
    pending_principal: "info",
    pending_hod: "warning",
};

export default function Index({
    month,
    monthLabel,
    year,
    monthNum,
    daysInMonth,
    firstDayOfWeek,
    entriesByDate = {},
    departments = [],
}) {
    const { auth } = usePage().props;
    const user = auth?.user;
    const isStaff = user?.role === "staff";

    const [selectedMonth, setSelectedMonth] = useState(month || "");
    const [deptFilter, setDeptFilter] = useState("");
    const [dayModal, setDayModal] = useState(null);

    const changeMonth = (val) => {
        setSelectedMonth(val);
        if (val) {
            router.get("/leave-calendar", { month: val }, { preserveState: true });
        }
    };

    const stepMonth = (delta) => {
        const d = new Date(year, monthNum - 1 + delta, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        changeMonth(ym);
    };

    const filteredByDate = useMemo(() => {
        const out = {};
        Object.entries(entriesByDate || {}).forEach(([date, list]) => {
            const next = deptFilter
                ? list.filter((e) => String(e.department_id) === String(deptFilter))
                : list;
            if (next.length > 0) out[date] = next;
        });
        return out;
    }, [entriesByDate, deptFilter]);

    const overlapDays = useMemo(() => {
        let count = 0;
        Object.values(filteredByDate).forEach((list) => {
            const uniqueStaff = new Set(list.map((e) => e.employee_id));
            if (uniqueStaff.size >= 2) count++;
        });
        return count;
    }, [filteredByDate]);

    const cells = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(monthNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        cells.push({ day, dateStr, items: filteredByDate[dateStr] || [] });
    }
    while (cells.length % 7 !== 0) cells.push(null);

    const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const todayStr = (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    })();

    return (
        <AuthenticatedLayout>
            <Head title={`Leave Calendar — ${monthLabel}`} />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-calendar-event text-primary me-2"></i>
                        Leave Calendar &amp; Overlap View
                    </h4>
                    <div className="text-muted small">
                        Monthly view of approved &amp; pending leaves for <strong>{monthLabel}</strong>.
                        {overlapDays > 0 && (
                            <Badge bg="danger" className="ms-2">
                                {overlapDays} high-overlap day(s)
                            </Badge>
                        )}
                    </div>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <Button size="sm" variant="outline-secondary" onClick={() => stepMonth(-1)}>
                        <i className="bi bi-chevron-left"></i>
                    </Button>
                    <Form.Control
                        type="month"
                        size="sm"
                        value={selectedMonth}
                        onChange={(e) => changeMonth(e.target.value)}
                        style={{ width: 165 }}
                    />
                    <Button size="sm" variant="outline-secondary" onClick={() => stepMonth(1)}>
                        <i className="bi bi-chevron-right"></i>
                    </Button>
                </div>
            </div>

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
                        <Col className="d-flex flex-wrap align-items-center gap-2 justify-content-md-end small">
                            <Badge bg="success">Approved</Badge>
                            <Badge bg="info">Pending Principal</Badge>
                            <Badge bg="warning" text="dark">Pending HOD</Badge>
                            <Badge bg="danger-subtle" text="danger" className="border border-danger-subtle">
                                2+ Staff Absent (Overlap)
                            </Badge>
                        </Col>
                    </Row>

                    <div className="d-md-none text-muted small mb-2">
                        <i className="bi bi-arrows-expand-vertical me-1" style={{ transform: "rotate(90deg)", display: "inline-block" }}></i>
                        Swipe left/right to view all days of the week.
                    </div>
                    <div className="table-responsive">
                        <table className="table table-bordered mb-0" style={{ tableLayout: "fixed", minWidth: 720 }}>
                            <thead className="table-light">
                                <tr>
                                    {weekDays.map((w) => (
                                        <th key={w} className="text-center small fw-semibold py-2">
                                            {w}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {Array.from({ length: Math.ceil(cells.length / 7) }, (_, rowIdx) => (
                                    <tr key={rowIdx}>
                                        {cells.slice(rowIdx * 7, rowIdx * 7 + 7).map((cell, cIdx) => {
                                            if (!cell) {
                                                return <td key={cIdx} className="bg-light" style={{ height: 105 }} />;
                                            }
                                            const uniqueCount = new Set(cell.items.map((e) => e.employee_id)).size;
                                            const isOverlap = uniqueCount >= 2;
                                            const isToday = cell.dateStr === todayStr;

                                            return (
                                                <td
                                                    key={cIdx}
                                                    onClick={() => cell.items.length > 0 && setDayModal(cell)}
                                                    className={`p-1.5 align-top ${isOverlap ? "bg-danger-subtle bg-opacity-25" : ""}`}
                                                    style={{
                                                        height: 105,
                                                        cursor: cell.items.length > 0 ? "pointer" : "default",
                                                        outline: isToday ? "2px solid #4f46e5" : undefined,
                                                        outlineOffset: -2,
                                                    }}
                                                >
                                                    <div className="d-flex justify-content-between align-items-center mb-1">
                                                        <span className={`small fw-semibold ${isToday ? "text-primary" : "text-dark"}`}>
                                                            {cell.day}
                                                        </span>
                                                        {isOverlap && (
                                                            <Badge bg="danger" pill style={{ fontSize: "0.62rem" }}>
                                                                {uniqueCount} off
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <div className="d-flex flex-column gap-1">
                                                        {cell.items.slice(0, 3).map((e, i) => (
                                                            <div
                                                                key={`${e.id}-${i}`}
                                                                className={`rounded px-1.5 py-0.5 text-truncate bg-${statusColors[e.status] || "secondary"} ${
                                                                    e.status === "pending_hod" ? "text-dark" : "text-white"
                                                                }`}
                                                                style={{ fontSize: "0.68rem" }}
                                                                title={`${e.name} (${e.department_name}) — ${e.nature}`}
                                                            >
                                                                {e.name} ({natureLabels[e.nature] || e.nature})
                                                            </div>
                                                        ))}
                                                        {cell.items.length > 3 && (
                                                            <div className="text-muted fw-medium" style={{ fontSize: "0.68rem" }}>
                                                                +{cell.items.length - 3} more
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card.Body>
            </Card>

            <Modal show={Boolean(dayModal)} onHide={() => setDayModal(null)} size="lg">
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-calendar-day text-primary me-2"></i>
                        Leaves on {dayModal?.dateStr}
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {dayModal && (
                        <Table bordered hover size="sm" responsive className="mb-0">
                            <thead className="table-light">
                                <tr>
                                    <th>Staff</th>
                                    <th>Department</th>
                                    <th>Type</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {dayModal.items.map((e, idx) => (
                                    <tr key={`${e.id}-${idx}`}>
                                        <td className="fw-medium">{e.name}</td>
                                        <td className="small text-muted">{e.department_name}</td>
                                        <td className="small">{natureLabels[e.nature] || e.nature}</td>
                                        <td>
                                            <Badge bg={statusColors[e.status] || "secondary"} text={e.status === "pending_hod" ? "dark" : "white"}>
                                                {e.status.replace(/_/g, " ")}
                                            </Badge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={() => setDayModal(null)}>
                        Close
                    </Button>
                </Modal.Footer>
            </Modal>
        </AuthenticatedLayout>
    );
}
