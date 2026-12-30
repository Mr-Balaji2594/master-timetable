import { Head, router, usePage } from "@inertiajs/react";
import { Card, Button, Form, Row, Col, Spinner, Badge, Modal } from "react-bootstrap";
import { useState, useMemo } from "react";
import Select2 from "../../Components/Select2";
import DataTable, { formatDate } from "../../Components/DataTable";
import FlashAlert from "../../Components/FlashAlert";
import { showConfirm, showError } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const romanNumerals = ["I", "II", "III", "IV", "V", "VI"];

// "Total No of Working Days" is a fixed institutional default.
const TOTAL_WORKING_DAYS = 90;

const statusColors = {
    pending_hod: "warning",
    pending_principal: "info",
    approved: "success",
    rejected: "danger",
};

const statusLabels = {
    pending_hod: "Pending HOD",
    pending_principal: "Pending Principal",
    approved: "Approved",
    rejected: "Rejected",
};

const renderStatusBadge = (status) => {
    const key = status || "pending_hod";
    return (
        <Badge
            bg={statusColors[key] || "secondary"}
            text={key === "pending_hod" ? "dark" : undefined}
        >
            {statusLabels[key] || key}
        </Badge>
    );
};

const periodLabel = (r) => {
    const start = r?.period ? romanNumerals[r.period - 1] : null;
    if (start && r.period_to) {
        return `${start} – ${romanNumerals[r.period_to - 1]}`;
    }
    return start || "-";
};

