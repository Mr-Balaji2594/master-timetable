import { Head, usePage, router } from "@inertiajs/react";
import { Card, Button, Table, Badge, Alert, Row, Col, Form, Modal } from "react-bootstrap";
import { useState, useMemo } from "react";
import Swal from "sweetalert2";
import FlashAlert from "../../../Components/FlashAlert";
import Select2 from "../../../Components/Select2";
import { showConfirmCustom } from "../../../Helpers/sweetAlert";
import { formatDateToTime12 } from "../../../Helpers/timeFormat";
import { Time12Input } from "../../../Components/Time12Input";
import AuthenticatedLayout from "../../../Layouts/Authenticated";

const humanize = (s) =>
    (s || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const statusMeta = {
    pending_approval: { bg: "warning", text: "dark", icon: "hourglass-split", label: "Pending Approval" },
    approved: { bg: "success", text: "white", icon: "check-circle", label: "Approved" },
    rejected: { bg: "danger", text: "white", icon: "x-circle", label: "Rejected" },
    cancelled: { bg: "secondary", text: "white", icon: "slash-circle", label: "Cancelled" },
    completed: { bg: "info", text: "dark", icon: "patch-check", label: "Completed" },
    expired: { bg: "dark", text: "white", icon: "clock-history", label: "Expired" },
};

export default function AdminIndex() {
    const { props } = usePage();
    const bookingRequests = props.bookingRequests || [];
    const resources = props.resources || [];
    const academicDays = props.academicDays || {};
    const isAdminOnly = props.auth?.user?.role === "admin";
    const stats = props.stats || {};
    const settings = props.settings || {};

    const [statusFilter, setStatusFilter] = useState("");
    const [search, setSearch] = useState("");
    const [deptFilter, setDeptFilter] = useState("");
    const [resourceTypeFilter, setResourceTypeFilter] = useState("");
    const [editingReq, setEditingReq] = useState(null);
    const [editForm, setEditForm] = useState({
        resource_type: "",
        resource_unit_ids: [],
        day: "1",
        period: "1",
        period_to: "",
        date: "",
        start_time: "09:00",
        end_time: "10:00",
        purpose: "",
        description: "",
    });
    const [editErrors, setEditErrors] = useState({});

    const periodSlots = useMemo(() => {
        const raw = String(settings?.period_timings || "").trim();
        if (raw) {
            const parsed = raw
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
                .map((part, idx) => {
                    const [start, end] = part.split("-").map((t) => t.trim());
                    return start && end ? { period: idx + 1, start, end } : null;
                })
                .filter(Boolean);
            if (parsed.length > 0) return parsed;
        }
        return [
            { period: 1, start: "09:00", end: "10:00" },
            { period: 2, start: "10:00", end: "11:00" },
            { period: 3, start: "11:00", end: "12:00" },
            { period: 4, start: "12:00", end: "13:00" },
            { period: 5, start: "13:00", end: "14:00" },
        ];
    }, [settings]);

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

    const resourceTypeOptions = useMemo(() => {
        const types = [
            ...new Set(
                bookingRequests
                    .flatMap((r) =>
                        (r.items || []).map(
                            (i) => i.resource_unit?.resource?.resource_type,
                        ),
                    )
                    .filter(Boolean),
            ),
        ].sort();
        return types;
    }, [bookingRequests]);

    const filteredRequests = useMemo(() => {
        const q = search.trim().toLowerCase();
        return bookingRequests.filter((r) => {
            if (statusFilter && r.status !== statusFilter) return false;
            if (deptFilter && r.employee?.department !== deptFilter) return false;
            if (resourceTypeFilter) {
                const hasType = (r.items || []).some(
                    (i) => i.resource_unit?.resource?.resource_type === resourceTypeFilter,
                );
                if (!hasType) return false;
            }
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
    }, [bookingRequests, statusFilter, deptFilter, resourceTypeFilter, search]);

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
            }, { preserveScroll: true });
        }
    };

    const handleReject = async (id) => {
        const result = await Swal.fire({
            titleText: "Reject Booking Request",
            text: "Please enter the reason for rejection:",
            input: "textarea",
            inputPlaceholder: "Reason for rejection...",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#dc3545",
            cancelButtonColor: "#6c757d",
            confirmButtonText: "Yes, reject it!",
            cancelButtonText: "Cancel",
            inputValidator: (value) => {
                if (!value || !value.trim()) {
                    return "Please enter a reason for rejection.";
                }
            },
        });
        if (result.isConfirmed) {
            router.post(`/resource-booking/${id}/reject`, {
                remarks: result.value.trim(),
            }, { preserveScroll: true });
        }
    };

    const handleComplete = async (id) => {
        const result = await showConfirmCustom({
            title: "Release & Complete Booking?",
            text: "This will release the allocated resource unit(s) and mark this booking as completed.",
            icon: "question",
            confirmText: "Yes, release & complete",
            confirmColor: "#0dcaf0",
        });
        if (result.isConfirmed) {
            router.post(`/resource-booking/${id}/complete`, {
                remarks: "",
            }, { preserveScroll: true });
        }
    };

    const handleDelete = async (id) => {
        const result = await showConfirmCustom({
            title: "Delete Booking Request?",
            text: "This booking request will be permanently deleted.",
            icon: "warning",
            confirmText: "Yes, delete it!",
            confirmColor: "#dc3545",
        });
        if (result.isConfirmed) {
            router.delete(`/resource-booking/${id}`, { preserveScroll: true });
        }
    };

    const openEditModal = (req) => {
        const firstItem = req.items?.[0];
        const startStr = firstItem?.booking_start || "";
        const endStr = firstItem?.booking_end || "";
        const datePart = startStr ? startStr.slice(0, 10) : "";
        const startTime = startStr ? startStr.slice(11, 16) : "09:00";
        const endTime = endStr ? endStr.slice(11, 16) : "10:00";
        const pStart =
            periodSlots.find((s) => s.start === startTime)?.period || 1;
        const pEndSlot = periodSlots.find((s) => s.end === endTime);
        const dayOrder = String(academicDays?.[datePart] || "1");
        const rType =
            firstItem?.resource_unit?.resource?.resource_type || "auditorium";
        const unitIds = (req.items || [])
            .map((i) => i.resource_unit?.id)
            .filter(Boolean)
            .map(Number);

        setEditErrors({});
        setEditingReq(req);
        setEditForm({
            resource_type: rType,
            resource_unit_ids: unitIds,
            day: dayOrder,
            period: String(pStart),
            period_to:
                pEndSlot && pEndSlot.period > pStart
                    ? String(pEndSlot.period)
                    : "",
            date: datePart,
            start_time: startTime,
            end_time: endTime,
            purpose: req.purpose || "",
            description: req.description || "",
        });
    };

    const handleEditSubmit = (e) => {
        e.preventDefault();
        if (!editingReq) return;
        const key = editingReq.uuid || editingReq.id;
        router.put(`/resource-booking/${key}`, editForm, {
            preserveScroll: true,
            onSuccess: () => {
                setEditingReq(null);
                setEditErrors({});
            },
            onError: (errs) => setEditErrors(errs || {}),
        });
    };

    const availableUnitsForEdit = useMemo(() => {
        return resources
            .filter((r) => r.resource_type === editForm.resource_type)
            .flatMap((r) =>
                (r.units || []).map((u) => ({
                    ...u,
                    resourceName: r.name,
                })),
            );
    }, [resources, editForm.resource_type]);

    const statusBadge = (status) => {
        const variants = {
            pending_approval: "warning",
            approved: "success",
            rejected: "danger",
            cancelled: "secondary",
            completed: "info",
            expired: "dark",
        };
        return variants[status] || "secondary";
    };

    const completedCount = useMemo(
        () => bookingRequests.filter((r) => r.status === "completed").length,
        [bookingRequests],
    );
    const cancelledCount = useMemo(
        () => bookingRequests.filter((r) => r.status === "cancelled").length,
        [bookingRequests],
    );

    const statCards = [
        {
            label: "Total Requests",
            filterValue: "",
            value: stats.total ?? bookingRequests.length,
            icon: "clipboard-check",
            bg: "#ede9fe",
            color: "#7c3aed",
            sub: "All departments",
        },
        {
            label: "Pending",
            filterValue: "pending_approval",
            value: stats.pending || 0,
            icon: "hourglass-split",
            bg: "#fef3c7",
            color: "#d97706",
            sub: "Needs review",
        },
        {
            label: "Approved",
            filterValue: "approved",
            value: stats.approved || 0,
            icon: "check2-circle",
            bg: "#d1fae5",
            color: "#059669",
            sub: "Scheduled slots",
        },
        {
            label: "Completed",
            filterValue: "completed",
            value: completedCount,
            icon: "patch-check",
            bg: "#cffafe",
            color: "#0891b2",
            sub: "Finished bookings",
        },
        {
            label: "Rejected",
            filterValue: "rejected",
            value: stats.rejected || 0,
            icon: "x-octagon",
            bg: "#fee2e2",
            color: "#dc2626",
            sub: "Declined requests",
        },
    ];

    const statusFilterPills = [
        { value: "", label: "All", count: stats.total ?? bookingRequests.length },
        { value: "pending_approval", label: "Pending", count: stats.pending || 0 },
        { value: "approved", label: "Approved", count: stats.approved || 0 },
        { value: "completed", label: "Completed", count: completedCount },
        { value: "rejected", label: "Rejected", count: stats.rejected || 0 },
        { value: "cancelled", label: "Cancelled", count: cancelledCount },
        { value: "expired", label: "Expired", count: stats.expired ?? bookingRequests.filter((r) => r.status === "expired").length },
    ];

    const hasFilters = Boolean(statusFilter || deptFilter || resourceTypeFilter || search);

    return (
        <AuthenticatedLayout>
            <Head title="Resource Booking Management - Master Timetable" />

            <FlashAlert message={props.flash?.success} />
            <FlashAlert message={props.flash?.error} variant="danger" />

            {/* Page Header */}
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
                <div>
                    <h4 className="mb-1 fw-bold">
                        <i className="bi bi-shield-check text-primary me-2"></i>
                        Resource Booking Management
                    </h4>
                    <p className="text-muted mb-0">
                        Review, approve, or reject campus resource booking requests across all departments.
                    </p>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    {(stats.pending || 0) > 0 && (
                        <Button
                            variant={statusFilter === "pending_approval" ? "warning" : "outline-warning"}
                            onClick={() =>
                                setStatusFilter((prev) =>
                                    prev === "pending_approval" ? "" : "pending_approval",
                                )
                            }
                        >
                            <i className="bi bi-hourglass-split me-1"></i>
                            Pending Review ({stats.pending})
                        </Button>
                    )}
                </div>
            </div>

            {/* Admin Review Flow Banner */}
            <Card className="mb-4 border-0 bg-light">
                <Card.Body className="py-3">
                    <Row className="g-3 align-items-center text-center text-md-start">
                        <Col md={4}>
                            <div className="d-flex align-items-center justify-content-center justify-content-md-start gap-2">
                                <Badge bg="warning" text="dark" pill>1</Badge>
                                <div className="small">
                                    <div className="fw-semibold">Queue Inspection</div>
                                    <div className="text-muted">Filter by pending requests or department</div>
                                </div>
                            </div>
                        </Col>
                        <Col md={4}>
                            <div className="d-flex align-items-center justify-content-center justify-content-md-start gap-2">
                                <Badge bg="primary" pill>2</Badge>
                                <div className="small">
                                    <div className="fw-semibold">Slot &amp; Unit Check</div>
                                    <div className="text-muted">Verify date, period, and unit availability</div>
                                </div>
                            </div>
                        </Col>
                        <Col md={4}>
                            <div className="d-flex align-items-center justify-content-center justify-content-md-start gap-2">
                                <Badge bg="success" pill>3</Badge>
                                <div className="small">
                                    <div className="fw-semibold">Decision &amp; Remarks</div>
                                    <div className="text-muted">Approve immediately or reject with reason</div>
                                </div>
                            </div>
                        </Col>
                    </Row>
                </Card.Body>
            </Card>

            {/* Stats Cards */}
            <Row className="g-3 mb-4">
                {statCards.map((s) => {
                    const isActive = statusFilter === s.filterValue && s.filterValue !== "";
                    return (
                        <Col xs={6} md={4} lg key={s.label}>
                            <Card
                                className={`stat-card text-center h-100 ${isActive ? "border-primary" : ""}`}
                                style={{
                                    cursor: "pointer",
                                    outline: isActive ? "2px solid #4f46e5" : undefined,
                                }}
                                onClick={() =>
                                    setStatusFilter((prev) =>
                                        prev === s.filterValue ? "" : s.filterValue,
                                    )
                                }
                                title={`Filter by ${s.label}`}
                            >
                                <Card.Body className="py-3">
                                    <div
                                        className="stat-icon"
                                        style={{ background: s.bg, color: s.color }}
                                    >
                                        <i className={`bi bi-${s.icon}`}></i>
                                    </div>
                                    <div className="stat-value">{s.value}</div>
                                    <div className="stat-label">{s.label}</div>
                                    {s.sub && (
                                        <small className="text-muted d-block mt-1">
                                            {s.sub}
                                        </small>
                                    )}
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
                                <div style={{ minWidth: 190 }}>
                                    <Select2
                                        value={deptFilter}
                                        onChange={(v) => setDeptFilter(v || "")}
                                        options={departmentOptions.map((d) => ({ value: d, label: d }))}
                                        placeholder="All Departments"
                                        isClearable
                                    />
                                </div>
                            )}
                            {resourceTypeOptions.length > 0 && (
                                <div style={{ minWidth: 190 }}>
                                    <Select2
                                        value={resourceTypeFilter}
                                        onChange={(v) => setResourceTypeFilter(v || "")}
                                        options={resourceTypeOptions.map((t) => ({ value: t, label: humanize(t) }))}
                                        placeholder="All Resource Types"
                                        isClearable
                                    />
                                </div>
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
                                <option value="expired">Expired</option>
                            </Form.Select>
                            {hasFilters && (
                                <Button
                                    size="sm"
                                    variant="outline-secondary"
                                    onClick={() => {
                                        setStatusFilter("");
                                        setDeptFilter("");
                                        setResourceTypeFilter("");
                                        setSearch("");
                                    }}
                                >
                                    <i className="bi bi-x-circle me-1"></i>Clear
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Status Filter Pills */}
                    <div className="d-flex flex-wrap gap-1 mb-3">
                        {statusFilterPills.map((pill) => {
                            const active = statusFilter === pill.value;
                            return (
                                <Button
                                    key={pill.value || "all"}
                                    size="sm"
                                    variant={active ? "primary" : "outline-secondary"}
                                    className="d-inline-flex align-items-center gap-1"
                                    onClick={() =>
                                        setStatusFilter((prev) =>
                                            prev === pill.value ? "" : pill.value,
                                        )
                                    }
                                >
                                    <span>{pill.label}</span>
                                    <Badge
                                        bg={active ? "light" : "secondary"}
                                        text={active ? "dark" : "white"}
                                        pill
                                    >
                                        {pill.count}
                                    </Badge>
                                </Button>
                            );
                        })}
                    </div>

                    {filteredRequests.length > 0 ? (
                        <Table responsive hover className="align-middle mb-0">
                            <thead>
                                <tr>
                                    <th>Request #</th>
                                    <th>Requester</th>
                                    <th>Resources</th>
                                    <th>Date &amp; Time</th>
                                    <th>Purpose</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredRequests.map((req) => {
                                    const firstItem = req.items?.[0];
                                    const unitNumbers = [
                                        ...new Set(
                                            req.items
                                                ?.map(
                                                    (i) =>
                                                        i.resource_unit
                                                            ?.unit_number,
                                                )
                                                .filter(Boolean) || [],
                                        ),
                                    ];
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
                                        ? startDate.toLocaleDateString("en-US", {
                                              weekday: "short",
                                              month: "short",
                                              day: "numeric",
                                          })
                                        : "-";
                                    const time =
                                        startDate && endDate
                                            ? `${formatDateToTime12(startDate)} - ${formatDateToTime12(endDate)}`
                                            : "-";
                                    const sMeta = statusMeta[req.status] || {
                                        bg: statusBadge(req.status),
                                        text: "white",
                                        icon: "circle",
                                        label: humanize(req.status),
                                    };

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
                                                <div className="fw-semibold">
                                                    {req.employee?.name || "Unknown"}
                                                </div>
                                                {req.employee?.department && (
                                                    <Badge
                                                        bg="light"
                                                        text="dark"
                                                        className="border fw-normal"
                                                    >
                                                        {req.employee.department}
                                                    </Badge>
                                                )}
                                            </td>
                                            <td>
                                                {unitNumbers.length > 0 ? (
                                                    <div className="d-flex flex-wrap gap-1">
                                                        {unitNumbers.map((u, idx) => (
                                                            <Badge
                                                                key={`${u}-${idx}`}
                                                                bg="light"
                                                                text="dark"
                                                                className="border fw-normal"
                                                            >
                                                                <i className="bi bi-hdd-stack me-1 text-primary"></i>
                                                                {u}
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <span className="text-muted">-</span>
                                                )}
                                            </td>
                                            <td>
                                                <div className="small fw-semibold">
                                                    <i className="bi bi-calendar3 me-1 text-muted"></i>
                                                    {date}
                                                </div>
                                                <div className="small text-muted">
                                                    <i className="bi bi-clock me-1"></i>
                                                    {time}
                                                </div>
                                            </td>
                                            <td>{req.purpose}</td>
                                            <td>
                                                <Badge
                                                    bg={sMeta.bg}
                                                    text={sMeta.text}
                                                >
                                                    <i className={`bi bi-${sMeta.icon} me-1`}></i>
                                                    {sMeta.label}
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
                                                            {isAdminOnly && (
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline-secondary"
                                                                    onClick={() =>
                                                                        openEditModal(
                                                                            req,
                                                                        )
                                                                    }
                                                                    title="Edit Request"
                                                                >
                                                                    <i className="bi bi-pencil-square"></i>
                                                                </Button>
                                                            )}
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
                                                    {req.status === "approved" && (
                                                        <Button
                                                            size="sm"
                                                            variant="outline-info"
                                                            onClick={() =>
                                                                handleComplete(
                                                                    req.uuid || req.id,
                                                                )
                                                            }
                                                            title="Release & Complete"
                                                        >
                                                            <i className="bi bi-check2-all"></i>
                                                        </Button>
                                                    )}
                                                    {isAdminOnly &&
                                                        ["pending_approval", "cancelled", "expired"].includes(
                                                            req.status,
                                                        ) && (
                                                            <Button
                                                                size="sm"
                                                                variant="outline-danger"
                                                                onClick={() =>
                                                                    handleDelete(
                                                                        req.uuid || req.id,
                                                                    )
                                                                }
                                                                title="Delete Request"
                                                            >
                                                                <i className="bi bi-trash"></i>
                                                            </Button>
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

            <Modal
                show={Boolean(editingReq)}
                onHide={() => setEditingReq(null)}
                size="lg"
                centered
            >
                <Form onSubmit={handleEditSubmit}>
                    <Modal.Header closeButton>
                        <Modal.Title>
                            <i className="bi bi-pencil-square me-2 text-primary"></i>
                            Edit Booking Request{" "}
                            {editingReq?.request_number || ""}
                        </Modal.Title>
                    </Modal.Header>
                    <Modal.Body>
                        {Object.keys(editErrors).length > 0 && (
                            <Alert variant="danger" className="py-2 small">
                                {Object.values(editErrors).flat().join(" ")}
                            </Alert>
                        )}
                        <Row className="g-3">
                            <Col md={6}>
                                <Form.Group>
                                    <Form.Label className="small fw-semibold">
                                        Resource Type
                                    </Form.Label>
                                    <Form.Select
                                        value={editForm.resource_type}
                                        onChange={(e) =>
                                            setEditForm((prev) => ({
                                                ...prev,
                                                resource_type: e.target.value,
                                                resource_unit_ids: [],
                                            }))
                                        }
                                    >
                                        <option value="auditorium">
                                            Auditorium
                                        </option>
                                        <option value="smart_room">
                                            Smart Room
                                        </option>
                                        <option value="handheld_projector">
                                            Handheld Projector
                                        </option>
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                            <Col md={6}>
                                <Form.Group>
                                    <Form.Label className="small fw-semibold">
                                        Booking Date
                                    </Form.Label>
                                    <Form.Control
                                        type="date"
                                        value={editForm.date}
                                        onChange={(e) => {
                                            const d = e.target.value;
                                            setEditForm((prev) => ({
                                                ...prev,
                                                date: d,
                                                day: String(
                                                    academicDays?.[d] ||
                                                        prev.day,
                                                ),
                                            }));
                                        }}
                                        required
                                    />
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group>
                                    <Form.Label className="small fw-semibold">
                                        Day Order
                                    </Form.Label>
                                    <Form.Select
                                        value={editForm.day}
                                        onChange={(e) =>
                                            setEditForm((prev) => ({
                                                ...prev,
                                                day: e.target.value,
                                            }))
                                        }
                                    >
                                        {["1", "2", "3", "4", "5", "6"].map(
                                            (d) => (
                                                <option key={d} value={d}>
                                                    Day {d}
                                                </option>
                                            ),
                                        )}
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group>
                                    <Form.Label className="small fw-semibold">
                                        Start Time
                                    </Form.Label>
                                    <Time12Input
                                        value={editForm.start_time}
                                        ariaLabelPrefix="Start Time"
                                        onChange={(val) =>
                                            setEditForm((prev) => ({
                                                ...prev,
                                                start_time: val,
                                            }))
                                        }
                                    />
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group>
                                    <Form.Label className="small fw-semibold">
                                        End Time
                                    </Form.Label>
                                    <Time12Input
                                        value={editForm.end_time}
                                        ariaLabelPrefix="End Time"
                                        onChange={(val) =>
                                            setEditForm((prev) => ({
                                                ...prev,
                                                end_time: val,
                                            }))
                                        }
                                    />
                                </Form.Group>
                            </Col>
                            <Col md={12}>
                                <Form.Group>
                                    <Form.Label className="small fw-semibold">
                                        Resource Units
                                    </Form.Label>
                                    <div className="d-flex flex-wrap gap-2">
                                        {availableUnitsForEdit.map((u) => {
                                            const checked =
                                                editForm.resource_unit_ids.includes(
                                                    u.id,
                                                );
                                            return (
                                                <Form.Check
                                                    key={u.id}
                                                    type="checkbox"
                                                    id={`admin-edit-unit-${u.id}`}
                                                    label={`${u.unit_number} (${u.resourceName})`}
                                                    checked={checked}
                                                    onChange={() => {
                                                        setEditForm((prev) => {
                                                            const next = checked
                                                                ? prev.resource_unit_ids.filter(
                                                                      (id) =>
                                                                          id !==
                                                                          u.id,
                                                                  )
                                                                : prev.resource_type ===
                                                                    "handheld_projector"
                                                                  ? [u.id]
                                                                  : [
                                                                        ...prev.resource_unit_ids,
                                                                        u.id,
                                                                    ];
                                                            return {
                                                                ...prev,
                                                                resource_unit_ids:
                                                                    next,
                                                            };
                                                        });
                                                    }}
                                                />
                                            );
                                        })}
                                    </div>
                                </Form.Group>
                            </Col>
                            <Col md={12}>
                                <Form.Group>
                                    <Form.Label className="small fw-semibold">
                                        Purpose
                                    </Form.Label>
                                    <Form.Control
                                        type="text"
                                        value={editForm.purpose}
                                        onChange={(e) =>
                                            setEditForm((prev) => ({
                                                ...prev,
                                                purpose: e.target.value,
                                            }))
                                        }
                                        required
                                    />
                                </Form.Group>
                            </Col>
                            <Col md={12}>
                                <Form.Group>
                                    <Form.Label className="small fw-semibold">
                                        Description
                                    </Form.Label>
                                    <Form.Control
                                        as="textarea"
                                        rows={2}
                                        value={editForm.description}
                                        onChange={(e) =>
                                            setEditForm((prev) => ({
                                                ...prev,
                                                description: e.target.value,
                                            }))
                                        }
                                    />
                                </Form.Group>
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button
                            variant="secondary"
                            onClick={() => setEditingReq(null)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary">
                            Save Changes
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
