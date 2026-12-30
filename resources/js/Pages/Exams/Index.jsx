import { Head, router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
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
    departments = [],
    classes = [],
    subjects = [],
    defaultSemester = "Odd",
    canManage = false,
    canSchedule = false,
}) {
    const canEditExams = canManage || canSchedule;
    const { flash } = usePage().props;
    const [tab, setTab] = useState(canEditExams ? "schedules" : "my_duties");
    const [searchQuery, setSearchQuery] = useState("");
    const [sessionFilter, setSessionFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [yearFilter, setYearFilter] = useState("");

    const yearOptions = useMemo(
        () => [...new Set(classes.map((c) => c.year).filter(Boolean))].sort(),
        [classes],
    );

    const kpis = useMemo(() => {
        const total = schedules.length;
        const assigned = schedules.filter((s) => (s.invigilations?.length || 0) > 0).length;
        const unassigned = total - assigned;
        const totalDuties = schedules.reduce((sum, s) => sum + (s.invigilations?.length || 0), 0);
        return { total, assigned, unassigned, totalDuties };
    }, [schedules]);

    const filteredSchedules = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return schedules.filter((s) => {
            if (sessionFilter && s.session !== sessionFilter) return false;
            const hasInv = (s.invigilations?.length || 0) > 0;
            if (statusFilter === "assigned" && !hasInv) return false;
            if (statusFilter === "unassigned" && hasInv) return false;
            if (yearFilter) {
                const cls = classes.find((c) => String(c.id) === String(s.class_id));
                if (!cls || String(cls.year) !== String(yearFilter)) return false;
            }
            if (q) {
                const invNames = (s.invigilations || []).map((i) => i.name || "").join(" ");
                const haystack = `${s.exam_name || ""} ${s.exam_date || ""} ${s.subject_label || ""} ${s.class_label || ""} ${s.room_no || ""} ${invNames}`.toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
    }, [schedules, searchQuery, sessionFilter, statusFilter, yearFilter, classes]);
    const [showAdd, setShowAdd] = useState(false);
    const [editingExam, setEditingExam] = useState(null);
    const [showAssign, setShowAssign] = useState(null);
    const [showAuto, setShowAuto] = useState(null);
    const [showAutoAll, setShowAutoAll] = useState(false);
    const [autoAllForm, setAutoAllForm] = useState({
        count: 1,
        duty_role: "invigilator",
        scope: "all",
        replace: false,
    });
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

    const buildExamDays = (startDateStr, count = 5, defaultSession = "FN", defaultRoom = "") => {
        const total = Math.max(1, Math.min(30, Number(count) || 5));
        const fmtLocal = (d) =>
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const result = [];
        const base = startDateStr ? `${startDateStr}T00:00:00` : null;
        const cursor = base ? new Date(base) : new Date();
        if (Number.isNaN(cursor.getTime())) cursor.setTime(Date.now());
        while (result.length < total) {
            if (cursor.getDay() !== 0) {
                result.push({
                    exam_date: fmtLocal(cursor),
                    session: defaultSession,
                    subject_id: "",
                    room_no: defaultRoom,
                });
            }
            cursor.setDate(cursor.getDate() + 1);
        }
        return result;
    };

    const [examDept, setExamDept] = useState("");
    const [examYear, setExamYear] = useState("");
    const [fiveDayMode, setFiveDayMode] = useState(false);
    const [examDayCount, setExamDayCount] = useState(5);
    const [fiveDays, setFiveDays] = useState(() => buildExamDays(new Date().toISOString().slice(0, 10), 5));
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
        const today = new Date().toISOString().slice(0, 10);
        setEditingExam(null);
        setExamDept("");
        setExamYear("");
        setFiveDayMode(false);
        setExamDayCount(5);
        setFiveDays(buildExamDays(today, 5, "FN", ""));
        setExamForm({
            exam_name: "",
            exam_date: today,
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
        const matchedClass = classes.find(
            (c) => String(c.id) === String(s.class_id || ""),
        );
        setExamDept(matchedClass?.department_id ? String(matchedClass.department_id) : "");
        setExamYear(matchedClass?.year ? String(matchedClass.year) : "");
        setFiveDayMode(false);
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

    const filteredModalClasses = useMemo(
        () =>
            classes.filter(
                (c) =>
                    (!examDept || String(c.department_id) === String(examDept)) &&
                    (!examYear || String(c.year) === String(examYear)),
            ),
        [classes, examDept, examYear],
    );

    const isFirstOrSecondYear = (yr) => {
        const y = String(yr || "").trim().toUpperCase();
        return ["I", "II", "1", "2", "I YEAR", "II YEAR", "1ST YEAR", "2ND YEAR"].includes(y);
    };

    const filteredModalSubjects = useMemo(() => {
        const selClass = classes.find((c) => String(c.id) === String(examForm.class_id));
        const activeDept = examDept || (selClass?.department_id ? String(selClass.department_id) : "");
        const activeYear = examYear || (selClass?.year ? String(selClass.year) : "");
        const activeSem = String(examForm.semester || "").trim().toLowerCase();
        const yearIs1or2 = !activeYear || isFirstOrSecondYear(activeYear);

        return subjects
            .filter((s) => {
                // Language common papers (Tamil / English) apply automatically to I & II Year only
                if (s.is_lang_common && activeYear && !yearIs1or2) return false;
                const deptOk =
                    !activeDept ||
                    (s.is_common && yearIs1or2) ||
                    !s.department_id ||
                    String(s.department_id) === String(activeDept);
                const yearOk = !activeYear || !s.year || String(s.year) === String(activeYear);
                const semMode = String(s.sem_mode || "").trim().toLowerCase();
                const semOk = !activeSem || !semMode || semMode === activeSem;
                return deptOk && yearOk && semOk;
            })
            .sort((a, b) => {
                if (a.is_common !== b.is_common) return a.is_common ? -1 : 1;
                return String(a.label || "").localeCompare(String(b.label || ""));
            });
    }, [subjects, classes, examDept, examYear, examForm.class_id, examForm.semester]);

    const subjectSelectOptions = useMemo(
        () => filteredModalSubjects.map((s) => ({ value: String(s.id), label: s.label })),
        [filteredModalSubjects],
    );

    const submitExam = (e) => {
        e.preventDefault();
        setSaving(true);
        const opts = {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => {
                setShowAdd(false);
                setEditingExam(null);
                setFiveDayMode(false);
                setExamForm((f) => ({
                    ...f,
                    subject_id: "",
                    class_id: "",
                    room_no: "",
                    notes: "",
                }));
            },
        };
        if (!editingExam && fiveDayMode) {
            router.post(
                "/exams/bulk",
                {
                    exam_name: examForm.exam_name,
                    session: examForm.session,
                    start_time: examForm.start_time,
                    end_time: examForm.end_time,
                    semester: examForm.semester,
                    class_id: examForm.class_id || null,
                    room_no: examForm.room_no || null,
                    notes: examForm.notes || null,
                    days: fiveDays.map((d) => ({
                        exam_date: d.exam_date,
                        session: d.session || examForm.session,
                        subject_id: d.subject_id || null,
                        room_no: d.room_no || examForm.room_no || null,
                    })),
                },
                opts,
            );
            return;
        }
        const payload = {
            ...examForm,
            class_id: examForm.class_id || null,
            subject_id: examForm.subject_id || null,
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
                                variant="outline-primary"
                                onClick={() => setShowAutoAll(true)}
                            >
                                <i className="bi bi-magic me-1"></i>Auto-Assign
                                All
                            </Button>
                            <Button
                                size="sm"
                                variant="outline-success"
                                onClick={() => setShowImport(true)}
                            >
                                <i className="bi bi-upload me-1"></i>Import CSV
                            </Button>
                        </>
                    )}
                    {canEditExams && (
                        <Button
                            size="sm"
                            variant="primary"
                            onClick={openAddExam}
                        >
                            <i className="bi bi-plus-lg me-1"></i>Add Exam
                            Slot
                        </Button>
                    )}
                </div>
            </div>

            <Row className="g-2 mb-3 no-print">
                {[
                    { key: "", label: "Total Exams", value: kpis.total, color: "primary", icon: "bi-calendar3" },
                    { key: "assigned", label: "Assigned", value: kpis.assigned, color: "success", icon: "bi-person-check" },
                    { key: "unassigned", label: "Unassigned", value: kpis.unassigned, color: kpis.unassigned > 0 ? "warning" : "secondary", icon: "bi-exclamation-circle" },
                    { key: "duties", label: "Total Duties", value: kpis.totalDuties, color: "info", icon: "bi-people" },
                ].map((card) => {
                    const active = card.key !== "duties" && statusFilter === card.key && tab === "schedules";
                    return (
                        <Col xs={6} md={3} key={card.key}>
                            <div
                                role={card.key === "duties" ? undefined : "button"}
                                onClick={() => {
                                    if (card.key === "duties") return;
                                    setTab("schedules");
                                    setStatusFilter((prev) => (prev === card.key ? "" : card.key));
                                }}
                                className={`p-3 rounded border bg-white h-100 d-flex align-items-center justify-content-between ${active ? `border-${card.color} bg-${card.color} bg-opacity-10` : ""}`}
                            >
                                <div>
                                    <div className="text-muted small">{card.label}</div>
                                    <div className={`fs-4 fw-bold text-${card.color}`}>{card.value}</div>
                                </div>
                                <i className={`bi ${card.icon} fs-4 text-${card.color} opacity-50`}></i>
                            </div>
                        </Col>
                    );
                })}
            </Row>

            <Nav variant="tabs" className="mb-3 no-print">
                <Nav.Item>
                    <Nav.Link
                        active={tab === "schedules"}
                        onClick={() => setTab("schedules")}
                    >
                        All Exam Schedules{" "}
                        <Badge bg="secondary" pill className="ms-1">
                            {filteredSchedules.length}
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
                        {schedules.length > 0 && (
                            <Card.Header className="bg-white py-2.5 no-print">
                                <Row className="g-2 align-items-center">
                                    <Col md={4}>
                                        <Form.Control
                                            size="sm"
                                            placeholder="Search exam, subject, hall, or staff..."
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                    </Col>
                                    <Col xs={6} md={2}>
                                        <Form.Select
                                            size="sm"
                                            value={yearFilter}
                                            onChange={(e) => setYearFilter(e.target.value)}
                                        >
                                            <option value="">All Years</option>
                                            {yearOptions.map((yr) => (
                                                <option key={yr} value={String(yr)}>{yr}</option>
                                            ))}
                                        </Form.Select>
                                    </Col>
                                    <Col xs={6} md={2}>
                                        <Form.Select
                                            size="sm"
                                            value={sessionFilter}
                                            onChange={(e) => setSessionFilter(e.target.value)}
                                        >
                                            <option value="">All Sessions</option>
                                            <option value="FN">Forenoon (FN)</option>
                                            <option value="AN">Afternoon (AN)</option>
                                        </Form.Select>
                                    </Col>
                                    <Col xs={6} md={2}>
                                        <Form.Select
                                            size="sm"
                                            value={statusFilter}
                                            onChange={(e) => setStatusFilter(e.target.value)}
                                        >
                                            <option value="">All Status</option>
                                            <option value="unassigned">Unassigned</option>
                                            <option value="assigned">Assigned</option>
                                        </Form.Select>
                                    </Col>
                                    <Col xs={6} md={2} className="text-md-end">
                                        {(searchQuery || sessionFilter || statusFilter || yearFilter) && (
                                            <Button
                                                size="sm"
                                                variant="link"
                                                className="text-decoration-none p-0"
                                                onClick={() => {
                                                    setSearchQuery("");
                                                    setSessionFilter("");
                                                    setStatusFilter("");
                                                    setYearFilter("");
                                                }}
                                            >
                                                Clear filters
                                            </Button>
                                        )}
                                    </Col>
                                </Row>
                            </Card.Header>
                        )}
                        <Card.Body className="p-0">
                            {schedules.length === 0 ? (
                                <div className="text-center text-muted py-5 px-3">
                                    <i className="bi bi-calendar-x fs-1 d-block mb-2 opacity-50"></i>
                                    <div className="fw-semibold text-dark mb-1">No exam schedules yet</div>
                                    <div className="small mb-3">
                                        Add your first exam slot manually or import multiple schedules from CSV, then run Auto-Assign.
                                    </div>
                                    {canEditExams && (
                                        <div className="d-inline-flex gap-2">
                                            <Button size="sm" variant="primary" onClick={openAddExam}>
                                                <i className="bi bi-plus-lg me-1"></i>Add Exam Slot
                                            </Button>
                                            {canManage && (
                                                <Button size="sm" variant="outline-success" onClick={() => setShowImport(true)}>
                                                    <i className="bi bi-upload me-1"></i>Import CSV
                                                </Button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ) : filteredSchedules.length === 0 ? (
                                <div className="text-center text-muted py-5">
                                    No exam schedules match the active filters.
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
                                            <th>Subject &amp; Class</th>
                                            <th>Hall</th>
                                            <th>Status</th>
                                            <th>Invigilators</th>
                                            {canEditExams && (
                                                <th className="text-end pe-3 no-print">
                                                    Actions
                                                </th>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredSchedules.map((s) => (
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
                                                    {s.invigilations.length > 0 ? (
                                                        <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle">
                                                            Assigned ({s.invigilations.length})
                                                        </Badge>
                                                    ) : (
                                                        <Badge bg="warning-subtle" text="warning-emphasis" className="border border-warning-subtle">
                                                            Unassigned
                                                        </Badge>
                                                    )}
                                                </td>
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
                                                {canEditExams && (
                                                    <td className="text-end pe-3 no-print">
                                                        <div className="d-inline-flex gap-1">
                                                            {canManage && (
                                                                <>
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline-success"
                                                                        title="Auto-Assign Free Staff"
                                                                        onClick={() => {
                                                                            setAutoForm({
                                                                                count: 1,
                                                                                duty_role: "invigilator",
                                                                            });
                                                                            setShowAuto(s);
                                                                        }}
                                                                    >
                                                                        <i className="bi bi-magic"></i>
                                                                    </Button>
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline-primary"
                                                                        title="Manual Assign"
                                                                        onClick={() => {
                                                                            setAssignForm({
                                                                                employee_id: "",
                                                                                room_no: s.room_no || "",
                                                                                duty_role: "invigilator",
                                                                            });
                                                                            setShowAssign(s);
                                                                        }}
                                                                    >
                                                                        <i className="bi bi-person-plus"></i>
                                                                    </Button>
                                                                </>
                                                            )}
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

            <Modal
                show={showAdd}
                onHide={() => {
                    setShowAdd(false);
                    setEditingExam(null);
                }}
                size={fiveDayMode && !editingExam ? "xl" : "lg"}
                centered
            >
                <Modal.Header closeButton className="px-4 py-3 bg-light border-bottom">
                    <Modal.Title className="fs-5 fw-bold mb-0">
                        <i className={`bi ${editingExam ? "bi-pencil-square" : "bi-calendar-plus"} text-primary me-2`}></i>
                        {editingExam
                            ? "Edit Exam Schedule"
                            : "Add Exam Schedule"}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitExam}>
                    <Modal.Body className="p-4">
                        <div className="small text-uppercase fw-semibold text-muted mb-2">
                            <i className="bi bi-journal-text me-1"></i>Exam Details
                        </div>
                        <Row className="g-3 mb-4">
                            <Col md={8}>
                                <Form.Label className="small fw-semibold">
                                    Exam Name <span className="text-danger">*</span>
                                </Form.Label>
                                <Form.Control
                                    required
                                    placeholder="e.g. Internal Test I, Model Exam, Semester Exam"
                                    value={examForm.exam_name}
                                    onChange={(e) =>
                                        setExamForm((f) => ({
                                            ...f,
                                            exam_name: e.target.value,
                                        }))
                                    }
                                />
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">
                                    Semester
                                </Form.Label>
                                <Form.Select
                                    value={examForm.semester}
                                    onChange={(e) =>
                                        setExamForm((f) => ({
                                            ...f,
                                            semester: e.target.value,
                                        }))
                                    }
                                >
                                    <option value="Odd">Odd Semester</option>
                                    <option value="Even">Even Semester</option>
                                </Form.Select>
                            </Col>
                        </Row>

                        <div className="small text-uppercase fw-semibold text-muted mb-2">
                            <i className="bi bi-clock me-1"></i>Schedule &amp; Venue
                        </div>
                        <Row className="g-3 mb-4">
                            <Col md={3} sm={6}>
                                <Form.Label className="small fw-semibold">
                                    Date <span className="text-danger">*</span>
                                </Form.Label>
                                <Form.Control
                                    type="date"
                                    required
                                    value={examForm.exam_date}
                                    onChange={(e) => {
                                        const nextDate = e.target.value;
                                        setExamForm((f) => ({
                                            ...f,
                                            exam_date: nextDate,
                                        }));
                                        if (fiveDayMode && nextDate) {
                                            setFiveDays((prev) => {
                                                const series = buildExamDays(nextDate, prev.length || examDayCount, examForm.session, examForm.room_no);
                                                return series.map((g, i) => ({
                                                    ...g,
                                                    subject_id: prev[i]?.subject_id || "",
                                                    session: prev[i]?.session || examForm.session,
                                                    room_no: prev[i]?.room_no || examForm.room_no,
                                                }));
                                            });
                                        }
                                    }}
                                />
                            </Col>
                            <Col md={3} sm={6}>
                                <Form.Label className="small fw-semibold">
                                    Session <span className="text-danger">*</span>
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
                            <Col md={3} sm={6}>
                                <Form.Label className="small fw-semibold">
                                    Start Time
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
                            <Col md={3} sm={6}>
                                <Form.Label className="small fw-semibold">
                                    End Time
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
                        </Row>

                        <div className="d-flex flex-wrap justify-content-between align-items-center mb-2 gap-2">
                            <div className="small text-uppercase fw-semibold text-muted">
                                <i className="bi bi-mortarboard me-1"></i>Subject &amp; Year Based Examination
                            </div>
                            {!editingExam && (
                                <div className="d-flex align-items-center gap-2">
                                    <Form.Check
                                        type="switch"
                                        id="exam-five-day-mode"
                                        className="small fw-semibold text-primary mb-0"
                                        label="Multi-Day Schedule"
                                        checked={fiveDayMode}
                                        onChange={(e) => {
                                            const on = e.target.checked;
                                            setFiveDayMode(on);
                                            if (on) {
                                                setFiveDays(buildExamDays(examForm.exam_date, examDayCount, examForm.session, examForm.room_no));
                                            }
                                        }}
                                    />
                                    {fiveDayMode && (
                                        <div className="d-flex align-items-center gap-1">
                                            <Form.Control
                                                size="sm"
                                                type="number"
                                                min={1}
                                                max={30}
                                                style={{ width: 68 }}
                                                value={examDayCount}
                                                onChange={(e) => {
                                                    const n = Math.max(1, Math.min(30, Number(e.target.value) || 1));
                                                    setExamDayCount(n);
                                                    setFiveDays((prev) => {
                                                        const generated = buildExamDays(examForm.exam_date, n, examForm.session, examForm.room_no);
                                                        return generated.map((g, i) => prev[i] ? { ...prev[i] } : g);
                                                    });
                                                }}
                                            />
                                            <span className="small text-muted">days</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        <Row className="g-3">
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">
                                    Department
                                </Form.Label>
                                <Select2
                                    value={examDept}
                                    onChange={(v) => {
                                        const nextDept = String(v ?? "");
                                        setExamDept(nextDept);
                                        setExamForm((f) => {
                                            const stillValid = classes.some(
                                                (c) =>
                                                    String(c.id) === String(f.class_id) &&
                                                    (!nextDept || String(c.department_id) === nextDept) &&
                                                    (!examYear || String(c.year) === String(examYear)),
                                            );
                                            return { ...f, class_id: stillValid ? f.class_id : "" };
                                        });
                                    }}
                                    options={departments.map((d) => ({
                                        value: String(d.id),
                                        label: d.name,
                                    }))}
                                    isClearable
                                    placeholder="All Core Departments..."
                                />
                            </Col>
                            <Col md={3}>
                                <Form.Label className="small fw-semibold">
                                    Year
                                </Form.Label>
                                <Select2
                                    value={examYear}
                                    onChange={(v) => {
                                        const nextYear = String(v ?? "");
                                        setExamYear(nextYear);
                                        setExamForm((f) => {
                                            const stillValid = classes.some(
                                                (c) =>
                                                    String(c.id) === String(f.class_id) &&
                                                    (!examDept || String(c.department_id) === String(examDept)) &&
                                                    (!nextYear || String(c.year) === nextYear),
                                            );
                                            return { ...f, class_id: stillValid ? f.class_id : "" };
                                        });
                                    }}
                                    options={yearOptions.map((yr) => ({
                                        value: String(yr),
                                        label: String(yr),
                                    }))}
                                    isClearable
                                    placeholder="All Years..."
                                />
                            </Col>
                            <Col md={5}>
                                <Form.Label className="small fw-semibold">
                                    Class / Batch
                                </Form.Label>
                                <Select2
                                    value={examForm.class_id}
                                    onChange={(v) =>
                                        setExamForm((f) => ({
                                            ...f,
                                            class_id: String(v ?? ""),
                                        }))
                                    }
                                    options={filteredModalClasses.map((c) => ({
                                        value: String(c.id),
                                        label: c.label,
                                    }))}
                                    isClearable
                                    placeholder="Select class / batch..."
                                />
                            </Col>

                            {!fiveDayMode || editingExam ? (
                                <Col xs={12}>
                                    <Form.Label className="small fw-semibold">
                                        Subject{" "}
                                        <span className="text-muted fw-normal">
                                            ({examForm.semester} sem
                                            {(!examYear || isFirstOrSecondYear(examYear))
                                                ? " · Tamil & English Common Papers listed first"
                                                : ""}
                                            )
                                        </span>
                                    </Form.Label>
                                    <Select2
                                        value={examForm.subject_id}
                                        onChange={(v) =>
                                            setExamForm((f) => ({
                                                ...f,
                                                subject_id: String(v ?? ""),
                                            }))
                                        }
                                        options={subjectSelectOptions}
                                        isClearable
                                        placeholder="Search and select subject..."
                                    />
                                </Col>
                            ) : (
                                <Col xs={12}>
                                    <div className="border rounded overflow-hidden">
                                        <Table size="sm" className="mb-0 align-middle">
                                            <thead className="table-light">
                                                <tr>
                                                    <th style={{ width: "70px" }} className="ps-2">Day</th>
                                                    <th style={{ width: "145px" }}>Date</th>
                                                    <th style={{ width: "95px" }}>Session</th>
                                                    <th className="pe-2">Subject (Dept + Year + Common)</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {fiveDays.map((row, idx) => (
                                                    <tr key={idx}>
                                                        <td className="ps-2 small fw-semibold text-muted">Day {idx + 1}</td>
                                                        <td>
                                                            <Form.Control
                                                                size="sm"
                                                                type="date"
                                                                value={row.exam_date}
                                                                onChange={(e) => {
                                                                    const nextDate = e.target.value;
                                                                    if (idx === 0 && nextDate) {
                                                                        setExamForm((f) => ({ ...f, exam_date: nextDate }));
                                                                        setFiveDays((prev) => {
                                                                            const series = buildExamDays(nextDate, prev.length, examForm.session, examForm.room_no);
                                                                            return series.map((g, i) => ({
                                                                                ...g,
                                                                                subject_id: prev[i]?.subject_id || "",
                                                                                session: prev[i]?.session || examForm.session,
                                                                                room_no: prev[i]?.room_no || examForm.room_no,
                                                                            }));
                                                                        });
                                                                        return;
                                                                    }
                                                                    setFiveDays((prev) =>
                                                                        prev.map((item, i) => (i === idx ? { ...item, exam_date: nextDate } : item)),
                                                                    );
                                                                }}
                                                            />
                                                        </td>
                                                        <td>
                                                            <Form.Select
                                                                size="sm"
                                                                value={row.session}
                                                                onChange={(e) =>
                                                                    setFiveDays((prev) =>
                                                                        prev.map((item, i) => (i === idx ? { ...item, session: e.target.value } : item)),
                                                                    )
                                                                }
                                                            >
                                                                <option value="FN">FN</option>
                                                                <option value="AN">AN</option>
                                                            </Form.Select>
                                                        </td>
                                                        <td className="pe-2">
                                                            <Form.Select
                                                                size="sm"
                                                                value={row.subject_id}
                                                                onChange={(e) => {
                                                                    const val = e.target.value;
                                                                    setFiveDays((prev) =>
                                                                        prev.map((item, i) => (i === idx ? { ...item, subject_id: val } : item)),
                                                                    );
                                                                }}
                                                            >
                                                                <option value="">Select subject...</option>
                                                                {subjectSelectOptions.map((opt) => (
                                                                    <option key={opt.value} value={opt.value}>
                                                                        {opt.label}
                                                                    </option>
                                                                ))}
                                                            </Form.Select>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </Table>
                                    </div>
                                </Col>
                            )}
                        </Row>
                    </Modal.Body>
                    <Modal.Footer className="px-4 py-3 bg-light border-top">
                        <Button
                            variant="outline-secondary"
                            onClick={() => {
                                setShowAdd(false);
                                setEditingExam(null);
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            disabled={saving}
                        >
                            {saving && <Spinner size="sm" className="me-1" />}
                            {editingExam ? "Update Schedule" : fiveDayMode ? `Save ${fiveDays.length}-Day Schedule` : "Save Exam Schedule"}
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
                show={showAutoAll}
                onHide={() => setShowAutoAll(false)}
                centered
            >
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 mb-0">
                        <i className="bi bi-magic text-primary me-2"></i>
                        Exam Duty Auto-Assignment
                    </Modal.Title>
                </Modal.Header>
                <Form
                    onSubmit={(e) => {
                        e.preventDefault();
                        router.post("/exams/auto-assign-all", autoAllForm, {
                            preserveScroll: true,
                            onSuccess: () => setShowAutoAll(false),
                        });
                    }}
                >
                    <Modal.Body>
                        <div className="small text-muted mb-3">
                            Automatically distributes eligible free faculty
                            evenly across exams while skipping approved leaves
                            and preventing same date/session clashes.
                        </div>
                        <Row className="g-3">
                            <Col xs={6}>
                                <Form.Label className="small fw-semibold">
                                    Invigilators / Exam
                                </Form.Label>
                                <Form.Control
                                    type="number"
                                    min={1}
                                    max={10}
                                    value={autoAllForm.count}
                                    onChange={(e) =>
                                        setAutoAllForm((f) => ({
                                            ...f,
                                            count: Math.max(
                                                1,
                                                Math.min(
                                                    10,
                                                    Number(e.target.value) || 1,
                                                ),
                                            ),
                                        }))
                                    }
                                />
                            </Col>
                            <Col xs={6}>
                                <Form.Label className="small fw-semibold">
                                    Duty Role
                                </Form.Label>
                                <Form.Select
                                    value={autoAllForm.duty_role}
                                    onChange={(e) =>
                                        setAutoAllForm((f) => ({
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
                            <Col xs={12}>
                                <Form.Label className="small fw-semibold">
                                    Exam Scope
                                </Form.Label>
                                <Form.Select
                                    value={autoAllForm.scope}
                                    onChange={(e) =>
                                        setAutoAllForm((f) => ({
                                            ...f,
                                            scope: e.target.value,
                                        }))
                                    }
                                >
                                    <option value="upcoming">
                                        Upcoming exams only (today &amp; future)
                                    </option>
                                    <option value="all">
                                        All exams (including past/today)
                                    </option>
                                </Form.Select>
                            </Col>
                            <Col xs={12}>
                                <Form.Check
                                    type="switch"
                                    id="auto-all-replace"
                                    label="Replace & rebalance existing invigilators"
                                    checked={Boolean(autoAllForm.replace)}
                                    onChange={(e) =>
                                        setAutoAllForm((f) => ({
                                            ...f,
                                            replace: e.target.checked,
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
                            onClick={() => setShowAutoAll(false)}
                        >
                            Cancel
                        </Button>
                        <Button size="sm" type="submit" variant="primary">
                            Run Auto-Assign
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
