import { Head, Link, router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { Alert, Badge, Button, Card, Col, Row, Table } from "react-bootstrap";
import Swal from "sweetalert2";
import FlashAlert from "../../Components/FlashAlert";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const typeMeta = {
    leave: { label: "Leave", bg: "primary", icon: "bi-file-text" },
    lesson_plan: { label: "Lesson Plan", bg: "info", icon: "bi-journal-text" },
    timetable: { label: "Timetable", bg: "dark", icon: "bi-calendar3" },
};

const statusMeta = {
    pending_hod: { label: "Pending HOD", bg: "warning", text: "dark" },
    pending_principal: { label: "Pending Principal", bg: "info", text: "dark" },
};

export default function Index({ items = [], counts = {}, tat = {}, canFinalApprove = false }) {
    const { flash } = usePage().props;
    const [tab, setTab] = useState("all");

    const filtered = useMemo(() => {
        if (tab === "all") return items;
        if (tab === "overdue") return items.filter((item) => item.is_overdue);
        return items.filter((item) => item.type === tab);
    }, [items, tab]);

    const runAction = async (title, text, url, confirmText, confirmColor) => {
        const res = await showConfirmCustom({ title, text, confirmText, confirmColor });
        if (res.isConfirmed) {
            router.post(url, {}, { preserveScroll: true });
        }
    };

    const runReject = async (label, url) => {
        const res = await Swal.fire({
            title: `Reject ${label}?`,
            input: "textarea",
            inputLabel: "Rejection reason (sent to the staff member)",
            inputPlaceholder: "Explain why this request is rejected so they can revise and resubmit...",
            inputValidator: (v) => (!v || !v.trim() ? "Please enter a rejection reason." : null),
            showCancelButton: true,
            confirmButtonText: "Reject",
            confirmButtonColor: "#dc3545",
        });
        if (res.isConfirmed) {
            router.post(url, { rejection_reason: res.value.trim() }, { preserveScroll: true });
        }
    };

    const cards = [
        { key: "all", label: "Total Pending", count: counts.all ?? items.length, color: "primary" },
        { key: "leave", label: "Leave Requests", count: counts.leave ?? 0, color: "warning" },
        { key: "lesson_plan", label: "Lesson Plans", count: counts.lesson_plan ?? 0, color: "info" },
        { key: "overdue", label: `Overdue (≥${tat.window_days ?? 3}d)`, count: tat.overdue_count ?? 0, color: "danger" },
    ];

    return (
        <AuthenticatedLayout>
            <Head title="Approval Inbox - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-inbox text-primary me-2"></i>
                        Approval Inbox
                    </h4>
                    <div className="text-muted small">
                        Review pending Leave, Lesson Plan, and Timetable approvals with turnaround-time tracking.
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2 small">
                    <Badge bg="light" text="dark" className="border px-2 py-1">
                        Avg wait: <strong>{tat.avg_age_days ?? 0}d</strong>
                    </Badge>
                    <Badge bg="light" text="dark" className="border px-2 py-1">
                        Oldest: <strong>{tat.max_age_days ?? 0}d</strong>
                    </Badge>
                </div>
            </div>

            {(tat.overdue_count ?? 0) > 0 && (
                <Alert variant="warning" className="py-2 small d-flex justify-content-between align-items-center">
                    <span>
                        <i className="bi bi-hourglass-split me-1"></i>
                        <strong>{tat.overdue_count}</strong> request(s) have waited {tat.window_days ?? 3}+ days and need attention.
                    </span>
                    <Button size="sm" variant="outline-dark" onClick={() => setTab("overdue")}>
                        Show Overdue
                    </Button>
                </Alert>
            )}

            <Row className="g-2 mb-3">
                {cards.map((c) => (
                    <Col xs={6} md={3} key={c.key}>
                        <div
                            role="button"
                            onClick={() => setTab(c.key)}
                            className={`p-3 rounded border bg-white ${tab === c.key ? `border-${c.color} bg-${c.color} bg-opacity-10` : ""}`}
                        >
                            <div className="text-muted small">{c.label}</div>
                            <div className={`fs-4 fw-bold text-${c.color}`}>{c.count}</div>
                        </div>
                    </Col>
                ))}
            </Row>

            <Card>
                <Card.Header className="bg-white d-flex flex-wrap gap-1 py-2">
                    {[
                        { key: "all", label: `All (${counts.all ?? items.length})` },
                        { key: "leave", label: `Leave (${counts.leave ?? 0})` },
                        { key: "lesson_plan", label: `Lesson Plans (${counts.lesson_plan ?? 0})` },
                        { key: "timetable", label: `Timetable (${counts.timetable ?? 0})` },
                        { key: "overdue", label: `Overdue (${tat.overdue_count ?? 0})` },
                    ].map((t) => (
                        <Button
                            key={t.key}
                            size="sm"
                            variant={tab === t.key ? "primary" : "outline-secondary"}
                            onClick={() => setTab(t.key)}
                        >
                            {t.label}
                        </Button>
                    ))}
                </Card.Header>
                <Card.Body className="p-0">
                    {filtered.length === 0 ? (
                        <div className="text-center text-muted py-5">
                            <i className="bi bi-check2-circle fs-2 d-block mb-2 text-success"></i>
                            All caught up! No pending approvals in this queue.
                        </div>
                    ) : (
                        <Table hover responsive className="mb-0 align-middle">
                            <thead className="table-light">
                                <tr>
                                    <th className="ps-3">Type</th>
                                    <th>Staff</th>
                                    <th>Department</th>
                                    <th>Request</th>
                                    <th>Wait</th>
                                    <th>Status</th>
                                    <th className="text-end pe-3">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map((item) => {
                                    const meta = typeMeta[item.type] || typeMeta.leave;
                                    const st = statusMeta[item.status] || statusMeta.pending_hod;
                                    return (
                                        <tr key={`${item.type}-${item.id}`}>
                                            <td className="ps-3">
                                                <Badge bg={meta.bg}>
                                                    <i className={`bi ${meta.icon} me-1`}></i>
                                                    {meta.label}
                                                </Badge>
                                            </td>
                                            <td className="fw-medium">{item.employee_name}</td>
                                            <td className="small text-muted">{item.department_name}</td>
                                            <td>
                                                <div className="fw-medium small">{item.title}</div>
                                                <div className="text-muted" style={{ fontSize: "0.78rem" }}>{item.subtitle}</div>
                                            </td>
                                            <td className="small">
                                                {item.date ? (
                                                    <Badge bg={item.is_overdue ? "danger" : "light"} text={item.is_overdue ? "white" : "dark"} className={item.is_overdue ? "" : "border"}>
                                                        {item.age_days}d
                                                    </Badge>
                                                ) : (
                                                    <span className="text-muted">—</span>
                                                )}
                                            </td>
                                            <td>
                                                <Badge bg={st.bg} text={st.text}>{st.label}</Badge>
                                            </td>
                                            <td className="text-end pe-3">
                                                <div className="d-inline-flex flex-wrap gap-1 justify-content-end">
                                                    {item.status === "pending_hod" && (
                                                        <Button
                                                            size="sm"
                                                            variant="outline-success"
                                                            onClick={() => runAction("Forward Request?", `Forward this ${meta.label.toLowerCase()} to Principal?`, item.forward_url, "Forward", "#198754")}
                                                        >
                                                            <i className="bi bi-check me-1"></i>Forward
                                                        </Button>
                                                    )}
                                                    {canFinalApprove && (
                                                        <Button
                                                            size="sm"
                                                            variant="success"
                                                            onClick={() => runAction("Approve Request?", `Approve this ${meta.label.toLowerCase()}?`, item.approve_url, "Approve", "#198754")}
                                                        >
                                                            <i className="bi bi-check2-all me-1"></i>Approve
                                                        </Button>
                                                    )}
                                                    <Button
                                                        size="sm"
                                                        variant="outline-danger"
                                                        onClick={() => runReject(meta.label, item.reject_url)}
                                                    >
                                                        <i className="bi bi-x"></i>
                                                    </Button>
                                                    <Link href={item.module_url} className="btn btn-sm btn-outline-secondary" title="Open module">
                                                        <i className="bi bi-box-arrow-up-right"></i>
                                                    </Link>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </Table>
                    )}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
