import { Head } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, InputGroup, Modal, Row } from "react-bootstrap";
import Select2 from "../../Components/Select2";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const STATUS_META = {
    in_class: { bg: "primary", label: "In Class" },
    on_leave: { bg: "warning", text: "dark", label: "On Leave" },
    available: { bg: "success", label: "Available" },
    inactive: { bg: "secondary", label: "Inactive" },
};

export default function Index({
    staff = [],
    departments = [],
    currentPeriod = null,
    dayOrder = null,
    institution = "Master Timetable",
}) {
    const [search, setSearch] = useState("");
    const [dept, setDept] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [cardStaff, setCardStaff] = useState(null);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return staff.filter((s) => {
            if (dept && String(s.department_id) !== String(dept)) return false;
            if (statusFilter !== "all" && s.status !== statusFilter) return false;
            if (q) {
                const hay = `${s.name} ${s.emp_id} ${s.designation} ${s.department_name} ${s.email} ${s.phone}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [staff, search, dept, statusFilter]);

    return (
        <AuthenticatedLayout>
            <Head title="Staff Directory & Digital ID" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-person-lines-fill text-primary me-2"></i>
                        Staff Directory &amp; Live Status
                    </h4>
                    <div className="text-muted small">
                        Searchable faculty contact cards with live classroom / leave status
                        {currentPeriod ? ` (Period ${currentPeriod}${dayOrder ? ` • Day ${dayOrder}` : ""})` : " (Outside period hours)"}.
                    </div>
                </div>
                <Badge bg="secondary-subtle" text="secondary">
                    {filtered.length} member(s)
                </Badge>
            </div>

            <Card className="mb-3">
                <Card.Body className="py-2">
                    <Row className="g-2 align-items-center">
                        <Col md={5}>
                            <InputGroup size="sm">
                                <InputGroup.Text className="bg-white">
                                    <i className="bi bi-search text-muted"></i>
                                </InputGroup.Text>
                                <Form.Control
                                    placeholder="Search name, ID, designation, phone, email..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </InputGroup>
                        </Col>
                        <Col sm={6} md={4}>
                            <Select2
                                value={dept}
                                onChange={(v) => setDept(v || "")}
                                options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
                                placeholder="All Departments"
                                isClearable
                            />
                        </Col>
                        <Col sm={6} md={3}>
                            <Form.Select size="sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="all">All Statuses</option>
                                <option value="available">Available / Free</option>
                                <option value="in_class">In Class</option>
                                <option value="on_leave">On Leave</option>
                            </Form.Select>
                        </Col>
                    </Row>
                </Card.Body>
            </Card>

            {filtered.length === 0 ? (
                <Card>
                    <Card.Body className="text-center text-muted py-5">No staff members matched your search.</Card.Body>
                </Card>
            ) : (
                <Row className="g-3">
                    {filtered.map((s) => {
                        const meta = STATUS_META[s.status] || STATUS_META.available;
                        return (
                            <Col sm={6} lg={4} key={s.id}>
                                <Card className="h-100 border border-light-subtle shadow-sm">
                                    <Card.Body className="d-flex flex-column">
                                        <div className="d-flex align-items-start gap-3 mb-2">
                                            {s.photo_url ? (
                                                <img
                                                    src={s.photo_url}
                                                    alt={s.name}
                                                    className="rounded-circle object-fit-cover flex-shrink-0"
                                                    style={{ width: 52, height: 52 }}
                                                />
                                            ) : (
                                                <div
                                                    className="rounded-circle bg-primary-subtle text-primary fw-bold d-flex align-items-center justify-content-center flex-shrink-0"
                                                    style={{ width: 52, height: 52, fontSize: "1.2rem" }}
                                                >
                                                    {(s.name || "?").charAt(0).toUpperCase()}
                                                </div>
                                            )}
                                            <div className="min-w-0 flex-grow-1">
                                                <div className="fw-bold text-truncate">{s.name}</div>
                                                <div className="text-muted small text-truncate">
                                                    {s.designation || s.role.replace(/_/g, " ")}
                                                </div>
                                                <div className="text-muted" style={{ fontSize: "0.78rem" }}>
                                                    {s.emp_id} • {s.department_name}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="mb-2">
                                            <Badge bg={meta.bg} text={meta.text}>
                                                {s.status_label}
                                            </Badge>
                                            {s.class_info && (
                                                <div className="text-muted small mt-1">
                                                    {s.class_info.subject_name} ({s.class_info.class_name})
                                                </div>
                                            )}
                                        </div>

                                        <div className="small text-muted mb-3">
                                            {s.email && (
                                                <div className="text-truncate">
                                                    <i className="bi bi-envelope me-1"></i>
                                                    <a href={`mailto:${s.email}`} className="text-decoration-none">{s.email}</a>
                                                </div>
                                            )}
                                            {s.phone && (
                                                <div>
                                                    <i className="bi bi-telephone me-1"></i>
                                                    <a href={`tel:${s.phone}`} className="text-decoration-none">{s.phone}</a>
                                                </div>
                                            )}
                                        </div>

                                        <div className="mt-auto">
                                            <Button
                                                size="sm"
                                                variant="outline-primary"
                                                className="w-100"
                                                onClick={() => setCardStaff(s)}
                                            >
                                                <i className="bi bi-person-vcard me-1"></i>View Digital ID Card
                                            </Button>
                                        </div>
                                    </Card.Body>
                                </Card>
                            </Col>
                        );
                    })}
                </Row>
            )}

            <Modal show={Boolean(cardStaff)} onHide={() => setCardStaff(null)} centered>
                <Modal.Header closeButton className="no-print">
                    <Modal.Title className="fs-6">Digital ID / Contact Card</Modal.Title>
                </Modal.Header>
                <Modal.Body id="print-area">
                    {cardStaff && (
                        <div className="border rounded-3 overflow-hidden text-center shadow-sm">
                            <div className="bg-primary text-white py-3 px-2">
                                <div className="fw-bold">{institution}</div>
                                <div className="small opacity-75">OFFICIAL STAFF ID CARD</div>
                            </div>
                            <div className="p-4 bg-white">
                                {cardStaff.photo_url ? (
                                    <img
                                        src={cardStaff.photo_url}
                                        alt={cardStaff.name}
                                        className="rounded-circle object-fit-cover border border-3 border-primary-subtle mb-3"
                                        style={{ width: 92, height: 92 }}
                                    />
                                ) : (
                                    <div
                                        className="rounded-circle bg-primary-subtle text-primary fw-bold d-flex align-items-center justify-content-center mx-auto mb-3"
                                        style={{ width: 92, height: 92, fontSize: "2.2rem" }}
                                    >
                                        {(cardStaff.name || "?").charAt(0).toUpperCase()}
                                    </div>
                                )}
                                <h5 className="fw-bold mb-1">{cardStaff.name}</h5>
                                <div className="text-primary fw-medium small mb-1">
                                    {cardStaff.designation || cardStaff.role.replace(/_/g, " ")}
                                </div>
                                <Badge bg="dark" className="mb-3">{cardStaff.emp_id}</Badge>
                                <div className="small text-muted border-top pt-2 text-start">
                                    <div><strong>Department:</strong> {cardStaff.department_name}</div>
                                    {cardStaff.email && <div><strong>Email:</strong> {cardStaff.email}</div>}
                                    {cardStaff.phone && <div><strong>Phone:</strong> {cardStaff.phone}</div>}
                                    {cardStaff.mode && <div><strong>Mode:</strong> {cardStaff.mode}</div>}
                                </div>
                            </div>
                        </div>
                    )}
                </Modal.Body>
                <Modal.Footer className="no-print">
                    <Button size="sm" variant="secondary" onClick={() => setCardStaff(null)}>Close</Button>
                    <Button size="sm" variant="primary" onClick={() => window.print()}>
                        <i className="bi bi-printer me-1"></i>Print ID Card
                    </Button>
                </Modal.Footer>
            </Modal>
        </AuthenticatedLayout>
    );
}
