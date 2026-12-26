import { Head, router } from "@inertiajs/react";
import { useMemo, useState } from "react";
import {
    Badge,
    Button,
    Card,
    Col,
    Form,
    Nav,
    ProgressBar,
    Row,
    Table,
} from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import Select2 from "../../Components/Select2";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const formatInr = (amt) =>
    `₹${Number(amt || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default function Index({
    year = "2026",
    departmentId = "",
    ugcNorm = 16,
    report = {},
    departmentsList = [],
    canFilterDept = false,
    institution = "Master Timetable",
    generatedAt = "",
}) {
    const [activeTab, setActiveTab] = useState("summary");
    const summary = report.summary || {};
    const departments = report.departments || [];
    const faculty = report.faculty || [];
    const designationBreakdown = report.designationBreakdown || {};
    const modeBreakdown = report.modeBreakdown || {};
    const indexingBreakdown = report.indexingBreakdown || {};

    const currentYear = new Date().getFullYear();
    const yearOptions = [0, 1, 2, 3, 4].map((o) => String(currentYear - o));

    const navigate = (next) => {
        router.get(
            "/iqac-reports",
            {
                year: next.year ?? year,
                department_id: next.department_id ?? departmentId,
                norm: next.norm ?? ugcNorm,
            },
            { preserveState: true, replace: true },
        );
    };

    const exportUrl = (type) =>
        `/iqac-reports/export?type=${encodeURIComponent(type)}&year=${encodeURIComponent(year)}&department_id=${encodeURIComponent(departmentId)}&norm=${encodeURIComponent(ugcNorm)}`;

    const deptColumns = useMemo(
        () => [
            {
                header: "Department",
                accessorKey: "department_name",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.department_name}</div>
                        <div className="text-muted small">{row.original.department_code}</div>
                    </div>
                ),
            },
            { header: "Faculty", accessorKey: "faculty_count" },
            {
                header: "Avg Hrs/Wk",
                accessorKey: "avg_weekly_hours",
                cell: ({ row }) => (
                    <span className={row.original.avg_weekly_hours >= ugcNorm ? "text-success fw-semibold" : "text-warning-emphasis fw-semibold"}>
                        {row.original.avg_weekly_hours}
                    </span>
                ),
            },
            {
                header: "Meets Norm",
                accessorKey: "within_norm_count",
                cell: ({ row }) => `${row.original.within_norm_count} / ${row.original.faculty_count}`,
            },
            {
                header: "Lesson Plans",
                accessorKey: "lp_approved",
                cell: ({ row }) => (
                    <div>
                        <span className="fw-semibold">{row.original.lp_approved}</span>
                        <span className="text-muted small"> / {row.original.lp_total}</span>{" "}
                        <Badge bg={row.original.lp_approval_pct >= 80 ? "success" : "secondary"}>
                            {row.original.lp_approval_pct}%
                        </Badge>
                    </div>
                ),
            },
            { header: "FDPs", accessorKey: "verified_fdps" },
            { header: "Research", accessorKey: "verified_research" },
            {
                header: "Grants / Support",
                id: "total_grants",
                cell: ({ row }) => formatInr(Number(row.original.fdp_support || 0) + Number(row.original.research_grants || 0)),
            },
            { header: "Subs", accessorKey: "subs_completed" },
            { header: "Exams", accessorKey: "exam_duties" },
            { header: "LOP", accessorKey: "lop_days" },
        ],
        [ugcNorm],
    );

    const facultyColumns = useMemo(
        () => [
            {
                header: "Faculty",
                accessorKey: "name",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.name}</div>
                        <div className="text-muted small">
                            {row.original.emp_id} • {row.original.designation}
                        </div>
                    </div>
                ),
            },
            { header: "Department", accessorKey: "department_name" },
            {
                header: "Mode",
                accessorKey: "mode",
                cell: ({ getValue }) => (
                    <Badge bg="light" text="dark" className="border text-capitalize">
                        {getValue() || "—"}
                    </Badge>
                ),
            },
            { header: "Hrs/Wk", accessorKey: "weekly_hours" },
            {
                header: "UGC Norm",
                accessorKey: "norm_status",
                cell: ({ getValue }) => {
                    const v = getValue();
                    return (
                        <Badge bg={v === "Met" ? "success" : v === "Below Norm" ? "warning" : "secondary"} text={v === "Below Norm" ? "dark" : "white"}>
                            {v}
                        </Badge>
                    );
                },
            },
            {
                header: "Plans",
                accessorKey: "lp_approved",
                cell: ({ row }) => `${row.original.lp_approved}/${row.original.lp_total} (${row.original.lp_approval_pct}%)`,
            },
            { header: "FDPs", accessorKey: "verified_fdps" },
            { header: "Research", accessorKey: "verified_research" },
            { header: "Subs", accessorKey: "subs_completed" },
            { header: "Exams", accessorKey: "exam_duties" },
            { header: "Leave", accessorKey: "leave_days" },
            { header: "OD", accessorKey: "od_days" },
            { header: "LOP", accessorKey: "lop_days" },
        ],
        [],
    );

    return (
        <AuthenticatedLayout>
            <Head title={`IQAC / NAAC Reports — ${year}`} />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3 no-print">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-file-earmark-bar-graph text-primary me-2"></i>
                        IQAC / NAAC &amp; AISHE Report Pack
                    </h4>
                    <div className="text-muted small">
                        One-click compliance summaries for NAAC Binary/MBGL &amp; AISHE cross-verification ({report.semester} semester, {year}).
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2 align-items-center">
                    <Form.Select
                        size="sm"
                        style={{ width: 100 }}
                        value={year}
                        onChange={(e) => navigate({ year: e.target.value })}
                    >
                        {yearOptions.map((y) => (
                            <option key={y} value={y}>{y}</option>
                        ))}
                    </Form.Select>
                    <div className="d-inline-flex align-items-center gap-1 small text-muted bg-white border rounded px-2 py-1">
                        <span>Norm:</span>
                        <Form.Control
                            type="number"
                            size="sm"
                            min={1}
                            max={40}
                            style={{ width: 58, padding: "1px 6px" }}
                            value={ugcNorm}
                            onChange={(e) => navigate({ norm: e.target.value })}
                        />
                        <span>hrs/wk</span>
                    </div>
                    {canFilterDept && (
                        <div style={{ minWidth: 200 }}>
                            <Select2
                                value={departmentId || ""}
                                onChange={(v) => navigate({ department_id: v || "" })}
                                options={departmentsList.map((d) => ({ value: String(d.id), label: d.name }))}
                                placeholder="All Departments"
                                isClearable
                            />
                        </div>
                    )}
                    <Button size="sm" variant="outline-primary" onClick={() => window.print()}>
                        <i className="bi bi-printer me-1"></i>Print / PDF
                    </Button>
                </div>
            </div>

            <div id="print-area">
                <div className="d-none d-print-block text-center mb-3">
                    <h5 className="fw-bold mb-0">{institution}</h5>
                    <div className="small">IQAC / NAAC &amp; AISHE Compliance Report — {year} ({report.semester} Semester)</div>
                    <div className="text-muted" style={{ fontSize: "0.75rem" }}>Generated: {generatedAt}</div>
                </div>

                <Row className="g-2 g-md-3 mb-3">
                    <Col xs={6} lg={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Active Faculty</div>
                                <div className="fs-4 fw-bold text-primary">{summary.faculty_count || 0}</div>
                                <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                                    Avg {summary.avg_weekly_hours || 0} hrs/wk • {summary.within_norm_count || 0} meet norm
                                </div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} lg={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Curriculum Delivery</div>
                                <div className="fs-4 fw-bold text-success">{summary.lp_approval_pct || 0}%</div>
                                <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                                    {summary.lp_approved || 0}/{summary.lp_total || 0} plans • {summary.lp_co_tagged || 0} CO-tagged
                                </div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} lg={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">FDPs &amp; Research</div>
                                <div className="fs-4 fw-bold text-info">
                                    {(summary.verified_fdps || 0) + (summary.verified_research || 0)}
                                </div>
                                <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                                    {summary.verified_fdps || 0} FDPs • {summary.verified_research || 0} Research (verified)
                                </div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} lg={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">Verified Grants / Support</div>
                                <div className="fs-5 fw-bold text-warning-emphasis">
                                    {formatInr(Number(summary.fdp_support || 0) + Number(summary.research_grants || 0))}
                                </div>
                                <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                                    Proxy completion: {summary.subs_rate_pct || 100}%
                                </div>
                            </Card.Body>
                        </Card>
                    </Col>
                </Row>

                <Card>
                    <Card.Header className="bg-white border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2 no-print">
                        <Nav variant="pills" activeKey={activeTab} onSelect={(k) => setActiveTab(k || "summary")}>
                            <Nav.Item>
                                <Nav.Link eventKey="summary" className="py-1 px-3 small fw-semibold">
                                    <i className="bi bi-clipboard-check me-1"></i>NAAC Summary Pack
                                </Nav.Link>
                            </Nav.Item>
                            <Nav.Item>
                                <Nav.Link eventKey="departments" className="py-1 px-3 small fw-semibold">
                                    <i className="bi bi-building me-1"></i>Department Matrix ({departments.length})
                                </Nav.Link>
                            </Nav.Item>
                            <Nav.Item>
                                <Nav.Link eventKey="faculty" className="py-1 px-3 small fw-semibold">
                                    <i className="bi bi-people me-1"></i>AISHE Faculty Roster ({faculty.length})
                                </Nav.Link>
                            </Nav.Item>
                        </Nav>
                        <div className="d-flex flex-wrap gap-2">
                            <a href={exportUrl("summary")} className="btn btn-sm btn-outline-success">
                                <i className="bi bi-download me-1"></i>Summary CSV
                            </a>
                            <a href={exportUrl("departments")} className="btn btn-sm btn-outline-success">
                                <i className="bi bi-download me-1"></i>Dept CSV
                            </a>
                            <a href={exportUrl("faculty")} className="btn btn-sm btn-outline-success">
                                <i className="bi bi-download me-1"></i>AISHE Roster CSV
                            </a>
                        </div>
                    </Card.Header>

                    <Card.Body>
                        {activeTab === "summary" && (
                            <Row className="g-3">
                                <Col lg={8}>
                                    <div className="table-responsive">
                                        <Table bordered hover size="sm" className="align-middle mb-0">
                                            <thead className="table-light">
                                                <tr>
                                                    <th>Criterion</th>
                                                    <th>Indicator</th>
                                                    <th className="text-end">Value</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                <tr>
                                                    <td className="small text-muted">Criterion 1</td>
                                                    <td>Active Subjects ({report.semester}) / With OBE COs</td>
                                                    <td className="text-end fw-semibold">
                                                        {summary.subjects_count || 0} / <span className="text-primary">{summary.co_defined_subjects || 0}</span>
                                                    </td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">Criterion 2</td>
                                                    <td>Active Classes / Batches</td>
                                                    <td className="text-end fw-semibold">{summary.classes_count || 0}</td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">Criterion 2</td>
                                                    <td>Average Weekly Workload vs. UGC Norm ({summary.ugc_norm_hours || ugcNorm} hrs)</td>
                                                    <td className="text-end fw-semibold">
                                                        {summary.avg_weekly_hours || 0} hrs/wk ({summary.within_norm_count || 0}/{summary.faculty_count || 0} met)
                                                    </td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">Criterion 2</td>
                                                    <td>Lesson Plans Approved / Total</td>
                                                    <td className="text-end fw-semibold">
                                                        {summary.lp_approved || 0} / {summary.lp_total || 0} ({summary.lp_approval_pct || 0}%)
                                                    </td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">Criterion 2</td>
                                                    <td>Lesson Plans Tagged to Course Outcomes (CO)</td>
                                                    <td className="text-end fw-semibold">{summary.lp_co_tagged || 0}</td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">Criterion 2</td>
                                                    <td>Exam Invigilation Duties Allotted</td>
                                                    <td className="text-end fw-semibold">{summary.exam_duties || 0}</td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">Criterion 3</td>
                                                    <td>Verified Research Publications / Patents / Projects</td>
                                                    <td className="text-end fw-semibold">{summary.verified_research || 0}</td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">Criterion 3</td>
                                                    <td>Verified Research Grants / Consultancy</td>
                                                    <td className="text-end fw-semibold">{formatInr(summary.research_grants)}</td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">Criterion 6</td>
                                                    <td>Verified FDPs / Workshops / Seminars</td>
                                                    <td className="text-end fw-semibold">{summary.verified_fdps || 0}</td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">Criterion 6</td>
                                                    <td>Institutional Financial Support for FDPs</td>
                                                    <td className="text-end fw-semibold">{formatInr(summary.fdp_support)}</td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">Criterion 6</td>
                                                    <td>Substitution Duties Completed / Total</td>
                                                    <td className="text-end fw-semibold">
                                                        {summary.subs_completed || 0} / {summary.subs_total || 0} ({summary.subs_rate_pct || 100}%)
                                                    </td>
                                                </tr>
                                                <tr>
                                                    <td className="small text-muted">AISHE / HR</td>
                                                    <td>Approved Leaves (Paid / OD / LOP days)</td>
                                                    <td className="text-end fw-semibold">
                                                        {summary.leave_days || 0} / {summary.od_days || 0} / <span className="text-danger">{summary.lop_days || 0}</span>
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </Table>
                                    </div>
                                </Col>

                                <Col lg={4}>
                                    <Card className="border border-light-subtle mb-3">
                                        <Card.Body className="py-2 px-3">
                                            <div className="fw-semibold small mb-2">Faculty by Designation</div>
                                            {Object.keys(designationBreakdown).length === 0 ? (
                                                <div className="text-muted small">No data</div>
                                            ) : (
                                                Object.entries(designationBreakdown).map(([k, v]) => (
                                                    <div key={k} className="mb-2">
                                                        <div className="d-flex justify-content-between small">
                                                            <span>{k}</span>
                                                            <span className="fw-semibold">{v}</span>
                                                        </div>
                                                        <ProgressBar
                                                            now={summary.faculty_count ? (v / summary.faculty_count) * 100 : 0}
                                                            style={{ height: 6 }}
                                                        />
                                                    </div>
                                                ))
                                            )}
                                        </Card.Body>
                                    </Card>

                                    <Card className="border border-light-subtle mb-3">
                                        <Card.Body className="py-2 px-3">
                                            <div className="fw-semibold small mb-2">Faculty by Employment Mode</div>
                                            <div className="d-flex flex-wrap gap-2">
                                                {Object.entries(modeBreakdown).map(([k, v]) => (
                                                    <Badge key={k} bg="primary-subtle" text="primary-emphasis" className="text-capitalize px-2 py-1">
                                                        {k}: {v}
                                                    </Badge>
                                                ))}
                                                {Object.keys(modeBreakdown).length === 0 && (
                                                    <span className="text-muted small">No data</span>
                                                )}
                                            </div>
                                        </Card.Body>
                                    </Card>

                                    <Card className="border border-light-subtle">
                                        <Card.Body className="py-2 px-3">
                                            <div className="fw-semibold small mb-2">Verified Research Indexing</div>
                                            <div className="d-flex flex-wrap gap-2">
                                                {Object.entries(indexingBreakdown).map(([k, v]) => (
                                                    <Badge key={k} bg="success-subtle" text="success-emphasis" className="text-uppercase px-2 py-1">
                                                        {k.replace(/_/g, " ")}: {v}
                                                    </Badge>
                                                ))}
                                                {Object.keys(indexingBreakdown).length === 0 && (
                                                    <span className="text-muted small">No verified research yet</span>
                                                )}
                                            </div>
                                        </Card.Body>
                                    </Card>
                                </Col>
                            </Row>
                        )}

                        {activeTab === "departments" && (
                            <DataTable
                                data={departments}
                                columns={deptColumns}
                                searchPlaceholder="Search department..."
                            />
                        )}

                        {activeTab === "faculty" && (
                            <DataTable
                                data={faculty}
                                columns={facultyColumns}
                                searchPlaceholder="Search faculty, designation..."
                            />
                        )}
                    </Card.Body>
                </Card>
            </div>
        </AuthenticatedLayout>
    );
}
