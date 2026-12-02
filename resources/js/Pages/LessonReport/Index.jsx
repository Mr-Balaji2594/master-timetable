import { Head, usePage } from "@inertiajs/react";
import { Card, Button, Form, Row, Col, Spinner } from "react-bootstrap";
import { useState } from "react";
import Select2 from "../../Components/Select2";
import DataTable from "../../Components/DataTable";
import FlashAlert from "../../Components/FlashAlert";
import { showError } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Index({
    reports,
    employees,
    classes,
    subjects,
    leaves = [],
    substitutions = [],
    lopByEmployee = {},
    academicWorkingDays = null,
    academicOddCollegeDays = null,
    timetableSlots = [],
}) {
    const { auth, flash, settings } = usePage().props;
    const [pdfBusy, setPdfBusy] = useState(false);
    const isStaff = auth?.user?.role === "staff";
    const isHod = auth?.user?.role === "hod";
    const showEmployeeFilter = !isStaff;
    const [filters, setFilters] = useState({
        employee_id: isHod && auth?.user?.id ? String(auth.user.id) : "",
        class_id: "",
        subject_id: "",
        from_date: "",
        to_date: "",
    });

    const filtered = reports.filter(
        (r) =>
            (!filters.employee_id || r.employee_id == filters.employee_id) &&
            (!filters.class_id || r.class_id == filters.class_id) &&
            (!filters.subject_id || r.subject_id == filters.subject_id) &&
            (!filters.from_date || r.plan_date >= filters.from_date) &&
            (!filters.to_date || r.plan_date <= filters.to_date),
    );

    const inDateRange = (dateStr) => {
        if (!dateStr) return false;
        if (filters.from_date && dateStr < filters.from_date) return false;
        if (filters.to_date && dateStr > filters.to_date) return false;
        return true;
    };

    const matchesEmployee = (empId) =>
        !filters.employee_id || empId == filters.employee_id;

    const isOddSemester = (r) => {
        if (r.semester) return r.semester === "Odd";
        if (!r.plan_date) return false;
        const m = Number(r.plan_date.slice(5, 7));
        return m >= 7;
    };

    const finalStatementValues = (() => {
        const workingDays =
            academicWorkingDays ??
            new Set(filtered.map((r) => r.plan_date).filter(Boolean)).size;
        const oddCollegeDays =
            academicOddCollegeDays ??
            new Set(
                filtered
                    .filter(isOddSemester)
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
        const oddHoursWorked = filtered.filter(isOddSemester).length;

        const scopedSubs = substitutions.filter((s) =>
            matchesEmployee(s.substitute_employee_id),
        );
        const subsHandled = scopedSubs.length;

        const subsCompensated = scopedSubs.filter(
            (s) =>
                s.compensated === true ||
                s.compensated === 1 ||
                Number(s.compensation_hours) > 0,
        ).length;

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
            oddCollegeDays,
            weeklySlots,
            oddHoursWorked,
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
        try {
            const blob = await buildPdfBlob();
            const url = URL.createObjectURL(blob);
            const iframe = document.createElement("iframe");
            iframe.setAttribute("aria-hidden", "true");
            iframe.style.position = "fixed";
            iframe.style.right = "0";
            iframe.style.bottom = "0";
            iframe.style.width = "1px";
            iframe.style.height = "1px";
            iframe.style.opacity = "0";
            iframe.style.border = "none";
            iframe.onload = () => {
                setTimeout(() => {
                    try {
                        iframe.contentWindow.focus();
                        iframe.contentWindow.print();
                    } catch (err) {
                        console.error(err);
                        showError(
                            'Could not open the print dialog. Use "Download PDF" and open it instead.',
                        );
                    } finally {
                        setTimeout(() => {
                            URL.revokeObjectURL(url);
                            iframe.remove();
                        }, 60000);
                    }
                }, 500);
            };
            iframe.onerror = () => {
                URL.revokeObjectURL(url);
                iframe.remove();
                showError(
                    'Could not load the PDF for printing. Use "Download PDF" instead.',
                );
            };
            document.body.appendChild(iframe);
            iframe.src = url;
        } catch (err) {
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

            <Card>
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h5 className="mb-0">Lesson Reports</h5>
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
                    <Row className="mb-3 g-2">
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
                            <Form.Control
                                type="date"
                                placeholder="From"
                                value={filters.from_date}
                                onChange={handleDateChange("from_date")}
                                max="9999-12-31"
                            />
                        </Col>
                        <Col md={2}>
                            <Form.Control
                                type="date"
                                placeholder="To"
                                value={filters.to_date}
                                onChange={handleDateChange("to_date")}
                                max="9999-12-31"
                            />
                        </Col>
                    </Row>
                    <DataTable
                        data={filtered}
                        columns={[
                            {
                                header: "Employee",
                                accessorKey: "employee.name",
                            },
                            { header: "Class", accessorKey: "class.name" },
                            { header: "Subject", accessorKey: "subject.name" },
                            { header: "Topic", accessorKey: "topic" },
                            { header: "Unit", accessorKey: "unit" },
                            { header: "Date", accessorKey: "plan_date" },
                            { header: "Status", accessorKey: "status" },
                        ]}
                        searchable
                    />
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
