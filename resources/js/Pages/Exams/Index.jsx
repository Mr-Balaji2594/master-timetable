import { Head, router, usePage } from "@inertiajs/react";
import { useState } from "react";
import {
    Badge,
    Button,
    Card,
    Col,
    Form,
    Modal,
    Nav,
    Row,
    Spinner,
    Table,
} from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Index({
    schedules = [],
    myDuties = [],
    staff = [],
    classes = [],
    subjects = [],
    defaultSemester = "Odd",
    canManage = false,
}) {
    const { flash } = usePage().props;
    const [tab, setTab] = useState(canManage ? "schedules" : "my_duties");
    const [showAdd, setShowAdd] = useState(false);
    const [editingExam, setEditingExam] = useState(null);
    const [showAssign, setShowAssign] = useState(null);
    const [showAuto, setShowAuto] = useState(null);
    const [showImport, setShowImport] = useState(false);
    const [importFile, setImportFile] = useState(null);
    const [saving, setSaving] = useState(false);

    const submitImport = (e) => {
        e.preventDefault();
        if (!importFile) return;
        setSaving(true);
        router.post(
            "/exams/import",
            { file: importFile },
            {
                forceFormData: true,
                preserveScroll: true,
                onFinish: () => setSaving(false),
                onSuccess: () => {
                    setShowImport(false);
                    setImportFile(null);
                },
            },
        );
    };

    const [examForm, setExamForm] = useState({
        exam_name: "",
        exam_date: new Date().toISOString().slice(0, 10),
        session: "FN",
        start_time: "09:30",
        end_time: "12:30",
        semester: defaultSemester,
        class_id: "",
        subject_id: "",
        room_no: "",
        notes: "",
    });
    const [assignForm, setAssignForm] = useState({
        employee_id: "",
        room_no: "",
        duty_role: "invigilator",
    });
    const [autoForm, setAutoForm] = useState({
        count: 1,
        duty_role: "invigilator",
    });

    const openAddExam = () => {
        setEditingExam(null);
        setExamForm({
            exam_name: "",
            exam_date: new Date().toISOString().slice(0, 10),
            session: "FN",
            start_time: "09:30",
            end_time: "12:30",
            semester: defaultSemester,
            class_id: "",
            subject_id: "",
            room_no: "",
            notes: "",
        });
        setShowAdd(true);
    };

    const openEditExam = (s) => {
        setEditingExam(s);
        setExamForm({
            exam_name: s.exam_name || "",
            exam_date: s.exam_date || new Date().toISOString().slice(0, 10),
            session: s.session || "FN",
            start_time: s.start_time || "",
            end_time: s.end_time || "",
            semester: s.semester || defaultSemester,
            class_id: s.class_id ? String(s.class_id) : "",
            subject_id: s.subject_id ? String(s.subject_id) : "",
            room_no: s.room_no || "",
            notes: s.notes || "",
        });
        setShowAdd(true);
    };

    const submitExam = (e) => {
        e.preventDefault();
        setSaving(true);
        const payload = {
            ...examForm,
            class_id: examForm.class_id || null,
            subject_id: examForm.subject_id || null,
        };
        const opts = {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => {
                setShowAdd(false);
                setEditingExam(null);
                setExamForm((f) => ({
                    ...f,
                    subject_id: "",
                    class_id: "",
                    room_no: "",
                    notes: "",
                }));
            },
        };
        if (editingExam) {
            router.put(`/exams/${editingExam.id}`, payload, opts);
        } else {
            router.post("/exams", payload, opts);
        }
    };

    const submitAssign = (e) => {
        e.preventDefault();
        if (!showAssign) return;
        setSaving(true);
        router.post(`/exams/${showAssign.id}/assign`, assignForm, {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => setShowAssign(null),
        });
    };

    const submitAuto = (e) => {
        e.preventDefault();
        if (!showAuto) return;
        setSaving(true);
        router.post(`/exams/${showAuto.id}/auto-assign`, autoForm, {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => setShowAuto(null),
        });
    };

    const removeExam = async (s) => {
        const res = await showConfirmCustom({
            title: "Delete Exam Schedule?",
            text: `${s.exam_name} on ${s.exam_date} will be deleted.`,
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (!res.isConfirmed) return;
        router.delete(`/exams/${s.id}`, { preserveScroll: true });
    };

    return (
        <AuthenticatedLayout>
            <Head title="Exam Timetable & Invigilation" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3 no-print">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-file-earmark-check text-primary me-2"></i>
                        Exam Timetable &amp; Invigilation Duties
                    </h4>
                    <div className="text-muted small">
                        Schedule exams, auto-assign balanced free invigilators,
                        and print duty slips.
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        variant="outline-secondary"
                        onClick={() => window.print()}
                    >
                        <i className="bi bi-printer me-1"></i>Print Duty Sheet
                    </Button>
                    {canManage && (
                        <>
                            <Button
                                size="sm"
                                variant="outline-success"
                                onClick={() => setShowImport(true)}
                            >
                                <i className="bi bi-upload me-1"></i>Import CSV
                            </Button>
                            <Button
                                size="sm"
                                variant="primary"
                                onClick={openAddExam}
                            >
                                <i className="bi bi-plus-lg me-1"></i>Add Exam
                                Slot
                            </Button>
                        </>
                    )}
                </div>
            </div>

            <Nav variant="tabs" className="mb-3 no-print">
                <Nav.Item>
                    <Nav.Link
                        active={tab === "schedules"}
                        onClick={() => setTab("schedules")}
                    >
                        All Exam Schedules{" "}
                        <Badge bg="secondary" pill className="ms-1">
                            {schedules.length}
                        </Badge>
                    </Nav.Link>
                </Nav.Item>
                <Nav.Item>
                    <Nav.Link
                        active={tab === "my_duties"}
                        onClick={() => setTab("my_duties")}
                    >
                        My Duties{" "}
                        <Badge bg="primary" pill className="ms-1">
                            {myDuties.length}
                        </Badge>
                    </Nav.Link>
                </Nav.Item>
                {canManage && (
                    <Nav.Item>
                        <Nav.Link
                            active={tab === "balance"}
                            onClick={() => setTab("balance")}
                        >
                            Duty Balance
                        </Nav.Link>
                    </Nav.Item>
                )}
            </Nav>

            <div id="print-area">
                {tab === "schedules" && (
                    <Card>
                        <Card.Body className="p-0">
                            {schedules.length === 0 ? (
                                <div className="text-center text-muted py-5">
                                    No exam schedules added yet.
                                </div>
                            ) : (
                                <Table
                                    responsive
                                    hover
                                    className="mb-0 align-middle"
                                >
                                    <thead className="table-light">
                                        <tr>
                                            <th className="ps-3">
                                                Exam &amp; Date
                                            </th>
                                            <th>Class / Subject</th>
                                            <th>Room</th>
                                            <th>Invigilators</th>
                                            {canManage && (
                                                <th className="text-end pe-3 no-print">
                                                    Actions
                                                </th>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {schedules.map((s) => (
                                            <tr key={s.id}>
                                                <td className="ps-3">
                                                    <div className="fw-semibold">
                                                        {s.exam_name}
                                                    </div>
                                                    <div className="text-muted small">
                                                        {s.exam_date} •{" "}
                                                        <Badge
                                                            bg={
                                                                s.session ===
                                                                "FN"
                                                                    ? "info"
                                                                    : "warning"
                                                            }
                                                            text={
                                                                s.session ===
                                                                "AN"
                                                                    ? "dark"
                                                                    : "white"
                                                            }
                                                        >
                                                            {s.session}
                                                        </Badge>
                                                        {s.start_time &&
                                                        s.end_time
                                                            ? ` (${s.start_time}–${s.end_time})`
                                                            : ""}
                                                    </div>
                                                </td>
                                                <td>
                                                    <div className="fw-medium small">
                                                        {s.subject_label}
                                                    </div>
                                                    <div
                                                        className="text-muted"
                                                        style={{
                                                            fontSize: "0.78rem",
                                                        }}
                                                    >
                                                        {s.class_label}
                                                    </div>
                                                </td>
                                                <td>{s.room_no || "—"}</td>
                                                <td>
                                                    {s.invigilations.length ===
                                                    0 ? (
                                                        <span className="text-muted small">
                                                            Unassigned
                                                        </span>
                                                    ) : (
                                                        <div className="d-flex flex-column gap-1">
                                                            {s.invigilations.map(
                                                                (inv) => (
                                                                    <div
                                                                        key={
                                                                            inv.id
                                                                        }
                                                                        className="d-flex align-items-center gap-1 small"
                                                                    >
                                                                        <Badge
                                                                            bg={
                                                                                inv.duty_role ===
                                                                                "chief"
                                                                                    ? "primary"
                                                                                    : "secondary"
                                                                            }
                                                                        >
                                                                            {
                                                                                inv.duty_role
                                                                            }
                                                                        </Badge>
                                                                        <span>
                                                                            {
                                                                                inv.name
                                                                            }
                                                                        </span>
                                                                        {canManage && (
                                                                            <button
                                                                                type="button"
                                                                                className="btn btn-link btn-sm text-danger p-0 ms-1 no-print"
                                                                                title="Remove"
                                                                                onClick={() =>
                                                                                    router.delete(
                                                                                        `/exams/invigilations/${inv.id}`,
                                                                                        {
                                                                                            preserveScroll: true,
                                                                                        },
                                                                                    )
                                                                                }
                                                                            >
                                                                                <i className="bi bi-x-circle"></i>
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                ),
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                {canManage && (
                                                    <td className="text-end pe-3 no-print">
                                                        <div className="d-inline-flex gap-1">
                                                            <Button
                                                                size="sm"
                                                                variant="outline-success"
                                                                title="Auto-Assign Free Staff"
                                                                onClick={() => {
                                                                    setAutoForm(
                                                                        {
                                                                            count: 1,
                                                                            duty_role:
                                                                                "invigilator",
                                                                        },
                                                                    );
                                                                    setShowAuto(
                                                                        s,
                                                                    );
                                                                }}
                                                            >
                                                                <i className="bi bi-magic"></i>
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="outline-primary"
                                                                title="Manual Assign"
                                                                onClick={() => {
                                                                    setAssignForm(
                                                                        {
                                                                            employee_id:
                                                                                "",
                                                                            room_no:
                                                                                s.room_no ||
                                                                                "",
                                                                            duty_role:
                                                                                "invigilator",
                                                                        },
                                                                    );
                                                                    setShowAssign(
                                                                        s,
                                                                    );
                                                                }}
                                                            >
                                                                <i className="bi bi-person-plus"></i>
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="outline-secondary"
                                                                title="Edit Exam"
                                                                onClick={() =>
                                                                    openEditExam(
                                                                        s,
                                                                    )
                                                                }
                                                            >
                                                                <i className="bi bi-pencil"></i>
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="outline-danger"
                                                                title="Delete Exam"
                                                                onClick={() =>
                                                                    removeExam(
                                                                        s,
                                                                    )
                                                                }
                                                            >
                                                                <i className="bi bi-trash"></i>
                                                            </Button>
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            )}
                        </Card.Body>
                    </Card>
                )}

                {tab === "my_duties" && (
                    <Card>
                        <Card.Body className="p-0">
                            {myDuties.length === 0 ? (
                                <div className="text-center text-muted py-5">
                                    No invigilation duties assigned to you yet.
                                </div>
                            ) : (
                                <Table responsive className="mb-0 align-middle">
                                    <thead className="table-light">
                                        <tr>
                                            <th className="ps-3">Exam</th>
                                            <th>Date &amp; Session</th>
                                            <th>Subject / Class</th>
                                            <th>Room</th>
                                            <th>Role</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {myDuties.map((d) => (
                                            <tr key={d.id}>
                                                <td className="ps-3 fw-semibold">
                                                    {d.exam_name}
                                                </td>
                                                <td>
                                                    {d.exam_date} ({d.session})
                                                </td>
                                                <td>
                                                    <div>{d.subject_label}</div>
                                                    <div className="text-muted small">
                                                        {d.class_label}
                                                    </div>
                                                </td>
                                                <td>{d.room_no || "—"}</td>
                                                <td>
                                                    <Badge bg="primary">
                                                        {d.duty_role}
                                                    </Badge>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            )}
                        </Card.Body>
                    </Card>
                )}

                {tab === "balance" && canManage && (
                    <Card>
                        <Card.Body className="p-0">
                            <Table
                                responsive
                                hover
                                className="mb-0 align-middle"
                            >
                                <thead className="table-light">
                                    <tr>
                                        <th className="ps-3">Staff</th>
                                        <th>Department</th>
                                        <th className="text-end pe-3">
                                            Duties Assigned
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {[...staff]
                                        .sort(
                                            (a, b) =>
                                                b.duty_count - a.duty_count,
                                        )
                                        .map((st) => (
                                            <tr key={st.id}>
                                                <td className="ps-3">
                                                    <div className="fw-semibold">
                                                        {st.name}
                                                    </div>
                                                    <div className="text-muted small">
                                                        {st.emp_id}
                                                    </div>
                                                </td>
                                                <td>{st.department}</td>
                                                <td className="text-end pe-3">
                                                    <Badge
                                                        bg={
                                                            st.duty_count === 0
                                                                ? "secondary"
                                                                : "primary"
                                                        }
                                                        pill
                                                    >
                                                        {st.duty_count}
                                                    </Badge>
                                                </td>
                                            </tr>
                                        ))}
                                </tbody>
                            </Table>
                        </Card.Body>
                    </Card>
                )}
            </div>

            <Modal show={showAdd} onHide={() => { setShowAdd(false); setEditingExam(null); }} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        {editingExam ? "Edit Exam Schedule" : "Add Exam Schedule"}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitExam}>
                    <Modal.Body>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">
                                Exam Name *
                            </Form.Label>
                            <Form.Control
                                required
                                placeholder="e.g. Internal Test I"
                                value={examForm.exam_name}
                                onChange={(e) =>
                                    setExamForm((f) => ({
                                        ...f,
                                        exam_name: e.target.value,
                                    }))
                                }
                            />
                        </Form.Group>
                        <Row className="g-2 mb-2">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">
                                    Date *
                                </Form.Label>
                                <Form.Control
                                    type="date"
                                    required
                                    value={examForm.exam_date}
                                    onChange={(e) =>
                                        setExamForm((f) => ({
                                            ...f,
                                            exam_date: e.target.value,
                                        }))
                                    }
                                />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">
                                    Session *
                                </Form.Label>
                                <Form.Select
                                    value={examForm.session}
                                    onChange={(e) =>
                                        setExamForm((f) => ({
                                            ...f,
                                            session: e.target.value,
                                        }))
                                    }
                                >
                                    <option value="FN">Forenoon (FN)</option>
                                    <option value="AN">Afternoon (AN)</option>
                                </Form.Select>
                            </Col>
                        </Row>
                        <Row className="g-2 mb-2">
                            <Col sm={4}>
                                <Form.Label className="small fw-semibold">
                                    Start
                                </Form.Label>
                                <Form.Control
                                    type="time"
                                    value={examForm.start_time}
                                    onChange={(e) =>
                                        setExamForm((f) => ({
                                            ...f,
                                            start_time: e.target.value,
                                        }))
                                    }
                                />
                            </Col>
                            <Col sm={4}>
                                <Form.Label className="small fw-semibold">
                                    End
                                </Form.Label>
                                <Form.Control
                                    type="time"
                                    value={examForm.end_time}
                                    onChange={(e) =>
                                        setExamForm((f) => ({
                                            ...f,
                                            end_time: e.target.value,
                                        }))
                                    }
                                />
                            </Col>
                            <Col sm={4}>
                                <Form.Label className="small fw-semibold">
                                    Room / Hall
                                </Form.Label>
                                <Form.Control
                                    placeholder="e.g. Hall A"
                                    value={examForm.room_no}
                                    onChange={(e) =>
                                        setExamForm((f) => ({
                                            ...f,
                                            room_no: e.target.value,
                                        }))
                                    }
                                />
                            </Col>
                        </Row>
                        <Row className="g-2 mb-2">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">
                                    Class
                                </Form.Label>
                                <Select2
                                    value={examForm.class_id}
                                    onChange={(v) =>
                                        setExamForm((f) => ({
                                            ...f,
                                            class_id: String(v ?? ""),
                                        }))
                                    }
                                    options={classes.map((c) => ({
                                        value: String(c.id),
                                        label: c.label,
                                    }))}
                                    isClearable
                                    placeholder="Select class..."
                                />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">
                                    Subject
                                </Form.Label>
                                <Select2
                                    value={examForm.subject_id}
                                    onChange={(v) =>
                                        setExamForm((f) => ({
                                            ...f,
                                            subject_id: String(v ?? ""),
                                        }))
                                    }
                                    options={subjects.map((s) => ({
                                        value: String(s.id),
                                        label: s.label,
                                    }))}
                                    isClearable
                                    placeholder="Select subject..."
                                />
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => { setShowAdd(false); setEditingExam(null); }}
                        >
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            type="submit"
                            variant="primary"
                            disabled={saving}
                        >
                            {saving && <Spinner size="sm" className="me-1" />}
                            {editingExam ? "Update" : "Save"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal
                show={Boolean(showAssign)}
                onHide={() => setShowAssign(null)}
                centered
            >
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        Assign Invigilator
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitAssign}>
                    <Modal.Body>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">
                                Staff Member *
                            </Form.Label>
                            <Select2
                                value={assignForm.employee_id}
                                onChange={(v) =>
                                    setAssignForm((f) => ({
                                        ...f,
                                        employee_id: String(v ?? ""),
                                    }))
                                }
                                options={staff.map((st) => ({
                                    value: String(st.id),
                                    label: `${st.name} (${st.department} • ${st.duty_count} duties)`,
                                }))}
                                placeholder="Select staff..."
                            />
                        </Form.Group>
                        <Row className="g-2">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">
                                    Role
                                </Form.Label>
                                <Form.Select
                                    value={assignForm.duty_role}
                                    onChange={(e) =>
                                        setAssignForm((f) => ({
                                            ...f,
                                            duty_role: e.target.value,
                                        }))
                                    }
                                >
                                    <option value="invigilator">
                                        Invigilator
                                    </option>
                                    <option value="chief">
                                        Chief Superintendent
                                    </option>
                                    <option value="reliever">Reliever</option>
                                </Form.Select>
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">
                                    Room
                                </Form.Label>
                                <Form.Control
                                    value={assignForm.room_no}
                                    onChange={(e) =>
                                        setAssignForm((f) => ({
                                            ...f,
                                            room_no: e.target.value,
                                        }))
                                    }
                                />
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setShowAssign(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            type="submit"
                            variant="primary"
                            disabled={saving || !assignForm.employee_id}
                        >
                            Assign
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal
                show={Boolean(showAuto)}
                onHide={() => setShowAuto(null)}
                centered
            >
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-magic text-success me-2"></i>
                        Auto-Assign Free Invigilators
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitAuto}>
                    <Modal.Body>
                        <div className="small text-muted mb-3">
                            Automatically selects free staff (not on leave, not
                            already booked in {showAuto?.exam_date}{" "}
                            {showAuto?.session}) with the fewest duties
                            assigned.
                        </div>
                        <Row className="g-2">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">
                                    How many?
                                </Form.Label>
                                <Form.Control
                                    type="number"
                                    min={1}
                                    max={20}
                                    required
                                    value={autoForm.count}
                                    onChange={(e) =>
                                        setAutoForm((f) => ({
                                            ...f,
                                            count: Number(e.target.value),
                                        }))
                                    }
                                />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">
                                    Duty Role
                                </Form.Label>
                                <Form.Select
                                    value={autoForm.duty_role}
                                    onChange={(e) =>
                                        setAutoForm((f) => ({
                                            ...f,
                                            duty_role: e.target.value,
                                        }))
                                    }
                                >
                                    <option value="invigilator">
                                        Invigilator
                                    </option>
                                    <option value="chief">
                                        Chief Superintendent
                                    </option>
                                    <option value="reliever">Reliever</option>
                                </Form.Select>
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setShowAuto(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            type="submit"
                            variant="success"
                            disabled={saving}
                        >
                            Auto-Assign
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal
                show={showImport}
                onHide={() => setShowImport(false)}
                centered
            >
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-upload text-success me-2"></i>Bulk
                        Import Exam Schedules (CSV)
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitImport}>
                    <Modal.Body>
                        <div className="small text-muted mb-2">
                            Required columns: <code>exam_name</code>,{" "}
                            <code>exam_date</code>. Optional:{" "}
                            <code>session</code>, <code>start_time</code>,{" "}
                            <code>end_time</code>, <code>semester</code>,{" "}
                            <code>class_name</code>, <code>subject_code</code>,{" "}
                            <code>room_no</code>, <code>notes</code>.
                        </div>
                        <div className="mb-3">
                            <a
                                href="/exams/sample-csv"
                                className="btn btn-sm btn-outline-secondary"
                            >
                                <i className="bi bi-download me-1"></i>Download
                                Sample CSV
                            </a>
                        </div>
                        <Form.Control
                            type="file"
                            required
                            accept=".csv,text/csv"
                            onChange={(e) =>
                                setImportFile(e.target.files?.[0] || null)
                            }
                        />
                    </Modal.Body>
                    <Modal.Footer>
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setShowImport(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            type="submit"
                            variant="success"
                            disabled={saving || !importFile}
                        >
                            {saving && <Spinner size="sm" className="me-1" />}
                            Import
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