export default function Index({
    reports,
    employees,
    classes,
    subjects,
    leaves = [],
    substitutions = [],
    compensations = [],
    lopByEmployee = {},
    academicSemesterCollegeDays = null,
    timetableSlots = [],
}) {
    const { auth, flash, settings } = usePage().props;
    const [pdfBusy, setPdfBusy] = useState(false);
    const [detail, setDetail] = useState(null);
    const [showDetail, setShowDetail] = useState(false);
    const [editingReport, setEditingReport] = useState(null);
    const [editForm, setEditForm] = useState({
        class_id: "",
        subject_id: "",
        plan_date: "",
        day: "1",
        period: "1",
        unit: "",
        topic: "",
        description: "",
    });
    const [savingEdit, setSavingEdit] = useState(false);

    const openEditModal = (row) => {
        setEditingReport(row);
        setEditForm({
            class_id: String(row.class_id || row.class?.id || ""),
            subject_id: String(row.subject_id || row.subject?.id || ""),
            plan_date: row.plan_date ? String(row.plan_date).slice(0, 10) : "",
            day: String(row.day || "1"),
            period: String(row.period || "1"),
            unit: row.unit || "",
            topic: row.topic || "",
            description: row.description || "",
        });
    };

    const submitEdit = (e) => {
        e.preventDefault();
        if (!editingReport || savingEdit) return;
        setSavingEdit(true);
        router.put(`/lesson-reports/${editingReport.id}`, editForm, {
            preserveScroll: true,
            onSuccess: () => setEditingReport(null),
            onError: (errs) => {
                const msg = Object.values(errs || {}).flat()[0];
                if (msg) showError(msg);
            },
            onFinish: () => setSavingEdit(false),
        });
    };

    const handleDeleteReport = async (row) => {
        const res = await showConfirm(
            "Delete Lesson Report?",
            `Delete "${row.topic || "this lesson report"}"?`,
        );
        if (res.isConfirmed) {
            router.delete(`/lesson-reports/${row.id}`, { preserveScroll: true });
        }
    };
    const isAdmin = auth?.user?.role === "admin";
    const isStaff = !["admin", "principal", "vice_principal", "hod"].includes(auth?.user?.role);
    const isHod = auth?.user?.role === "hod";
    const showEmployeeFilter = !isStaff;
    const defaultEmployeeId = isHod && auth?.user?.id ? String(auth.user.id) : "";
    const [filters, setFilters] = useState({
        employee_id: defaultEmployeeId,
        class_id: "",
        subject_id: "",
        status: "",
        from_date: "",
        to_date: "",
    });

    const baseFiltered = useMemo(
        () =>
            (reports || []).filter(
                (r) =>
                    (!filters.employee_id ||
                        r.employee_id == filters.employee_id) &&
                    (!filters.class_id || r.class_id == filters.class_id) &&
                    (!filters.subject_id ||
                        r.subject_id == filters.subject_id) &&
                    (!filters.from_date || r.plan_date >= filters.from_date) &&
                    (!filters.to_date || r.plan_date <= filters.to_date),
            ),
        [
            reports,
            filters.employee_id,
            filters.class_id,
            filters.subject_id,
            filters.from_date,
            filters.to_date,
        ],
    );

    const kpiCounts = useMemo(
        () => ({
            total: baseFiltered.length,
            pending_hod: baseFiltered.filter(
                (r) => (r.status || "pending_hod") === "pending_hod",
            ).length,
            pending_principal: baseFiltered.filter(
                (r) => r.status === "pending_principal",
            ).length,
            approved: baseFiltered.filter((r) => r.status === "approved")
                .length,
            rejected: baseFiltered.filter((r) => r.status === "rejected")
                .length,
        }),
        [baseFiltered],
    );

    const kpiCards = [
        {
            key: "",
            label: "Total Reports",
            count: kpiCounts.total,
            variant: "primary",
            icon: "bi-file-earmark-bar-graph",
        },
        {
            key: "pending_hod",
            label: "Pending HOD",
            count: kpiCounts.pending_hod,
            variant: "warning",
            icon: "bi-hourglass-split",
        },
        {
            key: "pending_principal",
            label: "Pending Principal",
            count: kpiCounts.pending_principal,
            variant: "info",
            icon: "bi-person-check",
        },
        {
            key: "approved",
            label: "Approved",
            count: kpiCounts.approved,
            variant: "success",
            icon: "bi-check-circle",
        },
        {
            key: "rejected",
            label: "Rejected",
            count: kpiCounts.rejected,
            variant: "danger",
            icon: "bi-x-circle",
        },
    ];

    const filtered = useMemo(
        () =>
            baseFiltered.filter(
                (r) =>
                    !filters.status ||
                    (r.status || "pending_hod") === filters.status,
            ),
        [baseFiltered, filters.status],
    );

    const hasActiveFilters = Boolean(
        (filters.employee_id && filters.employee_id !== defaultEmployeeId) ||
            filters.class_id ||
            filters.subject_id ||
            filters.status ||
            filters.from_date ||
            filters.to_date,
    );

    const resetFilters = () =>
        setFilters({
            employee_id: defaultEmployeeId,
            class_id: "",
            subject_id: "",
            status: "",
            from_date: "",
            to_date: "",
        });

    const inDateRange = (dateStr) => {
        if (!dateStr) return false;
        if (filters.from_date && dateStr < filters.from_date) return false;
        if (filters.to_date && dateStr > filters.to_date) return false;
        return true;
    };

    const matchesEmployee = (empId) =>
        !filters.employee_id || empId == filters.employee_id;

    const activeSemester = settings?.academic_semester || "Odd";

    const isActiveSemester = (r) => {
        if (r.semester) return r.semester === activeSemester;
        if (!r.plan_date) return false;
        const m = Number(r.plan_date.slice(5, 7));
        return activeSemester === "Even" ? m < 7 : m >= 7;
    };

    const finalStatementValues = (() => {
        const workingDays = TOTAL_WORKING_DAYS;
        const semesterCollegeDays =
            academicSemesterCollegeDays ??
            new Set(
                filtered
                    .filter(isActiveSemester)
                    .map((r) => r.plan_date)
                    .filter(Boolean),
            ).size;
        const weeklySlots = new Set(
            timetableSlots
                .filter(
                    (s) =>
                        matchesEmployee(s.employee_id) &&
                        (!filters.class_id || s.class_id == filters.class_id) &&
                        (!filters.subject_id ||
                            s.subject_id == filters.subject_id),
                )
                .map((s) => `${s.day_of_week}-${s.period_no}`),
        ).size;
        const semesterHoursWorked = filtered.filter(isActiveSemester).length;

        const inOptionalDateRange = (dateStr) => {
            if (!filters.from_date && !filters.to_date) return true;
            return inDateRange(dateStr ? String(dateStr).slice(0, 10) : "");
        };

        const subsHandled = substitutions.filter(
            (s) =>
                matchesEmployee(s.substitute_employee_id) &&
                inOptionalDateRange(s.leave_date),
        ).length;

        const compFromTable = compensations.filter(
            (c) =>
                matchesEmployee(c.substitute_employee_id) &&
                inOptionalDateRange(c.leave_date || c.compensation_date),
        ).length;

        const compFromSubs = substitutions.filter(
            (s) =>
                matchesEmployee(s.original_employee_id) &&
                inOptionalDateRange(s.leave_date) &&
                (s.compensated === true ||
                    s.compensated === 1 ||
                    Number(s.compensation_hours) > 0),
        ).length;

        const subsCompensated = compFromTable > 0 ? compFromTable : compFromSubs;

        const scopedLeaves = leaves.filter(
            (l) =>
                matchesEmployee(l.employee_id) &&
                (inDateRange(l.leave_date) ||
                    (l.due_date && inDateRange(l.due_date)) ||
                    (filters.from_date &&
                        l.leave_date &&
                        l.due_date &&
                        l.leave_date <= filters.from_date &&
                        l.due_date >= filters.from_date) ||
                    (filters.to_date &&
                        l.leave_date &&
                        l.due_date &&
                        l.leave_date <= filters.to_date &&
                        l.due_date >= filters.to_date)),
        );

        const sumNature = (natures) => {
            const rows = scopedLeaves.filter((l) => natures.includes(l.nature));
            return rows.reduce((sum, l) => sum + (Number(l.days) || 0), 0);
        };

        let lop = null;
        if (filters.employee_id) {
            const v = lopByEmployee[filters.employee_id];
            lop = v != null ? Number(v) : null;
        } else {
            const vals = Object.values(lopByEmployee).map(
                (v) => Number(v) || 0,
            );
            lop = vals.length ? vals.reduce((sum, v) => sum + v, 0) : null;
        }

        const subsValue = (n) => n;

        return [
            workingDays,
            semesterCollegeDays,
            weeklySlots,
            semesterHoursWorked,
            subsValue(subsHandled),
            subsValue(subsCompensated),
            sumNature(["casual"]),
            sumNature(["medical"]),
            sumNature(["onduty"]),
            lop,
        ];
    })();

    const handleDateChange = (key) => (e) => {
        let val = e.target.value;
        if (val) {
            const parts = val.split("-");
            if (parts[0] && parts[0].length > 4) {
                parts[0] = parts[0].slice(0, 4);
                val = parts.join("-");
                e.target.value = val;
            }
        }
        setFilters((f) => ({ ...f, [key]: val }));
    };

    const buildPdfBlob = async () => {
        const cls = classes?.find((c) => c.id == filters.class_id);
        const sub = subjects?.find((s) => s.id == filters.subject_id);
        const emp =
            (filters.employee_id
                ? filtered.find((r) => r.employee_id == filters.employee_id)?.employee ||
                  employees?.find((e) => e.id == filters.employee_id)
                : filtered.find((r) => r.employee)?.employee);
        const [{ pdf }, { default: LessonReportPDF }] = await Promise.all([
            import("@react-pdf/renderer"),
            import("../../Components/LessonReportPDF"),
        ]);
        return pdf(
            <LessonReportPDF
                reports={filtered}
                employee={emp}
                className={cls?.name}
                subjectName={sub?.name}
                fromDate={filters.from_date}
                toDate={filters.to_date}
                finalStatementValues={finalStatementValues}
                institutionName={settings?.institution_name}
                semester={settings?.academic_semester}
            />,
        ).toBlob();
    };

    const pdfFileName = () => {
        const emp = employees?.find((e) => e.id == filters.employee_id);
        const cls = classes?.find((c) => c.id == filters.class_id);
        const sub = subjects?.find((s) => s.id == filters.subject_id);
        const parts = ["LessonReport"];
        if (emp) parts.push(emp.name);
        if (cls) parts.push(cls.name);
        if (sub) parts.push(sub.name);
        if (parts.length === 1) parts.push("All");
        parts.push(new Date().toISOString().slice(0, 10));
        return `${parts.join("_").replace(/[\\/:*?"<>|]+/g, "-")}.pdf`;
    };

    const handleDownload = async () => {
        if (pdfBusy) return;
        setPdfBusy(true);
        try {
            const blob = await buildPdfBlob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = pdfFileName();
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
        } catch (err) {
            console.error(err);
            showError("Failed to generate the PDF. Please try again.");
        } finally {
            setPdfBusy(false);
        }
    };

    const handlePrintPdf = async () => {
        if (pdfBusy) return;
        setPdfBusy(true);
        const printWin = window.open("", "_blank");
        try {
            await new Promise((r) => setTimeout(r, 0));
            const blob = await buildPdfBlob();
            const url = URL.createObjectURL(blob);
            if (printWin) {
                printWin.location.href = url;
            } else {
                window.open(url, "_blank");
            }
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err) {
            if (printWin) printWin.close();
            console.error(err);
            showError("Failed to generate the PDF. Please try again.");
        } finally {
            setPdfBusy(false);
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title="Lesson Reports - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                        <div>
                            <h5 className="mb-1">Lesson Reports</h5>
                            <p className="text-muted small mb-0">
                                Review lesson delivery records, filter by staff, class, subject, or date range, and export official PDF statements.
                            </p>
                        </div>
                        <div className="d-flex gap-2">
                            <Button
                                variant="outline-primary"
                                size="sm"
                                onClick={handleDownload}
                                disabled={pdfBusy}
                            >
                                {pdfBusy ? (
                                    <Spinner
                                        as="span"
                                        animation="border"
                                        size="sm"
                                        className="me-1"
                                    />
                                ) : (
                                    <i className="bi bi-file-earmark-arrow-down me-1"></i>
                                )}
                                Download PDF
                            </Button>
                            <Button
                                variant="outline-secondary"
                                size="sm"
                                onClick={handlePrintPdf}
                                disabled={pdfBusy}
                            >
                                <i className="bi bi-printer me-1"></i>Print
                            </Button>
                        </div>
                    </div>

                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 mb-3 rounded border bg-light small">
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <span className="fw-semibold text-primary">
                                <i className="bi bi-diagram-3 me-1"></i>Approval Flow:
                            </span>
                            <Badge bg="secondary">1. Staff Submits</Badge>
                            <i className="bi bi-arrow-right text-muted"></i>
                            <Badge bg="warning" text="dark">
                                2. HOD Review
                            </Badge>
                            <i className="bi bi-arrow-right text-muted"></i>
                            <Badge bg="info">3. Principal Approval</Badge>
                            <i className="bi bi-arrow-right text-muted"></i>
                            <Badge bg="success">Approved</Badge>
                        </div>
                        <span className="text-muted">
                            <i className="bi bi-file-pdf me-1"></i>Exports include{" "}
                            <strong>{filtered.length}</strong> filtered record
                            {filtered.length === 1 ? "" : "s"}
                        </span>
                    </div>

                    <Row className="g-2 mb-3">
                        {kpiCards.map((card) => {
                            const active = filters.status === card.key;
                            return (
                                <Col key={card.key || "all"} xs={6} sm={4} lg>
                                    <Card
                                        role="button"
                                        tabIndex={0}
                                        onClick={() =>
                                            setFilters((f) => ({
                                                ...f,
                                                status:
                                                    card.key === ""
                                                        ? ""
                                                        : f.status === card.key
                                                          ? ""
                                                          : card.key,
                                            }))
                                        }
                                        onKeyDown={(e) => {
                                            if (
                                                e.key === "Enter" ||
                                                e.key === " "
                                            ) {
                                                e.preventDefault();
                                                setFilters((f) => ({
                                                    ...f,
                                                    status:
                                                        card.key === ""
                                                            ? ""
                                                            : f.status ===
                                                                card.key
                                                              ? ""
                                                              : card.key,
                                                }));
                                            }
                                        }}
                                        className={`h-100 ${active ? `border-${card.variant} border-2 shadow-sm` : "border"}`}
                                        style={{ cursor: "pointer" }}
                                    >
                                        <Card.Body className="py-2 px-3 d-flex align-items-center justify-content-between">
                                            <div>
                                                <div className="text-muted small">
                                                    {card.label}
                                                </div>
                                                <div
                                                    className={`fs-5 fw-bold text-${card.variant}`}
                                                >
                                                    {card.count}
                                                </div>
                                            </div>
                                            <div
                                                className={`text-${card.variant} fs-4 opacity-75`}
                                            >
                                                <i
                                                    className={`bi ${card.icon}`}
                                                ></i>
                                            </div>
                                        </Card.Body>
                                    </Card>
                                </Col>
                            );
                        })}
                    </Row>

                    <Row className="mb-3 g-2 align-items-center">
                        {showEmployeeFilter && (
                            <Col md={2}>
                                <Select2
                                    value={filters.employee_id}
                                    onChange={(v) =>
                                        setFilters((f) => ({
                                            ...f,
                                            employee_id: v,
                                        }))
                                    }
                                    options={employees?.map((e) => ({
                                        value: e.id,
                                        label: e.name,
                                    }))}
                                    placeholder="All Employees"
                                />
                            </Col>
                        )}
                        {!isStaff && (
                            <>
                                <Col md={2}>
                                    <Select2
                                        value={filters.class_id}
                                        onChange={(v) =>
                                            setFilters((f) => ({
                                                ...f,
                                                class_id: v,
                                            }))
                                        }
                                        options={classes?.map((c) => ({
                                            value: c.id,
                                            label: c.name,
                                        }))}
                                        placeholder="All Classes"
                                    />
                                </Col>
                                <Col md={2}>
                                    <Select2
                                        value={filters.subject_id}
                                        onChange={(v) =>
                                            setFilters((f) => ({
                                                ...f,
                                                subject_id: v,
                                            }))
                                        }
                                        options={subjects?.map((s) => ({
                                            value: s.id,
                                            label: s.name,
                                        }))}
                                        placeholder="All Subjects"
                                    />
                                </Col>
                            </>
                        )}
                        <Col md={2}>
                            <Select2
                                value={filters.status}
                                onChange={(v) =>
                                    setFilters((f) => ({
                                        ...f,
                                        status: v,
                                    }))
                                }
                                options={[
                                    {
                                        value: "pending_hod",
                                        label: "Pending HOD",
                                    },
                                    {
                                        value: "pending_principal",
                                        label: "Pending Principal",
                                    },
                                    { value: "approved", label: "Approved" },
                                    { value: "rejected", label: "Rejected" },
                                ]}
                                placeholder="All Status"
                            />
                        </Col>
                        <Col md={2}>
                            <Form.Control
                                type="date"
                                placeholder="From"
                                title="From Date"
                                value={filters.from_date}
                                onChange={handleDateChange("from_date")}
                                max="9999-12-31"
                            />
                        </Col>
                        <Col md={2}>
                            <Form.Control
                                type="date"
                                placeholder="To"
                                title="To Date"
                                value={filters.to_date}
                                onChange={handleDateChange("to_date")}
                                max="9999-12-31"
                            />
                        </Col>
                        {hasActiveFilters && (
                            <Col md="auto">
                                <Button
                                    size="sm"
                                    variant="outline-secondary"
                                    onClick={resetFilters}
                                >
                                    <i className="bi bi-x-circle me-1"></i>Clear
                                </Button>
                            </Col>
                        )}
                    </Row>
                    <DataTable
                        data={filtered}
                        columns={[
                            {
                                header: isAdmin ? "Actions" : "View",
                                id: "view",
                                enableSorting: false,
                                cell: ({ row }) => (
                                    <div className="d-flex gap-1">
                                        <Button
                                            size="sm"
                                            variant="outline-secondary"
                                            onClick={() => {
                                                setDetail(row.original);
                                                setShowDetail(true);
                                            }}
                                            title="View Report Detail"
                                        >
                                            <i className="bi bi-eye"></i>
                                        </Button>
                                        {isAdmin && (
                                            <>
                                                <Button
                                                    size="sm"
                                                    variant="outline-primary"
                                                    onClick={() => openEditModal(row.original)}
                                                    title="Edit Lesson Report"
                                                >
                                                    <i className="bi bi-pencil-square"></i>
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline-danger"
                                                    onClick={() => handleDeleteReport(row.original)}
                                                    title="Delete Lesson Report"
                                                >
                                                    <i className="bi bi-trash"></i>
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                ),
                            },
                            {
                                header: "Employee",
                                accessorKey: "employee.name",
                            },
                            { header: "Class", accessorKey: "class.name" },
                            { header: "Subject", accessorKey: "subject.name" },
                            { header: "Topic", accessorKey: "topic" },
                            {
                                header: "Unit",
                                accessorKey: "unit",
                                cell: ({ getValue }) => getValue() || "-",
                            },
                            {
                                header: "Date",
                                accessorKey: "plan_date",
                                cell: ({ getValue }) =>
                                    formatDate(getValue()) || "-",
                            },
                            {
                                header: "Status",
                                accessorKey: "status",
                                cell: ({ getValue }) =>
                                    renderStatusBadge(getValue()),
                            },
                        ]}
                        searchable
                    />
                </Card.Body>
            </Card>

            <Modal
                show={showDetail}
                onHide={() => setShowDetail(false)}
                size="lg"
            >
                <Modal.Header closeButton>
                    <Modal.Title>Lesson Report Detail</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {detail && (
                        <>
                            <div className="d-flex justify-content-between align-items-center mb-3">
                                {renderStatusBadge(detail.status)}
                                <div className="text-muted small">
                                    {detail.plan_date && (
                                        <span>
                                            Date: {formatDate(detail.plan_date)}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <Row>
                                <Col md={4} className="pb-2">
                                    <div className="text-muted small">
                                        Employee
                                    </div>
                                    <div className="fw-semibold">
                                        {detail.employee?.emp_id
                                            ? `${detail.employee.name} (${detail.employee.emp_id})`
                                            : detail.employee?.name || "-"}
                                    </div>
                                </Col>
                                <Col md={4} className="pb-2">
                                    <div className="text-muted small">Class</div>
                                    <div className="fw-semibold">
                                        {detail.class?.name || "-"}
                                    </div>
                                </Col>
                                <Col md={4} className="pb-2">
                                    <div className="text-muted small">
                                        Subject
                                    </div>
                                    <div className="fw-semibold">
                                        {detail.subject?.code
                                            ? `${detail.subject.name} (${detail.subject.code})`
                                            : detail.subject?.name || "-"}
                                    </div>
                                </Col>
                                <Col md={4} className="pb-2">
                                    <div className="text-muted small">Day</div>
                                    <div className="fw-semibold">
                                        {detail.day
                                            ? romanNumerals[detail.day - 1] ||
                                              "-"
                                            : "-"}
                                    </div>
                                </Col>
                                <Col md={4} className="pb-2">
                                    <div className="text-muted small">
                                        Period
                                    </div>
                                    <div className="fw-semibold">
                                        {periodLabel(detail)}
                                    </div>
                                </Col>
                                <Col md={4} className="pb-2">
                                    <div className="text-muted small">
                                        Semester / Unit
                                    </div>
                                    <div className="fw-semibold">
                                        {[detail.semester, detail.unit]
                                            .filter(Boolean)
                                            .join(" / ") || "-"}
                                    </div>
                                </Col>
                            </Row>
                            <hr />
                            <div className="mb-1">
                                <strong>Topic</strong>
                            </div>
                            <p>{detail.topic || "-"}</p>
                            <div className="mb-1">
                                <strong>Description</strong>
                            </div>
                            <p className="text-muted mb-0">
                                {detail.description ||
                                    "No description provided."}
                            </p>
                            {(detail.hod_approver ||
                                detail.principal_approver) && (
                                <>
                                    <hr />
                                    <Row>
                                        <Col md={6} className="pb-2">
                                            <div className="text-muted small">
                                                HOD Approver
                                            </div>
                                            <div className="fw-semibold">
                                                {detail.hod_approver?.name ||
                                                    "-"}
                                            </div>
                                        </Col>
                                        <Col md={6} className="pb-2">
                                            <div className="text-muted small">
                                                Principal Approver
                                            </div>
                                            <div className="fw-semibold">
                                                {detail.principal_approver
                                                    ?.name || "-"}
                                            </div>
                                        </Col>
                                    </Row>
                                </>
                            )}
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button
                        variant="secondary"
                        onClick={() => setShowDetail(false)}
                    >
                        Close
                    </Button>
                </Modal.Footer>
            </Modal>

            <Modal
                show={!!editingReport}
                onHide={() => setEditingReport(null)}
                size="lg"
            >
                <Modal.Header closeButton>
                    <Modal.Title>Edit Lesson Report</Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitEdit}>
                    <Modal.Body>
                        <Row className="g-2 mb-2">
                            <Col md={6}>
                                <Form.Label className="small fw-semibold">Class *</Form.Label>
                                <Select2
                                    options={(classes || []).map((c) => ({
                                        value: c.id,
                                        label: c.name,
                                    }))}
                                    value={editForm.class_id}
                                    onChange={(val) =>
                                        setEditForm((prev) => ({ ...prev, class_id: String(val || "") }))
                                    }
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={6}>
                                <Form.Label className="small fw-semibold">Subject *</Form.Label>
                                <Select2
                                    options={(subjects || []).map((s) => ({
                                        value: s.id,
                                        label: s.code ? `${s.name} (${s.code})` : s.name,
                                    }))}
                                    value={editForm.subject_id}
                                    onChange={(val) =>
                                        setEditForm((prev) => ({ ...prev, subject_id: String(val || "") }))
                                    }
                                    isClearable={false}
                                />
                            </Col>
                        </Row>
                        <Row className="g-2 mb-2">
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Date *</Form.Label>
                                <Form.Control
                                    type="date"
                                    value={editForm.plan_date}
                                    onChange={(e) =>
                                        setEditForm((prev) => ({ ...prev, plan_date: e.target.value }))
                                    }
                                    required
                                />
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Day *</Form.Label>
                                <Form.Select
                                    value={editForm.day}
                                    onChange={(e) =>
                                        setEditForm((prev) => ({ ...prev, day: e.target.value }))
                                    }
                                >
                                    {romanNumerals.map((r, i) => (
                                        <option key={r} value={String(i + 1)}>
                                            Day {r}
                                        </option>
                                    ))}
                                </Form.Select>
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Period *</Form.Label>
                                <Form.Select
                                    value={editForm.period}
                                    onChange={(e) =>
                                        setEditForm((prev) => ({ ...prev, period: e.target.value }))
                                    }
                                >
                                    {romanNumerals.map((r, i) => (
                                        <option key={r} value={String(i + 1)}>
                                            Period {r}
                                        </option>
                                    ))}
                                </Form.Select>
                            </Col>
                        </Row>
                        <Row className="g-2 mb-2">
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Unit</Form.Label>
                                <Form.Control
                                    value={editForm.unit}
                                    onChange={(e) =>
                                        setEditForm((prev) => ({ ...prev, unit: e.target.value }))
                                    }
                                />
                            </Col>
                            <Col md={8}>
                                <Form.Label className="small fw-semibold">Topic *</Form.Label>
                                <Form.Control
                                    value={editForm.topic}
                                    onChange={(e) =>
                                        setEditForm((prev) => ({ ...prev, topic: e.target.value }))
                                    }
                                    required
                                />
                            </Col>
                        </Row>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Description</Form.Label>
                            <Form.Control
                                as="textarea"
                                rows={3}
                                value={editForm.description}
                                onChange={(e) =>
                                    setEditForm((prev) => ({ ...prev, description: e.target.value }))
                                }
                            />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setEditingReport(null)}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary" disabled={savingEdit}>
                            {savingEdit ? "Saving..." : "Save Changes"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
