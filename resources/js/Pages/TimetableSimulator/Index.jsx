import { Head, router, useForm, usePage } from "@inertiajs/react";
import { useState } from "react";
import {
    Alert,
    Badge,
    Button,
    Card,
    Col,
    Form,
    Modal,
    Row,
    Table,
} from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import { showConfirm } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

export default function Index({
    drafts = [],
    selectedDraft = null,
    slots = [],
    clashes = [],
    whatIfResult = null,
    departments = [],
    employees = [],
    canManageAll = false,
    defaultSemester = "Odd",
}) {
    const { flash } = usePage().props;
    const [showNew, setShowNew] = useState(false);
    const [editSlot, setEditSlot] = useState(null);
    const [whatIfEmp, setWhatIfEmp] = useState(whatIfResult ? String(whatIfResult.employee_id) : "");

    const newForm = useForm({
        name: `Draft Simulation — ${defaultSemester} Sem`,
        semester: defaultSemester,
        department_id: canManageAll ? "" : String(departments[0]?.id || ""),
        notes: "",
    });

    const slotForm = useForm({
        employee_id: "",
        day_of_week: "1",
        period_no: "1",
        room_no: "",
    });

    const createDraft = (e) => {
        e.preventDefault();
        newForm.post("/timetable-simulator/drafts", {
            onSuccess: () => setShowNew(false),
        });
    };

    const selectDraft = (id, whatIfId = "") => {
        router.get(
            "/timetable-simulator",
            { draft_id: id, what_if_employee_id: whatIfId },
            { preserveState: true, replace: true },
        );
    };

    const openEditSlot = (s) => {
        slotForm.setData({
            employee_id: String(s.employee_id),
            day_of_week: String(s.day_of_week),
            period_no: String(s.period_no),
            room_no: s.room_no || "",
        });
        setEditSlot(s);
    };

    const saveSlot = (e) => {
        e.preventDefault();
        if (!editSlot) return;
        slotForm.put(`/timetable-simulator/slots/${editSlot.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditSlot(null),
        });
    };

    const publishDraft = () => {
        if (!selectedDraft) return;
        showConfirm(
            "Publish Draft to Live Timetable?",
            "This replaces the current live timetable slots for this draft's semester & scope atomically.",
        ).then((r) => {
            if (r.isConfirmed) {
                router.post(`/timetable-simulator/drafts/${selectedDraft.id}/publish`, {}, { preserveScroll: true });
            }
        });
    };

    const deleteDraft = (d) => {
        showConfirm("Delete Sandbox Draft?", `Delete "${d.name}"? Live timetable is unaffected.`).then((r) => {
            if (r.isConfirmed) {
                router.delete(`/timetable-simulator/drafts/${d.id}`);
            }
        });
    };

    return (
        <AuthenticatedLayout>
            <Head title="What-If Timetable Simulator" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-boxes text-primary me-2"></i>
                        &ldquo;What-If&rdquo; Timetable Simulator
                    </h4>
                    <div className="text-muted small">
                        Clone your live timetable into a safe sandbox, simulate staff changes &amp; clashes, and publish atomically only when 100% conflict-free.
                    </div>
                </div>
                <Button size="sm" variant="primary" onClick={() => setShowNew(true)}>
                    <i className="bi bi-plus-lg me-1"></i>New Sandbox Draft
                </Button>
            </div>

            <Row className="g-3">
                <Col lg={4}>
                    <Card>
                        <Card.Header className="bg-white fw-semibold small">
                            Sandbox Drafts ({drafts.length})
                        </Card.Header>
                        <Card.Body className="p-2">
                            {drafts.length === 0 ? (
                                <div className="text-muted small text-center py-4">
                                    No drafts yet. Click <strong>New Sandbox Draft</strong> to clone your live timetable.
                                </div>
                            ) : (
                                drafts.map((d) => (
                                    <div
                                        key={d.id}
                                        className={`p-2 rounded border mb-2 ${selectedDraft?.id === d.id ? "border-primary bg-primary-subtle bg-opacity-25" : "bg-white"}`}
                                        style={{ cursor: "pointer" }}
                                        onClick={() => selectDraft(d.id)}
                                    >
                                        <div className="d-flex justify-content-between align-items-start gap-2">
                                            <div className="fw-semibold small">{d.name}</div>
                                            <Badge bg={d.status === "published" ? "success" : "warning"} text={d.status === "published" ? "white" : "dark"}>
                                                {d.status}
                                            </Badge>
                                        </div>
                                        <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                                            {d.department_name} • {d.semester} • {d.slots_count} slots
                                        </div>
                                        <div className="text-end mt-1">
                                            <Button
                                                size="sm"
                                                variant="link"
                                                className="text-danger p-0 small text-decoration-none"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    deleteDraft(d);
                                                }}
                                            >
                                                Delete
                                            </Button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </Card.Body>
                    </Card>
                </Col>

                <Col lg={8}>
                    {!selectedDraft ? (
                        <Card>
                            <Card.Body className="text-center text-muted py-5">
                                Select a sandbox draft on the left (or create a new one) to run simulations.
                            </Card.Body>
                        </Card>
                    ) : (
                        <>
                            <Card className="mb-3">
                                <Card.Body className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                                    <div>
                                        <div className="fw-bold">{selectedDraft.name}</div>
                                        <div className="small text-muted">
                                            {slots.length} slot(s) •{" "}
                                            <span className={clashes.length > 0 ? "text-danger fw-semibold" : "text-success fw-semibold"}>
                                                {clashes.length} clash(es)
                                            </span>
                                        </div>
                                    </div>
                                    <div className="d-flex flex-wrap gap-2 align-items-center">
                                        <div style={{ minWidth: 210 }}>
                                            <Select2
                                                value={whatIfEmp}
                                                onChange={(v) => {
                                                    const id = String(v ?? "");
                                                    setWhatIfEmp(id);
                                                    selectDraft(selectedDraft.id, id);
                                                }}
                                                options={employees.map((e) => ({ value: String(e.id), label: `What-If Leave: ${e.name}` }))}
                                                placeholder="What-If Faculty Absent?"
                                                isClearable
                                            />
                                        </div>
                                        {selectedDraft.status === "draft" && (
                                            <>
                                                <Button
                                                    size="sm"
                                                    variant="outline-primary"
                                                    onClick={() => {
                                                        showConfirm(
                                                            "Auto-Generate Schedule?",
                                                            "Re-arrange this draft's slots using hard clash rules (faculty/class/room) and soft balance rules (daily load & consecutive periods).",
                                                        ).then((r) => {
                                                            if (r.isConfirmed) {
                                                                router.post(`/timetable-simulator/drafts/${selectedDraft.id}/auto-generate`, {}, { preserveScroll: true });
                                                            }
                                                        });
                                                    }}
                                                >
                                                    <i className="bi bi-magic me-1"></i>Auto-Generate
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="success"
                                                    disabled={clashes.length > 0}
                                                    onClick={publishDraft}
                                                >
                                                    <i className="bi bi-cloud-upload me-1"></i>Publish Live
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </Card.Body>
                            </Card>

                            {clashes.length > 0 && (
                                <Alert variant="danger" className="small">
                                    <strong>{clashes.length} clash(es) detected — resolve before publishing:</strong>
                                    <ul className="mb-0 mt-1">
                                        {clashes.slice(0, 8).map((c, idx) => (
                                            <li key={idx}>Day {ROMAN[c.day - 1] || c.day} P{c.period} ({c.type}): {c.detail}</li>
                                        ))}
                                    </ul>
                                </Alert>
                            )}

                            {whatIfResult && (
                                <Alert variant="warning" className="small">
                                    <strong>What-If Impact:</strong> If <strong>{whatIfResult.employee_name}</strong> is unavailable,{" "}
                                    <strong>{whatIfResult.impacted_count}</strong> period(s) need reassignment.
                                </Alert>
                            )}

                            <Card>
                                <Card.Body className="p-0">
                                    <div className="table-responsive" style={{ maxHeight: 460 }}>
                                        <Table hover size="sm" className="align-middle mb-0">
                                            <thead className="table-light sticky-top">
                                                <tr>
                                                    <th>Day / Period</th>
                                                    <th>Class</th>
                                                    <th>Subject</th>
                                                    <th>Faculty</th>
                                                    <th>Room</th>
                                                    <th className="text-end">Action</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {slots.map((s) => {
                                                    const impacted = whatIfResult && s.employee_id === whatIfResult.employee_id;
                                                    return (
                                                        <tr key={s.id} className={impacted ? "table-warning" : ""}>
                                                            <td className="text-nowrap fw-semibold">
                                                                Day {ROMAN[s.day_of_week - 1] || s.day_of_week} · P{s.period_no}
                                                            </td>
                                                            <td>{s.class_name}</td>
                                                            <td className="small">{s.subject_code} — {s.subject_name}</td>
                                                            <td>{s.employee_name}</td>
                                                            <td>{s.room_no || "—"}</td>
                                                            <td className="text-end">
                                                                {selectedDraft.status === "draft" && (
                                                                    <Button size="sm" variant="outline-primary" className="py-0 px-2" onClick={() => openEditSlot(s)}>
                                                                        Reassign
                                                                    </Button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </Table>
                                    </div>
                                </Card.Body>
                            </Card>
                        </>
                    )}
                </Col>
            </Row>

            <Modal show={showNew} onHide={() => setShowNew(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">Create Timetable Sandbox Draft</Modal.Title>
                </Modal.Header>
                <Form onSubmit={createDraft}>
                    <Modal.Body>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Draft Name *</Form.Label>
                            <Form.Control required maxLength={160} value={newForm.data.name} onChange={(e) => newForm.setData("name", e.target.value)} />
                        </Form.Group>
                        <Row className="g-2 mb-2">
                            <Col xs={6}>
                                <Form.Label className="small fw-semibold">Semester *</Form.Label>
                                <Form.Select value={newForm.data.semester} onChange={(e) => newForm.setData("semester", e.target.value)}>
                                    <option value="Odd">Odd</option>
                                    <option value="Even">Even</option>
                                </Form.Select>
                            </Col>
                            <Col xs={6}>
                                <Form.Label className="small fw-semibold">Department</Form.Label>
                                <Form.Select value={newForm.data.department_id} onChange={(e) => newForm.setData("department_id", e.target.value)}>
                                    {canManageAll && <option value="">All Departments</option>}
                                    {departments.map((d) => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
                                </Form.Select>
                            </Col>
                        </Row>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Notes</Form.Label>
                            <Form.Control as="textarea" rows={2} value={newForm.data.notes} onChange={(e) => newForm.setData("notes", e.target.value)} />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowNew(false)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={newForm.processing}>Clone &amp; Create</Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal show={Boolean(editSlot)} onHide={() => setEditSlot(null)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">Reassign Sandbox Slot</Modal.Title>
                </Modal.Header>
                <Form onSubmit={saveSlot}>
                    <Modal.Body>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Faculty *</Form.Label>
                            <Select2
                                value={slotForm.data.employee_id}
                                onChange={(v) => slotForm.setData("employee_id", String(v ?? ""))}
                                options={employees.map((e) => ({ value: String(e.id), label: `${e.name} (${e.emp_id})` }))}
                            />
                        </Form.Group>
                        <Row className="g-2">
                            <Col xs={4}>
                                <Form.Label className="small fw-semibold">Day</Form.Label>
                                <Form.Select value={slotForm.data.day_of_week} onChange={(e) => slotForm.setData("day_of_week", e.target.value)}>
                                    {ROMAN.map((r, i) => <option key={r} value={String(i + 1)}>Day {r}</option>)}
                                </Form.Select>
                            </Col>
                            <Col xs={4}>
                                <Form.Label className="small fw-semibold">Period</Form.Label>
                                <Form.Control type="number" min={1} max={12} value={slotForm.data.period_no} onChange={(e) => slotForm.setData("period_no", e.target.value)} />
                            </Col>
                            <Col xs={4}>
                                <Form.Label className="small fw-semibold">Room</Form.Label>
                                <Form.Control maxLength={50} value={slotForm.data.room_no} onChange={(e) => slotForm.setData("room_no", e.target.value)} />
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setEditSlot(null)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={slotForm.processing}>Update Draft Slot</Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
