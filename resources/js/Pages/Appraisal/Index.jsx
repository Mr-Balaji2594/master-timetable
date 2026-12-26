import { Head, router } from "@inertiajs/react";
import { useMemo } from "react";
import { Badge, Button, Card, Col, Form, Row } from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import Select2 from "../../Components/Select2";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Index({
    rows = [],
    year = "2026",
    departmentId = "",
    departments = [],
    canFilterDept = false,
    institution = "Master Timetable",
}) {
    const navigate = (next) => {
        router.get(
            "/appraisal",
            {
                year: next.year ?? year,
                department_id: next.department_id ?? departmentId,
            },
            { preserveState: true, replace: true },
        );
    };

    const currentYear = new Date().getFullYear();
    const yearOptions = [currentYear, currentYear - 1, currentYear - 2].map(String);

    const columns = useMemo(
        () => [
            {
                header: "Faculty",
                accessorKey: "name",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.name}</div>
                        <div className="text-muted small">
                            {row.original.emp_id} • {row.original.department_name}
                        </div>
                    </div>
                ),
            },
            { header: "Hrs/Wk", accessorKey: "weekly_hours" },
            { header: "Subjects", accessorKey: "subjects_count" },
            {
                header: "Lesson Plans",
                accessorKey: "lesson_plans_approved",
                cell: ({ row }) => (
                    <div>
                        <span className="fw-semibold">{row.original.lesson_plans_approved}</span>
                        <span className="text-muted small"> / {row.original.lesson_plans_total}</span>
                        <div>
                            <Badge bg={row.original.approval_rate >= 80 ? "success" : row.original.approval_rate >= 50 ? "warning" : "secondary"} text={row.original.approval_rate >= 50 && row.original.approval_rate < 80 ? "dark" : "white"}>
                                {row.original.approval_rate}%
                            </Badge>
                        </div>
                    </div>
                ),
            },
            { header: "Subs Covered", accessorKey: "subs_covered" },
            { header: "Exam Duties", accessorKey: "exam_duties" },
            { header: "FDPs", accessorKey: "verified_fdps", cell: ({ getValue }) => Number(getValue() || 0) },
            { header: "Research", accessorKey: "verified_research", cell: ({ getValue }) => Number(getValue() || 0) },
            { header: "Leave", accessorKey: "leave_days" },
            { header: "OD / Dep.", accessorKey: "od_days" },
            {
                header: "LOP",
                accessorKey: "lop_days",
                cell: ({ getValue }) => (
                    <span className={Number(getValue()) > 0 ? "text-danger fw-semibold" : "text-muted"}>
                        {getValue()}
                    </span>
                ),
            },
            { header: "EL Bal.", accessorKey: "el_balance" },
        ],
        [],
    );

    const totals = useMemo(() => {
        return {
            faculty: rows.length,
            plans: rows.reduce((s, r) => s + r.lesson_plans_approved, 0),
            subs: rows.reduce((s, r) => s + r.subs_covered, 0),
            exams: rows.reduce((s, r) => s + r.exam_duties, 0),
        };
    }, [rows]);

    return (
        <AuthenticatedLayout>
            <Head title={`Annual Faculty Appraisal — ${year}`} />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3 no-print">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-award text-primary me-2"></i>
                        Annual Faculty Appraisal &amp; IQAC Report
                    </h4>
                    <div className="text-muted small">
                        Consolidated workload, lesson plan completion, substitutions, exam duties, and leave summary for {year}.
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2 align-items-center">
                    <Form.Select size="sm" style={{ width: 110 }} value={year} onChange={(e) => navigate({ year: e.target.value })}>
                        {yearOptions.map((y) => (
                            <option key={y} value={y}>{y}</option>
                        ))}
                    </Form.Select>
                    {canFilterDept && (
                        <div style={{ minWidth: 210 }}>
                            <Select2
                                value={departmentId || ""}
                                onChange={(v) => navigate({ department_id: v || "" })}
                                options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
                                placeholder="All Departments"
                                isClearable
                            />
                        </div>
                    )}
                    <a
                        href={`/appraisal/export?year=${encodeURIComponent(year)}&department_id=${encodeURIComponent(departmentId)}`}
                        className="btn btn-sm btn-outline-success"
                    >
                        <i className="bi bi-download me-1"></i>Export CSV
                    </a>
                    <Button size="sm" variant="outline-primary" onClick={() => window.print()}>
                        <i className="bi bi-printer me-1"></i>Print / PDF
                    </Button>
                </div>
            </div>

            <div id="print-area">
                <div className="d-none d-print-block text-center mb-3">
                    <h5 className="fw-bold mb-0">{institution}</h5>
                    <div className="small">Annual Faculty Appraisal Summary — {year}</div>
                </div>

                <Row className="g-2 g-md-3 mb-3">
                    <Col xs={6} md={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Faculty</div>
                                <div className="fs-4 fw-bold text-primary">{totals.faculty}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Approved Plans</div>
                                <div className="fs-4 fw-bold text-success">{totals.plans}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Subs Covered</div>
                                <div className="fs-4 fw-bold text-info">{totals.subs}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Exam Duties</div>
                                <div className="fs-4 fw-bold text-warning-emphasis">{totals.exams}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                </Row>

                <Card>
                    <Card.Body>
                        <DataTable data={rows} columns={columns} searchPlaceholder="Search faculty..." />
                    </Card.Body>
                </Card>
            </div>
        </AuthenticatedLayout>
    );
}
