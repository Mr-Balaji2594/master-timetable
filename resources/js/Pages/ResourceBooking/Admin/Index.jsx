import { Head, usePage, router } from "@inertiajs/react";
import { Card, Button, Table, Badge, Alert, Row, Col, Form } from "react-bootstrap";
import { useState, useMemo } from "react";
import Swal from "sweetalert2";
import FlashAlert from "../../../Components/FlashAlert";
import { showConfirmCustom } from "../../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../../Layouts/Authenticated";

const humanize = (s) =>
    (s || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export default function AdminIndex() {
    const { props } = usePage();
    const bookingRequests = props.bookingRequests || [];
    const stats = props.stats || {};

    const [statusFilter, setStatusFilter] = useState("");
    const [search, setSearch] = useState("");
    const [deptFilter, setDeptFilter] = useState("");

    const departmentOptions = useMemo(() => {
        const depts = [
            ...new Set(
                bookingRequests
                    .map((r) => r.employee?.department)
                    .filter(Boolean),
            ),
        ].sort();
        return depts;
    }, [bookingRequests]);

    const filteredRequests = useMemo(() => {
        const q = search.trim().toLowerCase();
        return bookingRequests.filter((r) => {
            if (statusFilter && r.status !== statusFilter) return false;
            if (deptFilter && r.employee?.department !== deptFilter) return false;
            if (q) {
                const resourceNames = (r.items || [])
                    .map((i) => i.resource_unit?.unit_number)
                    .filter(Boolean)
                    .join(" ");
                const hay = `${r.request_number || ""} ${r.employee?.name || ""} ${r.employee?.department || ""} ${resourceNames} ${r.purpose || ""}`.toLowerCase();
                return hay.includes(q);
            }
            return true;
        });
    }, [bookingRequests, statusFilter, deptFilter, search]);

    const handleApprove = async (id) => {
        const result = await showConfirmCustom({
            title: "Approve Booking Request?",
            text: "Are you sure you want to approve this booking request?",
            icon: "question",
            confirmText: "Yes, approve it!",
            confirmColor: "#16a34a",
        });
        if (result.isConfirmed) {
            router.post(`/resource-booking/${id}/approve`, {
                remarks: "Approved",
            });
        }
    };

    const handleReject = async (id) => {
        const result = await Swal.fire({
            titleText: "Reject Booking Request",
            text: "Enter rejection remarks (optional):",
            input: "textarea",
            inputPlaceholder: "Reason for rejection...",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#dc3545",
            cancelButtonColor: "#6c757d",
            confirmButtonText: "Yes, reject it!",
            cancelButtonText: "Cancel",
            inputValidator: () => undefined,
        });
        if (result.isConfirmed) {
            router.post(`/resource-booking/${id}/reject`, {
                remarks: result.value || "",
            });
        }
    };

    const statusBadge = (status) => {
        const variants = {
            pending_approval: "warning",
            approved: "success",
            rejected: "danger",
            cancelled: "secondary",
            completed: "info",
        };
        return variants[status] || "secondary";
    };

    const statCards = [
        {
            label: "Total Requests",
            filterValue: "",
            value: stats.total || 0,
            icon: "clipboard-check",
            bg: "#ede9fe",
            color: "#7c3aed",
        },
        {
            label: "Pending",
            filterValue: "pending_approval",
            value: stats.pending || 0,
            icon: "hourglass-split",
            bg: "#fef3c7",
            color: "#d97706",
        },
        {
            label: "Approved",
            filterValue: "approved",
            value: stats.approved || 0,
            icon: "check2-circle",
            bg: "#d1fae5",
            color: "#059669",
        },
        {
            label: "Rejected",
            filterValue: "rejected",
            value: stats.rejected || 0,
            icon: "x-octagon",
            bg: "#fee2e2",
            color: "#dc2626",
        },
    ];

    const hasFilters = Boolean(statusFilter || deptFilter || search);

    return (
        <AuthenticatedLayout>
            <Head title="Resource Booking Management - Master Timetable" />

            <FlashAlert />

            {/* Stats Cards */}
            <Row className="mb-4">
                {statCards.map((s) => {
                    const isActive = statusFilter === s.filterValue && (s.filterValue !== "" || !statusFilter);
                    return (
                        <Col md={3} key={s.label}>
                            <Card
                                className={`stat-card text-center mb-3 mb-md-0 ${s.filterValue && statusFilter === s.filterValue ? "border-primary" : ""}`}
                                style={{
                                    cursor: "pointer",
                                    outline:
                                        s.filterValue && statusFilter === s.filterValue
                                            ? "2px solid #4f46e5"
                                            : undefined,
                                }}
                                onClick={() =>
                                    setStatusFilter((prev) =>
                                        prev === s.filterValue ? "" : s.filterValue,
                                    )
                                }
                                title={`Filter by ${s.label}`}
                            >
                                <Card.Body>
                                    <div
                                        className="stat-icon"
                                        style={{ background: s.bg, color: s.color }}
                                    >
                                        <i className={`bi bi-${s.icon}`}></i>
                                    </div>
                                    <div className="stat-value">{s.value}</div>
                                    <div className="stat-label">{s.label}</div>
                                </Card.Body>
                            </Card>
                        </Col>
                    );
                })}
            </Row>

            {/* Booking Requests Table */}
            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div className="d-flex align-items-center gap-2">
                            <h5 className="mb-0">
                                <i className="bi bi-inbox me-2 text-muted"></i>
                                All Booking Requests
                            </h5>
                            <Badge bg="light" text="dark" className="border fw-normal">
                                {filteredRequests.length}
                            </Badge>
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <Form.Control
                                size="sm"
                                type="text"
                                placeholder="Search #, requester, purpose..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{ width: 220 }}
                            />
                            {departmentOptions.length > 0 && (
                                <Form.Select
                                    size="sm"
                                    value={deptFilter}
                                    onChange={(e) => setDeptFilter(e.target.value)}
                                    style={{ width: "auto" }}
                                >
                                    <option value="">All Departments</option>
                                    {departmentOptions.map((d) => (
                                        <option key={d} value={d}>
                                            {d}
                                        </option>
                                    ))}
                                </Form.Select>
                            )}
                            <Form.Select
                                size="sm"
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                style={{ width: "auto" }}
                            >
                                <option value="">All Status</option>
                                <option value="pending_approval">Pending</option>
                                <option value="approved">Approved</option>
                                <option value="rejected">Rejected</option>
                                <option value="cancelled">Cancelled</option>
                                <option value="completed">Completed</option>
                            </Form.Select>
                            {hasFilters && (
                                <Button
                                    size="sm"
                                    variant="outline-secondary"
                                    onClick={() => {
                                        setStatusFilter("");
                                        setDeptFilter("");
                                        setSearch("");
                                    }}
                                >
                                    <i className="bi bi-x-circle me-1"></i>Clear
                                </Button>
                            )}
                        </div>
                    </div>

                    {filteredRequests.length > 0 ? (
                        <Table responsive hover>
                            <thead>
                                <tr>
                                    <th>Request #</th>
                                    <th>Requester</th>
                                    <th>Department</th>
                                    <th>Resources</th>
                                    <th>Date</th>
                                    <th>Time</th>
                                    <th>Purpose</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredRequests.map((req) => {
                                    const firstItem = req.items?.[0];
                                    const resourceNames =
                                        req.items
                                            ?.map(
                                                (i) =>
                                                    i.resource_unit
                                                        ?.unit_number,
                                            )
                                            .filter(Boolean)
                                            .join(", ") || "-";
                                    const safeDate = (v) => {
                                        if (!v) return null;
                                        try {
                                            const d = new Date(v);
                                            return isNaN(d.getTime())
                                                ? null
                                                : d;
                                        } catch {
                                            return null;
                                        }
                                    };
                                    const startDate = safeDate(
                                        firstItem?.booking_start,
                                    );
                                    const endDate = safeDate(
                                        firstItem?.booking_end,
                                    );
                                    const date = startDate
                                        ? startDate.toLocaleDateString()
                                        : "-";
                                    const time =
                                        startDate && endDate
                                            ? `${startDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} - ${endDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                                            : "-";

                                    return (
                                        <tr key={req.id}>
                                            <td>
                                                <Button
                                                    variant="link"
                                                    className="p-0 text-decoration-none fw-semibold"
                                                    onClick={() =>
                                                        router.get(
                                                            `/resource-booking/${req.uuid || req.id}`,
                                                        )
                                                    }
                                                >
                                                    {req.request_number}
                                                </Button>
                                            </td>
                                            <td>
                                                {req.employee?.name ||
                                                    "Unknown"}
                                            </td>
                                            <td>
                                                {req.employee?.department ||
                                                    "-"}
                                            </td>
                                            <td>{resourceNames}</td>
                                            <td>{date}</td>
                                            <td>{time}</td>
                                            <td>{req.purpose}</td>
                                            <td>
                                                <Badge
                                                    bg={statusBadge(req.status)}
                                                >
                                                    {humanize(req.status)}
                                                </Badge>
                                            </td>
                                            <td>
                                                <div className="d-flex gap-1">
                                                    <Button
                                                        size="sm"
                                                        variant="outline-primary"
                                                        onClick={() =>
                                                            router.get(
                                                                `/resource-booking/${req.uuid || req.id}`,
                                                            )
                                                        }
                                                        title="View Details"
                                                    >
                                                        <i className="bi bi-eye"></i>
                                                    </Button>
                                                    {req.status ===
                                                        "pending_approval" && (
                                                        <>
                                                            <Button
                                                                size="sm"
                                                                variant="outline-success"
                                                                onClick={() =>
                                                                    handleApprove(
                                                                        req.uuid || req.id,
                                                                    )
                                                                }
                                                                title="Approve"
                                                            >
                                                                <i className="bi bi-check-lg"></i>
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="outline-danger"
                                                                onClick={() =>
                                                                    handleReject(
                                                                        req.uuid || req.id,
                                                                    )
                                                                }
                                                                title="Reject"
                                                            >
                                                                <i className="bi bi-x-lg"></i>
                                                            </Button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </Table>
                    ) : (
                        <Alert variant="info" className="mb-0">
                            {statusFilter
                                ? `No ${humanize(statusFilter)} requests found.`
                                : "No booking requests found."}
                        </Alert>
                    )}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
