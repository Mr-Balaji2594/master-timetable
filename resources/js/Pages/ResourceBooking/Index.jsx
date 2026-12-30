import { Head, usePage, router } from "@inertiajs/react";
import {
    Card,
    Button,
    Form,
    Row,
    Col,
    Alert,
    Badge,
    Table,
    Modal,
} from "react-bootstrap";
import { useState, useMemo, useEffect } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import FlashAlert from "../../Components/FlashAlert";
import FormErrors from "../../Components/FormErrors";
import ActionGroup from "../../Components/ActionGroup";
import { showConfirmCustom, showError } from "../../Helpers/sweetAlert";
import { formatTime12 } from "../../Helpers/timeFormat";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const romanNumerals = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

const dayOptions = romanNumerals.slice(0, 6).map((r, i) => ({
    value: String(i + 1),
    label: r,
}));

const parseMins = (hhmm) => {
    const [h, m] = String(hhmm || "09:00").split(":").map(Number);
    return (isNaN(h) ? 9 : h) * 60 + (isNaN(m) ? 0 : m);
};

const fmtMins = (mins) =>
    `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

const buildPeriodSlots = (settings) => {
    const raw = String(settings?.period_timings || "").trim();
    if (raw) {
        const parsed = raw
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((part, idx) => {
                const [start, end] = part.split("-").map((t) => t.trim());
                if (!start || !end) return null;
                return { period: idx + 1, start, end };
            })
            .filter(Boolean);
        if (parsed.length > 0) return parsed;
    }

    const startM = parseMins(settings?.period_start_time || "09:00");
    const endM = parseMins(settings?.college_end_time || "14:00");
    const len = Math.max(15, Number(settings?.period_duration_minutes) || 60);
    const out = [];
    let cur = startM;
    let p = 1;
    while (cur + len <= endM && p <= 10) {
        out.push({ period: p, start: fmtMins(cur), end: fmtMins(cur + len) });
        cur += len;
        p++;
    }
    return out.length > 0
        ? out
        : [
              { period: 1, start: "09:00", end: "10:00" },
              { period: 2, start: "10:00", end: "11:00" },
              { period: 3, start: "11:00", end: "12:00" },
              { period: 4, start: "12:00", end: "13:00" },
              { period: 5, start: "13:00", end: "14:00" },
          ];
};

const localDateStr = (offsetDays = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const dateToDay = (dateStr) => {
    if (!dateStr || dateStr === "-") return "";
    const d = new Date(`${dateStr}T00:00:00`);
    const dow = d.getDay();
    return dow >= 1 && dow <= 6 ? String(dow) : "1";
};

const periodLabel = (p, pTo) => {
    const start = p ? romanNumerals[p - 1] : null;
    if (start && pTo) return `${start} – ${romanNumerals[pTo - 1]}`;
    return start || "-";
};

const typeMeta = {
    auditorium: { label: "Auditorium", icon: "building", bg: "#ede9fe", color: "#7c3aed" },
    smart_room: { label: "Smart Room", icon: "display", bg: "#dbeafe", color: "#2563eb" },
    handheld_projector: { label: "Handheld Projector", icon: "projector", bg: "#fce7f3", color: "#db2777" },
};

const statusMeta = {
    pending_approval: { bg: "warning", text: "dark", icon: "hourglass-split", label: "Pending Approval" },
    approved: { bg: "success", text: "white", icon: "check-circle", label: "Approved" },
    rejected: { bg: "danger", text: "white", icon: "x-circle", label: "Rejected" },
    cancelled: { bg: "secondary", text: "white", icon: "slash-circle", label: "Cancelled" },
    completed: { bg: "info", text: "dark", icon: "patch-check", label: "Completed" },
    expired: { bg: "dark", text: "white", icon: "clock-history", label: "Expired" },
};

const humanize = (s) =>
    (s || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const schema = z
    .object({
        resource_type: z.string().min(1, "Resource type is required"),
        resource_unit_ids: z
            .array(z.number())
            .min(1, "At least one resource unit must be selected"),
        day: z.string().min(1, "Day order is required"),
        period: z.string().min(1, "Period is required"),
        period_to: z.string().optional(),
        date: z.string().min(1, "Date is required"),
        end_date: z.string().optional(),
        purpose: z.string().min(1, "Purpose is required"),
        description: z.string().optional(),
    })
    .superRefine((data, ctx) => {
        if (data.period_to) {
            if (!data.period) {
                ctx.addIssue({
                    code: "custom",
                    message: "Start period is required",
                    path: ["period"],
                });
            } else if (Number(data.period_to) <= Number(data.period)) {
                ctx.addIssue({
                    code: "custom",
                    message: "End period must be after start period",
                    path: ["period_to"],
                });
            }
        }
    });

export default function ResourceBookingIndex() {
    const { props } = usePage();
    const { auth, settings } = props;
    const user = auth?.user;
    const resources = props.resources || [];
    const myRequests = props.myRequests || [];
    const academicDays = props.academicDays || {};
    const allowTodayBooking = Boolean(settings?.resource_booking_allow_today);
    const minBookingDate = localDateStr(allowTodayBooking ? 0 : 1);

    const periodSlots = useMemo(() => buildPeriodSlots(settings), [settings]);
    const periodOptions = useMemo(
        () =>
            periodSlots.map((s) => ({
                value: String(s.period),
                label: `${romanNumerals[s.period - 1] || s.period} (${formatTime12(s.start)} - ${formatTime12(s.end)})`,
            })),
        [periodSlots],
    );
    const periodToTime = (period) => {
        const found = periodSlots.find((s) => s.period === Number(period));
        return found || periodSlots[0] || { start: "09:00", end: "10:00" };
    };
    const timeToPeriod = (time, isEnd = false) => {
        if (!time) return "";
        const found = periodSlots.find((s) =>
            isEnd ? s.end === time : s.start === time,
        );
        return found ? String(found.period) : "";
    };

    const isAdmin =
        user?.role === "admin" ||
        user?.role === "principal";
    const isAdminOnly =
        user?.role === "admin" ||
        user?.role === "office_admin";
    const isHOD = user?.role === "hod";
    const isStaff = !isAdmin && !isHOD;
    const canSubmit = isHOD || isStaff || isAdmin;

    const [showModal, setShowModal] = useState(false);
    const [editingRequest, setEditingRequest] = useState(null);
    const [combinedPeriod, setCombinedPeriod] = useState(false);
    const [multiDate, setMultiDate] = useState(false);
    const [conflictAlert, setConflictAlert] = useState("");
    const [requestSearch, setRequestSearch] = useState("");
    const [requestStatus, setRequestStatus] = useState("");
    const [resourceTypeFilter, setResourceTypeFilter] = useState("");

    const {
        register,
        handleSubmit,
        reset,
        watch,
        setValue,
        setError,
        control,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: {
            resource_type: "",
            resource_unit_ids: [],
            day: "",
            period: "",
            period_to: "",
            date: "",
            end_date: "",
            purpose: "",
            description: "",
        },
    });

    const watchResourceType = watch("resource_type");
    const watchDate = watch("date");
    const watchEndDate = watch("end_date");
    const watchDay = watch("day");
    const watchPeriod = watch("period");
    const watchPeriodTo = watch("period_to");
    const watchUnitIds = watch("resource_unit_ids");

    const workingDates = useMemo(
        () => Object.keys(academicDays || {}).sort(),
        [academicDays],
    );
    const hasAcademicCalendar = workingDates.length > 0;
    const isSelectedDateWorkingDay = !watchDate || !hasAcademicCalendar
        ? true
        : Boolean(academicDays?.[watchDate]);
    const selectedDayLabel = watchDay
        ? dayOptions.find((d) => String(d.value) === String(watchDay))?.label || `Day ${watchDay}`
        : "";

    const periodToOptions = periodOptions.filter(
        (o) => Number(o.value) > (Number(watchPeriod) || 0),
    );

    const resourceTypeOptions = useMemo(() => {
        const seen = new Set();
        return resources
            .filter((r) => {
                if (seen.has(r.resource_type)) return false;
                seen.add(r.resource_type);
                return true;
            })
            .map((r) => ({
                value: r.resource_type,
                label: typeMeta[r.resource_type]?.label || humanize(r.resource_type),
            }));
    }, [resources]);

    const availableUnits = useMemo(() => {
        if (!watchResourceType) return [];
        return resources
            .filter((r) => r.resource_type === watchResourceType && r.is_active)
            .flatMap((r) => r.units);
    }, [watchResourceType, resources]);

    useEffect(() => {
        if (!watchDate) {
            setValue("day", "", { shouldValidate: false });
            return;
        }
        const dayOrder = academicDays?.[watchDate];
        if (dayOrder) {
            setValue("day", String(dayOrder), { shouldValidate: true });
        } else {
            setValue("day", "", { shouldValidate: true });
        }
    }, [watchDate, academicDays, setValue]);

    useEffect(() => {
        if (watchPeriod) {
            const startPeriod = Number(watchPeriod);
            const endPeriod = watchPeriodTo ? Number(watchPeriodTo) : startPeriod;
            const startTime = periodToTime(startPeriod).start;
            const endTime = periodToTime(endPeriod).end;
            setValue("start_time", startTime);
            setValue("end_time", endTime);
        }
    }, [watchPeriod, watchPeriodTo, setValue]);

    const toggleCombined = (checked) => {
        setCombinedPeriod(checked);
        if (checked) {
            const nextPeriod = (Number(watchPeriod) || 0) + 1;
            const maxPeriod = periodOptions.length || 6;
            if (nextPeriod <= maxPeriod) {
                setValue("period_to", String(nextPeriod), { shouldValidate: true });
            }
        } else {
            setValue("period_to", "", { shouldValidate: true });
        }
    };

    const openModal = (presetType = "") => {
        const nextWorking =
            workingDates.find((d) => d >= minBookingDate) || minBookingDate;
        const autoDay = academicDays?.[nextWorking] ? String(academicDays[nextWorking]) : "";
        setEditingRequest(null);
        setConflictAlert("");
        reset({
            resource_type: typeof presetType === "string" ? presetType : "",
            resource_unit_ids: [],
            day: autoDay ? String(autoDay) : "",
            period: "1",
            period_to: "",
            date: nextWorking,
            purpose: "",
            description: "",
        });
        setCombinedPeriod(false);
        setMultiDate(false);
        setShowModal(true);
    };

    const openEdit = (req) => {
        const pStart = timeToPeriod(req.start_time, false) || "1";
        const pEnd = timeToPeriod(req.end_time, true);
        const isCombined = Boolean(pEnd && pEnd !== pStart);
        setEditingRequest(req);
        setConflictAlert("");
        reset({
            resource_type: req.resource_type || "",
            resource_unit_ids: (req.resource_unit_ids || []).map(Number),
            day: academicDays?.[req.date] ? String(academicDays[req.date]) : "",
            period: pStart,
            period_to: isCombined ? pEnd : "",
            date: req.date && req.date !== "-" ? req.date : "",
            purpose: req.purpose || "",
            description: req.description || "",
        });
        setCombinedPeriod(isCombined);
        setMultiDate(false);
        setShowModal(true);
    };

    const closeModal = () => {
        setShowModal(false);
        setEditingRequest(null);
        reset();
    };

    const onSubmit = (data) => {
        const startPeriod = Number(data.period);
        const endPeriod = data.period_to ? Number(data.period_to) : startPeriod;
        const startTime = periodToTime(startPeriod).start;
        const endTime = periodToTime(endPeriod).end;
        const payload = {
            ...data,
            end_date: !editingRequest && multiDate && data.end_date ? data.end_date : null,
            start_time: startTime,
            end_time: endTime,
            resource_unit_ids: data.resource_unit_ids.map(Number),
        };
        const onSuccess = () => {
            setConflictAlert("");
            closeModal();
        };
        const onError = (serverErrors) => {
            const firstMsg = Object.values(serverErrors || {}).flat()[0];
            if (firstMsg) {
                setConflictAlert(firstMsg);
                showError(firstMsg);
            }
            Object.entries(serverErrors || {}).forEach(([k, msgs]) => {
                setError(k, {
                    message: Array.isArray(msgs) ? msgs[0] : msgs,
                });
            });
        };

        setConflictAlert("");
        if (editingRequest) {
            router.put(
                `/resource-booking/${editingRequest.uuid || editingRequest.id}`,
                payload,
                { onSuccess, onError, preserveState: true, preserveScroll: true },
            );
        } else {
            router.post("/resource-booking", payload, {
                onSuccess,
                onError,
                preserveState: true,
                preserveScroll: true,
            });
        }
    };

    const toggleUnit = (unitId) => {
        const current = watch("resource_unit_ids") || [];
        const numId = Number(unitId);

        if (current.includes(numId)) {
            setValue(
                "resource_unit_ids",
                current.filter((id) => id !== numId),
                { shouldValidate: true },
            );
        } else {
            if (watchResourceType === "handheld_projector") {
                setValue("resource_unit_ids", [numId], { shouldValidate: true });
            } else {
                setValue("resource_unit_ids", [...current, numId], {
                    shouldValidate: true,
                });
            }
        }
    };

    const handleCancel = async (reqKey) => {
        const result = await showConfirmCustom({
            title: "Cancel Booking Request?",
            text: "Are you sure you want to cancel this booking request?",
            icon: "warning",
            confirmText: "Yes, cancel it!",
            confirmColor: "#dc3545",
        });
        if (result.isConfirmed) {
            router.post(`/resource-booking/${reqKey}/cancel`, {}, { preserveScroll: true });
        }
    };

    const handleDelete = async (reqKey) => {
        const result = await showConfirmCustom({
            title: "Delete Booking Request?",
            text: "This booking request will be permanently deleted.",
            icon: "warning",
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (result.isConfirmed) {
            router.delete(`/resource-booking/${reqKey}`, { preserveScroll: true });
        }
    };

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

    const formatDate = (date) => {
        if (!date || date === "-") return "-";
        try {
            const d = new Date(date);
            if (isNaN(d.getTime())) return date;
            return d.toLocaleDateString("en-US", {
                weekday: "short",
                year: "numeric",
                month: "short",
                day: "numeric",
            });
        } catch {
            return date;
        }
    };

    const filteredResources = useMemo(() => {
        if (!resourceTypeFilter) return resources;
        return resources.filter((r) => r.resource_type === resourceTypeFilter);
    }, [resources, resourceTypeFilter]);

    const filteredRequests = useMemo(() => {
        const q = requestSearch.trim().toLowerCase();
        return myRequests.filter((req) => {
            if (requestStatus === "rejected_cancelled") {
                if (!["rejected", "cancelled"].includes(req.status)) return false;
            } else if (requestStatus && req.status !== requestStatus) {
                return false;
            }
            if (q) {
                const hay = `${req.request_number || ""} ${req.purpose || ""} ${req.resources || ""}`.toLowerCase();
                return hay.includes(q);
            }
            return true;
        });
    }, [myRequests, requestSearch, requestStatus]);

    const totalUnits = resources.reduce(
        (sum, r) => sum + (r.units?.length || 0),
        0,
    );
    const availableUnitsCount = resources.reduce(
        (sum, r) =>
            sum + (r.units?.filter((u) => u.status === "available").length || 0),
        0,
    );
    const pendingRequests = myRequests.filter(
        (r) => r.status === "pending_approval",
    ).length;
    const approvedRequests = myRequests.filter(
        (r) => r.status === "approved",
    ).length;
    const completedRequests = myRequests.filter(
        (r) => r.status === "completed",
    ).length;
    const rejectedCancelledRequests = myRequests.filter((r) =>
        ["rejected", "cancelled"].includes(r.status),
    ).length;

    const kpiCards = [
        {
            label: "Total Requests",
            filterValue: "",
            value: myRequests.length,
            icon: "journal-text",
            bg: "#ede9fe",
            color: "#7c3aed",
            sub: `${resources.length} campus resources`,
        },
        {
            label: "Pending",
            filterValue: "pending_approval",
            value: pendingRequests,
            icon: "hourglass-split",
            bg: "#fef3c7",
            color: "#d97706",
            sub: "Awaiting review",
        },
        {
            label: "Approved",
            filterValue: "approved",
            value: approvedRequests,
            icon: "check2-circle",
            bg: "#d1fae5",
            color: "#059669",
            sub: "Confirmed bookings",
        },
        {
            label: "Completed",
            filterValue: "completed",
            value: completedRequests,
            icon: "patch-check",
            bg: "#cffafe",
            color: "#0891b2",
            sub: `${availableUnitsCount}/${totalUnits} units free`,
        },
        {
            label: "Rejected / Cancelled",
            filterValue: "rejected_cancelled",
            value: rejectedCancelledRequests,
            icon: "x-octagon",
            bg: "#fee2e2",
            color: "#dc2626",
            sub: "Closed requests",
        },
    ];

    const statusFilterPills = [
        { value: "", label: "All", count: myRequests.length },
        { value: "pending_approval", label: "Pending", count: pendingRequests },
        { value: "approved", label: "Approved", count: approvedRequests },
        { value: "completed", label: "Completed", count: completedRequests },
        {
            value: "rejected",
            label: "Rejected",
            count: myRequests.filter((r) => r.status === "rejected").length,
        },
        {
            value: "cancelled",
            label: "Cancelled",
            count: myRequests.filter((r) => r.status === "cancelled").length,
        },
        {
            value: "expired",
            label: "Expired",
            count: myRequests.filter((r) => r.status === "expired").length,
        },
    ];

    const hasRequestFilters = Boolean(requestSearch || requestStatus);

    return (
        <AuthenticatedLayout>
            <Head title="Resource Booking - Master Timetable" />

            <FlashAlert message={props.flash?.success} />
            <FlashAlert message={props.flash?.error} variant="danger" />

            {/* Page Header */}
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
                <div>
                    <h4 className="mb-1 fw-bold">
                        <i className="bi bi-calendar2-check text-primary me-2"></i>
                        Campus Resource Booking
                    </h4>
                    <p className="text-muted mb-0">
                        Browse available auditoriums, smart rooms, and projectors, submit booking requests, and track approvals.
                    </p>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    {isAdmin && (
                        <Button
                            variant="outline-secondary"
                            onClick={() => router.get("/resource-booking/admin")}
                        >
                            <i className="bi bi-shield-check me-1"></i>
                            Manage All Requests
                        </Button>
                    )}
                    {canSubmit && (
                        <Button variant="primary" onClick={() => openModal()}>
                            <i className="bi bi-plus-lg me-1"></i>
                            New Booking Request
                        </Button>
                    )}
                </div>
            </div>

            {/* Process Flow Banner */}
            <Card className="mb-4 border-0 bg-light">
                <Card.Body className="py-3">
                    <Row className="g-3 align-items-center text-center text-md-start">
                        <Col md={3}>
                            <div className="d-flex align-items-center justify-content-center justify-content-md-start gap-2">
                                <Badge bg="primary" pill>1</Badge>
                                <div className="small">
                                    <div className="fw-semibold">Select Resource</div>
                                    <div className="text-muted">Pick room or projector unit</div>
                                </div>
                            </div>
                        </Col>
                        <Col md={3}>
                            <div className="d-flex align-items-center justify-content-center justify-content-md-start gap-2">
                                <Badge bg="primary" pill>2</Badge>
                                <div className="small">
                                    <div className="fw-semibold">Date &amp; Period</div>
                                    <div className="text-muted">Single or combined periods</div>
                                </div>
                            </div>
                        </Col>
                        <Col md={3}>
                            <div className="d-flex align-items-center justify-content-center justify-content-md-start gap-2">
                                <Badge bg="warning" text="dark" pill>3</Badge>
                                <div className="small">
                                    <div className="fw-semibold">Admin Review</div>
                                    <div className="text-muted">Conflict &amp; schedule check</div>
                                </div>
                            </div>
                        </Col>
                        <Col md={3}>
                            <div className="d-flex align-items-center justify-content-center justify-content-md-start gap-2">
                                <Badge bg="success" pill>4</Badge>
                                <div className="small">
                                    <div className="fw-semibold">Confirmed</div>
                                    <div className="text-muted">Ready for scheduled slot</div>
                                </div>
                            </div>
                        </Col>
                    </Row>
                </Card.Body>
            </Card>

            {/* Clickable KPI Summary Cards */}
            <Row className="g-3 mb-4">
                {kpiCards.map((s) => {
                    const isActive =
                        s.filterValue !== ""
                            ? requestStatus === s.filterValue
                            : requestStatus === "";
                    return (
                        <Col xs={6} md={4} lg key={s.label}>
                            <Card
                                className={`stat-card text-center h-100 ${isActive && s.filterValue ? "border-primary" : ""}`}
                                style={{
                                    cursor: "pointer",
                                    outline:
                                        isActive && s.filterValue
                                            ? "2px solid #4f46e5"
                                            : undefined,
                                }}
                                onClick={() =>
                                    setRequestStatus((prev) =>
                                        prev === s.filterValue ? "" : s.filterValue,
                                    )
                                }
                                title={`Filter my requests: ${s.label}`}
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

            {/* Available Resources */}
            <Card className="mb-4">
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div className="d-flex align-items-center gap-2">
                            <h5 className="mb-0">
                                <i className="bi bi-building me-2 text-muted"></i>
                                Campus Resources
                            </h5>
                            <Badge bg="light" text="dark" className="border fw-normal">
                                {availableUnitsCount}/{totalUnits} units available
                            </Badge>
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            {resourceTypeOptions.length > 0 && (
                                <div className="d-flex flex-wrap gap-1">
                                    <Button
                                        size="sm"
                                        variant={resourceTypeFilter === "" ? "primary" : "outline-secondary"}
                                        onClick={() => setResourceTypeFilter("")}
                                    >
                                        All Types
                                    </Button>
                                    {resourceTypeOptions.map((opt) => (
                                        <Button
                                            key={opt.value}
                                            size="sm"
                                            variant={
                                                resourceTypeFilter === opt.value
                                                    ? "primary"
                                                    : "outline-secondary"
                                            }
                                            onClick={() =>
                                                setResourceTypeFilter((prev) =>
                                                    prev === opt.value ? "" : opt.value,
                                                )
                                            }
                                        >
                                            {opt.label}
                                        </Button>
                                    ))}
                                </div>
                            )}
                            {canSubmit && (
                                <Button size="sm" onClick={() => openModal(resourceTypeFilter)}>
                                    <i className="bi bi-plus-lg me-1"></i>New Booking
                                </Button>
                            )}
                        </div>
                    </div>

                    {filteredResources.length > 0 ? (
                        <Table responsive hover className="align-middle mb-0">
                            <thead>
                                <tr>
                                    <th>Resource</th>
                                    <th>Type</th>
                                    <th>Total Units</th>
                                    <th>Available</th>
                                    <th>Status</th>
                                    {canSubmit && <th>Action</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {filteredResources.map((resource) => {
                                    const availableCount = resource.units.filter(
                                        (u) => u.status === "available",
                                    ).length;
                                    const meta =
                                        typeMeta[resource.resource_type] || {};
                                    return (
                                        <tr key={resource.id}>
                                            <td>
                                                <div className="d-flex align-items-center gap-2">
                                                    <span
                                                        className="d-inline-flex align-items-center justify-content-center rounded"
                                                        style={{
                                                            width: "34px",
                                                            height: "34px",
                                                            background: meta.bg || "#f1f5f9",
                                                            color: meta.color || "#475569",
                                                            fontSize: "15px",
                                                        }}
                                                    >
                                                        <i
                                                            className={`bi bi-${meta.icon || "box-seam"}`}
                                                        ></i>
                                                    </span>
                                                    <div>
                                                        <strong>{resource.name}</strong>
                                                    </div>
                                                </div>
                                            </td>
                                            <td>
                                                <Badge
                                                    bg="light"
                                                    text="dark"
                                                    className="border fw-normal"
                                                >
                                                    {meta.label || humanize(resource.resource_type)}
                                                </Badge>
                                            </td>
                                            <td>{resource.quantity}</td>
                                            <td>
                                                <Badge
                                                    bg={availableCount > 0 ? "success" : "secondary"}
                                                    pill
                                                >
                                                    {availableCount} / {resource.quantity}
                                                </Badge>
                                            </td>
                                            <td>
                                                {resource.is_active ? (
                                                    <Badge bg="success">
                                                        <i className="bi bi-check-circle me-1"></i>
                                                        Active
                                                    </Badge>
                                                ) : (
                                                    <Badge bg="danger">
                                                        <i className="bi bi-slash-circle me-1"></i>
                                                        Inactive
                                                    </Badge>
                                                )}
                                            </td>
                                            {canSubmit && (
                                                <td>
                                                    <Button
                                                        size="sm"
                                                        variant="outline-primary"
                                                        disabled={!resource.is_active || availableCount === 0}
                                                        onClick={() => openModal(resource.resource_type)}
                                                    >
                                                        <i className="bi bi-calendar-plus me-1"></i>
                                                        Book
                                                    </Button>
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </Table>
                    ) : (
                        <Alert variant="info" className="mb-0">
                            {resourceTypeFilter
                                ? "No resources match the selected type filter."
                                : "No resources found. Contact the administrator to add campus resources."}
                        </Alert>
                    )}
                </Card.Body>
            </Card>

            {/* Booking Request Modal */}
            <Modal show={showModal} onHide={closeModal} size="lg">
                <Modal.Header closeButton>
                    <Modal.Title>
                        <i className="bi bi-calendar-plus me-2"></i>
                        {editingRequest
                            ? `Edit Booking Request (${editingRequest.request_number})`
                            : "New Booking Request"}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={handleSubmit(onSubmit)}>
                    <Modal.Body>
                        {conflictAlert && (
                            <Alert
                                variant="danger"
                                dismissible
                                onClose={() => setConflictAlert("")}
                            >
                                <i className="bi bi-exclamation-triangle-fill me-2"></i>
                                {conflictAlert}
                            </Alert>
                        )}
                        <FormErrors errors={errors} />
                        <Row>
                            <Col md={6}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Resource Type *</Form.Label>
                                    <Form.Select
                                        {...register("resource_type")}
                                        isInvalid={!!errors.resource_type}
                                    >
                                        <option value="">
                                            Select resource type
                                        </option>
                                        {resourceTypeOptions.map((opt) => (
                                            <option
                                                key={opt.value}
                                                value={opt.value}
                                            >
                                                {opt.label}
                                            </option>
                                        ))}
                                    </Form.Select>
                                    <Form.Control.Feedback type="invalid">
                                        {errors.resource_type?.message}
                                    </Form.Control.Feedback>
                                </Form.Group>
                            </Col>
                            <Col md={6}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Select Units *</Form.Label>
                                    {watchResourceType === "handheld_projector" && (
                                        <div className="text-muted small mb-1">
                                            <i className="bi bi-info-circle me-1"></i>
                                            You can select only 1 projector per booking.
                                        </div>
                                    )}
                                    {availableUnits.length > 0 ? (
                                        <div
                                            className="d-flex flex-wrap gap-2 border rounded p-2"
                                            style={{ minHeight: "38px", backgroundColor: "#f8f9fa" }}
                                        >
                                            {availableUnits.map((unit) => {
                                                const isAvailable = unit.status === "available";
                                                const isSelected = watchUnitIds?.includes(unit.id);
                                                const bgColor = isSelected
                                                    ? "#4f46e5"
                                                    : isAvailable
                                                        ? "#16a34a"
                                                        : "#94a3b8";
                                                return (
                                                    <Badge
                                                        key={unit.id}
                                                        style={{
                                                            cursor: isAvailable ? "pointer" : "not-allowed",
                                                            fontSize: "0.85rem",
                                                            padding: "6px 10px",
                                                            backgroundColor: bgColor,
                                                            color: "#fff",
                                                            opacity: isAvailable ? 1 : 0.6,
                                                        }}
                                                        onClick={() =>
                                                            isAvailable && toggleUnit(unit.id)
                                                        }
                                                        title={
                                                            isAvailable
                                                                ? "Available - click to select"
                                                                : `Status: ${unit.status}`
                                                        }
                                                    >
                                                        <i
                                                            className={`bi bi-${isSelected ? "check-square" : isAvailable ? "square" : "lock"} me-1`}
                                                        ></i>
                                                        {unit.unit_number}
                                                        {!isAvailable && (
                                                            <span className="ms-1 small">
                                                                ({unit.status})
                                                            </span>
                                                        )}
                                                    </Badge>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div
                                            className="border rounded p-2 text-muted"
                                            style={{ minHeight: "38px" }}
                                        >
                                            {watchResourceType
                                                ? "No units available for selected type"
                                                : "Select a resource type first"}
                                        </div>
                                    )}
                                    {errors.resource_unit_ids && (
                                        <div className="text-danger small mt-1">
                                            {errors.resource_unit_ids?.message}
                                        </div>
                                    )}
                                </Form.Group>
                            </Col>
                        </Row>

                        {!editingRequest && (
                            <Form.Group className="mb-2">
                                <Form.Check
                                    type="switch"
                                    id="multi-date-toggle"
                                    label="Book multiple dates (date range)"
                                    checked={multiDate}
                                    onChange={(e) => {
                                        const checked = e.target.checked;
                                        setMultiDate(checked);
                                        if (!checked) setValue("end_date", "", { shouldValidate: false });
                                    }}
                                />
                            </Form.Group>
                        )}
                        <Row>
                            <Col md={multiDate && !editingRequest ? 6 : 4}>
                                <Form.Group className="mb-3">
                                    <Form.Label>{multiDate && !editingRequest ? "From Date *" : "Date *"}</Form.Label>
                                    <Form.Control
                                        type="date"
                                        {...register("date")}
                                        isInvalid={!!errors.date || (!!watchDate && !isSelectedDateWorkingDay)}
                                        min={minBookingDate}
                                        max={hasAcademicCalendar ? workingDates[workingDates.length - 1] : undefined}
                                    />
                                    <Form.Control.Feedback type="invalid">
                                        {errors.date?.message ||
                                            "Selected date is not a working day in the Academic Calendar."}
                                    </Form.Control.Feedback>
                                    {hasAcademicCalendar && (
                                        <Form.Text className="text-muted">
                                            From Academic Calendar
                                        </Form.Text>
                                    )}
                                </Form.Group>
                            </Col>
                            {multiDate && !editingRequest && (
                                <Col md={6}>
                                    <Form.Group className="mb-3">
                                        <Form.Label>To Date *</Form.Label>
                                        <Form.Control
                                            type="date"
                                            {...register("end_date")}
                                            isInvalid={!!errors.end_date}
                                            min={watchDate || minBookingDate}
                                            max={hasAcademicCalendar ? workingDates[workingDates.length - 1] : undefined}
                                        />
                                        <Form.Control.Feedback type="invalid">
                                            {errors.end_date?.message}
                                        </Form.Control.Feedback>
                                        {watchDate && watchEndDate && watchEndDate >= watchDate && (
                                            <Form.Text className="text-muted">
                                                {(() => {
                                                    let count = 0;
                                                    if (hasAcademicCalendar) {
                                                        count = workingDates.filter((d) => d >= watchDate && d <= watchEndDate).length;
                                                    } else {
                                                        const cur = new Date(`${watchDate}T00:00:00`);
                                                        const end = new Date(`${watchEndDate}T00:00:00`);
                                                        while (cur <= end) {
                                                            if (cur.getDay() !== 0) count++;
                                                            cur.setDate(cur.getDate() + 1);
                                                        }
                                                    }
                                                    return `${count} working day(s) in range (max 31 days)`;
                                                })()}
                                            </Form.Text>
                                        )}
                                    </Form.Group>
                                </Col>
                            )}
                            <Col md={multiDate && !editingRequest ? 6 : 4}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Day Order *</Form.Label>
                                    <input type="hidden" {...register("day")} />
                                    <Form.Control
                                        type="text"
                                        readOnly
                                        value={selectedDayLabel}
                                        placeholder={watchDate ? "Holiday / Not in Calendar" : "Select a date first"}
                                        isInvalid={!!errors.day}
                                        className="bg-light"
                                    />
                                    <Form.Control.Feedback type="invalid">
                                        {errors.day?.message}
                                    </Form.Control.Feedback>
                                    <Form.Text className="text-muted">
                                        Auto-filled from Academic Calendar
                                    </Form.Text>
                                </Form.Group>
                            </Col>
                            <Col md={multiDate && !editingRequest ? 6 : 4}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Period *</Form.Label>
                                    <Form.Select
                                        {...register("period")}
                                        isInvalid={!!errors.period}
                                    >
                                        <option value="">Select period</option>
                                        {periodOptions.map((p) => (
                                            <option
                                                key={p.value}
                                                value={p.value}
                                            >
                                                {p.label}
                                            </option>
                                        ))}
                                    </Form.Select>
                                    <Form.Control.Feedback type="invalid">
                                        {errors.period?.message}
                                    </Form.Control.Feedback>
                                </Form.Group>
                            </Col>
                        </Row>

                        <div className="mb-3">
                            <Form.Check
                                type="switch"
                                id="combined_period"
                                label="Combined Periods (e.g. labs, practicals — spans two consecutive periods)"
                                checked={combinedPeriod}
                                onChange={(e) => toggleCombined(e.target.checked)}
                            />
                        </div>

                        {combinedPeriod && (
                            <Row>
                                <Col md={4}>
                                    <Form.Group className="mb-3">
                                        <Form.Label>Period To *</Form.Label>
                                        <Form.Select
                                            {...register("period_to")}
                                            isInvalid={!!errors.period_to}
                                        >
                                            <option value="">Select end period</option>
                                            {periodToOptions.map((p) => (
                                                <option
                                                    key={p.value}
                                                    value={p.value}
                                                >
                                                    {p.label}
                                                </option>
                                            ))}
                                        </Form.Select>
                                        <Form.Control.Feedback type="invalid">
                                            {errors.period_to?.message}
                                        </Form.Control.Feedback>
                                    </Form.Group>
                                </Col>
                            </Row>
                        )}

                        {watchPeriod && (
                            <Alert variant="info" className="mb-3 py-2">
                                <i className="bi bi-clock me-1"></i>
                                Time:{" "}
                                <strong>
                                    {formatTime12(periodToTime(Number(watchPeriod)).start)} -{" "}
                                    {formatTime12(periodToTime(watchPeriodTo ? Number(watchPeriodTo) : Number(watchPeriod)).end)}
                                </strong>
                                {" "}
                                <span className="text-muted">
                                    ({periodLabel(Number(watchPeriod), watchPeriodTo ? Number(watchPeriodTo) : null)})
                                </span>
                            </Alert>
                        )}

                        <Row>
                            <Col md={6}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Purpose *</Form.Label>
                                    <Form.Control
                                        {...register("purpose")}
                                        isInvalid={!!errors.purpose}
                                        placeholder="e.g. Annual Day Celebration"
                                    />
                                    <Form.Control.Feedback type="invalid">
                                        {errors.purpose?.message}
                                    </Form.Control.Feedback>
                                </Form.Group>
                            </Col>
                            <Col md={6}>
                                <Form.Group className="mb-3">
                                    <Form.Label>
                                        Description / Remarks
                                    </Form.Label>
                                    <Form.Control
                                        {...register("description")}
                                        placeholder="Optional description"
                                    />
                                </Form.Group>
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={closeModal}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary">
                            <i className="bi bi-send me-1"></i>
                            {editingRequest
                                ? "Update Booking Request"
                                : "Submit Booking Request"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            {/* My Requests */}
            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div className="d-flex align-items-center gap-2">
                            <h5 className="mb-0">
                                <i className="bi bi-journal-text me-2 text-muted"></i>
                                My Booking Requests
                            </h5>
                            <Badge bg="light" text="dark" className="border fw-normal">
                                {filteredRequests.length}
                            </Badge>
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <Form.Control
                                size="sm"
                                type="text"
                                placeholder="Search request #, purpose..."
                                value={requestSearch}
                                onChange={(e) => setRequestSearch(e.target.value)}
                                style={{ width: 220 }}
                            />
                            <Form.Select
                                size="sm"
                                value={requestStatus}
                                onChange={(e) => setRequestStatus(e.target.value)}
                                style={{ width: "auto" }}
                            >
                                <option value="">All Status</option>
                                <option value="pending_approval">Pending</option>
                                <option value="approved">Approved</option>
                                <option value="completed">Completed</option>
                                <option value="rejected">Rejected</option>
                                <option value="cancelled">Cancelled</option>
                                <option value="expired">Expired</option>
                                <option value="rejected_cancelled">Rejected / Cancelled</option>
                            </Form.Select>
                            {hasRequestFilters && (
                                <Button
                                    size="sm"
                                    variant="outline-secondary"
                                    onClick={() => {
                                        setRequestSearch("");
                                        setRequestStatus("");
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
                            const active = requestStatus === pill.value;
                            return (
                                <Button
                                    key={pill.value || "all"}
                                    size="sm"
                                    variant={active ? "primary" : "outline-secondary"}
                                    className="d-inline-flex align-items-center gap-1"
                                    onClick={() =>
                                        setRequestStatus((prev) =>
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
                                    <th>Date &amp; Time</th>
                                    <th>Resources</th>
                                    <th>Purpose</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredRequests.map((req) => {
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
                                                <div className="small fw-semibold">
                                                    <i className="bi bi-calendar3 me-1 text-muted"></i>
                                                    {formatDate(req.date)}
                                                    {req.end_date && req.end_date !== req.date && (
                                                        <> → {formatDate(req.end_date)}</>
                                                    )}
                                                </div>
                                                <div className="small text-muted">
                                                    <i className="bi bi-clock me-1"></i>
                                                    {req.time || "-"}
                                                </div>
                                            </td>
                                            <td>
                                                <Badge
                                                    bg="light"
                                                    text="dark"
                                                    className="border fw-normal"
                                                >
                                                    <i className="bi bi-hdd-stack me-1 text-primary"></i>
                                                    {req.resources || "-"}
                                                </Badge>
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
                                                <ActionGroup
                                                    actions={[
                                                        {
                                                            key: "view",
                                                            label: "View Details",
                                                            icon: "bi-eye",
                                                            variant: "outline-primary",
                                                            onClick: () =>
                                                                router.get(
                                                                    `/resource-booking/${req.uuid || req.id}`,
                                                                ),
                                                        },
                                                        req.status === "pending_approval" && {
                                                            key: "edit",
                                                            label: "Edit Request",
                                                            icon: "bi-pencil-square",
                                                            variant: "outline-secondary",
                                                            onClick: () => openEdit(req),
                                                        },
                                                        req.status === "pending_approval" && {
                                                            key: "cancel",
                                                            label: "Cancel Request",
                                                            icon: "bi-x-circle",
                                                            variant: "outline-warning",
                                                            onClick: () =>
                                                                handleCancel(req.uuid || req.id),
                                                        },
                                                        (req.status === "pending_approval" ||
                                                            (isAdminOnly &&
                                                                ["cancelled", "expired"].includes(
                                                                    req.status,
                                                                ))) && {
                                                            key: "delete",
                                                            label: "Delete Request",
                                                            icon: "bi-trash",
                                                            variant: "outline-danger",
                                                            onClick: () =>
                                                                handleDelete(req.uuid || req.id),
                                                        },
                                                    ]}
                                                    maxVisible={2}
                                                />
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </Table>
                    ) : (
                        <Alert variant="info" className="mb-0">
                            {hasRequestFilters
                                ? "No booking requests match the current filters."
                                : 'No booking requests found. Click "New Booking Request" to submit one.'}
                        </Alert>
                    )}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
