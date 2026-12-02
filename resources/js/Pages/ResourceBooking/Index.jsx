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
import { showConfirmCustom, showError } from "../../Helpers/sweetAlert";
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

    const periodSlots = useMemo(() => buildPeriodSlots(settings), [settings]);
    const periodOptions = useMemo(
        () =>
            periodSlots.map((s) => ({
                value: String(s.period),
                label: `${romanNumerals[s.period - 1] || s.period} (${s.start} - ${s.end})`,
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
        user?.role === "super_admin" ||
        user?.role === "principal";
    const isHOD = user?.role === "hod";
    const isStaff = user?.role === "staff";
    const canSubmit = isHOD || isStaff || isAdmin;

    const [showModal, setShowModal] = useState(false);
    const [editingRequest, setEditingRequest] = useState(null);
    const [combinedPeriod, setCombinedPeriod] = useState(false);
    const [conflictAlert, setConflictAlert] = useState("");
    const [requestSearch, setRequestSearch] = useState("");
    const [requestStatus, setRequestStatus] = useState("");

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
            purpose: "",
            description: "",
        },
    });

    const watchResourceType = watch("resource_type");
    const watchDate = watch("date");
    const watchPeriod = watch("period");
    const watchPeriodTo = watch("period_to");
    const watchUnitIds = watch("resource_unit_ids");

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
        if (!watchDate) return;
        const dayOrder = academicDays?.[watchDate] ?? dateToDay(watchDate);
        if (dayOrder) {
            setValue("day", String(dayOrder), { shouldValidate: true });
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
            if (nextPeriod <= 5) {
                setValue("period_to", String(nextPeriod), { shouldValidate: true });
            }
        } else {
            setValue("period_to", "", { shouldValidate: true });
        }
    };

    const openModal = (presetType = "") => {
        const tomorrow = localDateStr(1);
        const nextWorking =
            Object.keys(academicDays)
                .sort()
                .find((d) => d >= tomorrow) || tomorrow;
        const autoDay = academicDays?.[nextWorking] ?? dateToDay(nextWorking);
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
            day: dateToDay(req.date),
            period: pStart,
            period_to: isCombined ? pEnd : "",
            date: req.date && req.date !== "-" ? req.date : "",
            purpose: req.purpose || "",
            description: req.description || "",
        });
        setCombinedPeriod(isCombined);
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
                { onSuccess, onError, preserveState: true },
            );
        } else {
            router.post("/resource-booking", payload, {
                onSuccess,
                onError,
                preserveState: true,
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
            router.post(`/resource-booking/${reqKey}/cancel`);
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
            router.delete(`/resource-booking/${reqKey}`);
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

    const filteredRequests = useMemo(() => {
        const q = requestSearch.trim().toLowerCase();
        return myRequests.filter((req) => {
            if (requestStatus && req.status !== requestStatus) return false;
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
    const activeResources = resources.filter((r) => r.is_active).length;
    const pendingRequests = myRequests.filter(
        (r) => r.status === "pending_approval",
    ).length;

    const stats = [
        {
            label: "Campus Resources",
            value: resources.length,
            icon: "building",
            bg: "#ede9fe",
            color: "#7c3aed",
        },
        {
            label: "Total Units",
            value: totalUnits,
            icon: "grid-3x3-gap",
            bg: "#dbeafe",
            color: "#2563eb",
        },
        {
            label: "Units Available",
            value: availableUnitsCount,
            icon: "check2-circle",
            bg: "#d1fae5",
            color: "#059669",
        },
        {
            label: "My Requests",
            value: myRequests.length,
            icon: "journal-text",
            bg: "#fef3c7",
            color: "#d97706",
            sub:
                pendingRequests > 0
                    ? `${pendingRequests} pending approval`
                    : "None pending",
        },
    ];

    return (
        <AuthenticatedLayout>
            <Head title="Resource Booking - Master Timetable" />

            <FlashAlert />

            {/* Summary Stats */}
            <Row className="mb-4">
                {stats.map((s) => (
                    <Col md={3} key={s.label}>
                        <Card className="stat-card text-center mb-3 mb-md-0">
                            <Card.Body>
                                <div
                                    className="stat-icon"
                                    style={{ background: s.bg, color: s.color }}
                                >
                                    <i className={`bi bi-${s.icon}`}></i>
                                </div>
                                <div className="stat-value">{s.value}</div>
                                <div className="stat-label">{s.label}</div>
                                {s.sub && (
                                    <small className="text-muted">{s.sub}</small>
                                )}
                            </Card.Body>
                        </Card>
                    </Col>
                ))}
            </Row>

            {/* Available Resources */}
            <Card className="mb-4">
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h5 className="mb-0">
                            <i className="bi bi-building me-2 text-muted"></i>
                            Campus Resources
                        </h5>
                        {canSubmit && (
                            <Button onClick={() => openModal()}>
                                <i className="bi bi-plus-lg me-1"></i>New
                                Booking Request
                            </Button>
                        )}
                    </div>

                    {resources.length > 0 ? (
                        <Table responsive hover>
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
                                {resources.map((resource) => {
                                    const availableCount = resource.units.filter(
                                        (u) => u.status === "available",
                                    ).length;
                                    const meta =
                                        typeMeta[resource.resource_type] ||
                                        humanize(resource.resource_type);
                                    return (
                                        <tr key={resource.id}>
                                            <td>
                                                <div className="d-flex align-items-center gap-2">
                                                    <span
                                                        className="d-inline-flex align-items-center justify-content-center rounded"
                                                        style={{
                                                            width: "32px",
                                                            height: "32px",
                                                            background: meta.bg,
                                                            color: meta.color,
                                                            fontSize: "14px",
                                                        }}
                                                    >
                                                        <i
                                                            className={`bi bi-${meta.icon || "box-seam"}`}
                                                        ></i>
                                                    </span>
                                                    <strong>{resource.name}</strong>
                                                </div>
                                            </td>
                                            <td>{meta.label || humanize(resource.resource_type)}</td>
                                            <td>{resource.quantity}</td>
                                            <td>
                                                <Badge bg="success" pill>
                                                    {availableCount}
                                                </Badge>
                                            </td>
                                            <td>
                                                {resource.is_active ? (
                                                    <Badge bg="success">
                                                        Active
                                                    </Badge>
                                                ) : (
                                                    <Badge bg="danger">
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
                            No resources found. Contact the administrator to
                            add campus resources.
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
                        <FormErrors />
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

                        <Row>
                            <Col md={4}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Day Order *</Form.Label>
                                    <Form.Select
                                        {...register("day")}
                                        isInvalid={!!errors.day}
                                    >
                                        <option value="">Select day</option>
                                        {dayOptions.map((d) => (
                                            <option
                                                key={d.value}
                                                value={d.value}
                                            >
                                                {d.label}
                                            </option>
                                        ))}
                                    </Form.Select>
                                    <Form.Control.Feedback type="invalid">
                                        {errors.day?.message}
                                    </Form.Control.Feedback>
                                </Form.Group>
                            </Col>
                            <Col md={4}>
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
                            <Col md={4}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Date *</Form.Label>
                                    <Form.Control
                                        type="date"
                                        {...register("date")}
                                        isInvalid={!!errors.date}
                                        min={localDateStr(1)}
                                    />
                                    <Form.Control.Feedback type="invalid">
                                        {errors.date?.message}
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
                                    {periodToTime(Number(watchPeriod)).start} -{" "}
                                    {periodToTime(watchPeriodTo ? Number(watchPeriodTo) : Number(watchPeriod)).end}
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
                        <h5 className="mb-0">
                            <i className="bi bi-journal-text me-2 text-muted"></i>
                            My Booking Requests
                        </h5>
                        <div className="d-flex flex-wrap gap-2">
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
                                <option value="rejected">Rejected</option>
                                <option value="cancelled">Cancelled</option>
                                <option value="completed">Completed</option>
                            </Form.Select>
                        </div>
                    </div>
                    {filteredRequests.length > 0 ? (
                        <Table responsive hover>
                            <thead>
                                <tr>
                                    <th>Request #</th>
                                    <th>Date</th>
                                    <th>Time</th>
                                    <th>Resources</th>
                                    <th>Purpose</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredRequests.map((req) => (
                                    <tr key={req.id}>
                                        <td>
                                            <span className="fw-semibold text-primary">
                                                {req.request_number}
                                            </span>
                                        </td>
                                        <td>{formatDate(req.date)}</td>
                                        <td>{req.time}</td>
                                        <td>{req.resources}</td>
                                        <td>{req.purpose}</td>
                                        <td>
                                            <Badge bg={statusBadge(req.status)}>
                                                {humanize(req.status)}
                                            </Badge>
                                        </td>
                                        <td>
                                            <div className="d-flex gap-1">
                                                <Button
                                                    size="sm"
                                                    variant="outline-primary"
                                                    title="View Details"
                                                    onClick={() =>
                                                        router.get(
                                                            `/resource-booking/${req.uuid || req.id}`,
                                                        )
                                                    }
                                                >
                                                    <i className="bi bi-eye"></i>
                                                </Button>
                                                {req.status ===
                                                    "pending_approval" && (
                                                    <>
                                                        <Button
                                                            size="sm"
                                                            variant="outline-secondary"
                                                            title="Edit Request"
                                                            onClick={() =>
                                                                openEdit(req)
                                                            }
                                                        >
                                                            <i className="bi bi-pencil-square"></i>
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline-warning"
                                                            title="Cancel Request"
                                                            onClick={() =>
                                                                handleCancel(req.uuid || req.id)
                                                            }
                                                        >
                                                            <i className="bi bi-x-circle"></i>
                                                        </Button>
                                                    </>
                                                )}
                                                {["pending_approval", "cancelled"].includes(req.status) && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline-danger"
                                                        title="Delete Request"
                                                        onClick={() =>
                                                            handleDelete(req.uuid || req.id)
                                                        }
                                                    >
                                                        <i className="bi bi-trash"></i>
                                                    </Button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    ) : (
                        <Alert variant="info" className="mb-0">
                            No booking requests found. Click "New Booking
                            Request" to submit one.
                        </Alert>
                    )}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
