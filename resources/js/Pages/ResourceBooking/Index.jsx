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
import AuthenticatedLayout from "../../Layouts/Authenticated";

const romanNumerals = ["I", "II", "III", "IV", "V", "VI"];

const dayOptions = romanNumerals.map((r, i) => ({
    value: String(i + 1),
    label: r,
}));

const periodOptions = romanNumerals.slice(0, 5).map((r, i) => ({
    value: String(i + 1),
    label: r,
}));

const periodToTime = (period) => {
    const map = {
        1: { start: "09:00", end: "09:50" },
        2: { start: "09:50", end: "10:40" },
        3: { start: "10:40", end: "11:30" },
        4: { start: "11:30", end: "12:20" },
        5: { start: "12:20", end: "13:10" },
    };
    return map[period] || map[1];
};

const periodLabel = (p, pTo) => {
    const start = p ? romanNumerals[p - 1] : null;
    if (start && pTo) return `${start} – ${romanNumerals[pTo - 1]}`;
    return start || "-";
};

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
    const { auth } = props;
    const user = auth?.user;
    const resources = props.resources || [];
    const myRequests = props.myRequests || [];

    const isAdmin =
        user?.role === "admin" ||
        user?.role === "super_admin" ||
        user?.role === "principal";
    const isHOD = user?.role === "hod";
    const isStaff = user?.role === "staff";
    const canSubmit = isHOD || isStaff || isAdmin;

    const [showModal, setShowModal] = useState(false);
    const [combinedPeriod, setCombinedPeriod] = useState(false);

    const {
        register,
        handleSubmit,
        reset,
        watch,
        setValue,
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
    const watchPeriod = watch("period");
    const watchPeriodTo = watch("period_to");
    const watchUnitIds = watch("resource_unit_ids");

    const periodToOptions = romanNumerals
        .slice(0, 5)
        .map((r, i) => ({ value: String(i + 1), label: r }))
        .filter((o) => Number(o.value) > (Number(watchPeriod) || 0));

    // Build resource type options dynamically from actual resources
    const resourceTypeOptions = useMemo(() => {
        const typeLabels = {
            auditorium: 'Auditorium',
            smart_room: 'Smart Room',
            handheld_projector: 'Handheld Projector',
        }
        const seen = new Set();
        return resources
            .filter((r) => {
                if (seen.has(r.resource_type)) return false;
                seen.add(r.resource_type);
                return true;
            })
            .map((r) => ({
                value: r.resource_type,
                label: typeLabels[r.resource_type] || r.resource_type,
            }));
    }, [resources]);

    // Get all units for selected resource type
    const availableUnits = useMemo(() => {
        if (!watchResourceType) return [];
        return resources
            .filter((r) => r.resource_type === watchResourceType && r.is_active)
            .flatMap((r) => r.units);
    }, [watchResourceType, resources]);

    // Auto-set start_time and end_time from period (supports combined periods)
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

    const openModal = () => {
        reset({
            resource_type: "",
            resource_unit_ids: [],
            day: "",
            period: "",
            period_to: "",
            date: "",
            purpose: "",
            description: "",
        });
        setCombinedPeriod(false);
        setShowModal(true);
    };

    const closeModal = () => {
        setShowModal(false);
        reset();
    };

    const onSubmit = (data) => {
        const startPeriod = Number(data.period);
        const endPeriod = data.period_to ? Number(data.period_to) : startPeriod;
        const startTime = periodToTime(startPeriod).start;
        const endTime = periodToTime(endPeriod).end;
        router.post(
            "/resource-booking",
            {
                ...data,
                start_time: startTime,
                end_time: endTime,
                resource_unit_ids: data.resource_unit_ids.map(Number),
            },
            {
                onSuccess: () => {
                    closeModal();
                },
            },
        );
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
            // Handheld Projector: allow only 1 selection
            if (watchResourceType === "handheld_projector") {
                setValue("resource_unit_ids", [numId], { shouldValidate: true });
            } else {
                setValue("resource_unit_ids", [...current, numId], {
                    shouldValidate: true,
                });
            }
        }
    };

    const handleCancel = (id) => {
        if (confirm("Are you sure you want to cancel this booking request?")) {
            router.post(`/resource-booking/${id}/cancel`);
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

    return (
        <AuthenticatedLayout>
            <Head title="Resource Booking - Master Timetable" />

            <FlashAlert />

            {/* Available Resources */}
            <Card className="mb-4">
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h5 className="mb-0">Campus Resources</h5>
                        {canSubmit && (
                            <Button onClick={openModal}>
                                <i className="bi bi-plus-lg me-1"></i>New
                                Booking Request
                            </Button>
                        )}
                    </div>

                    <Table responsive>
                        <thead>
                            <tr>
                                <th>Resource</th>
                                <th>Type</th>
                                <th>Total Units</th>
                                <th>Available</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {resources.map((resource) => {
                                const availableCount = resource.units.filter(
                                    (u) => u.status === "available",
                                ).length;
                                return (
                                    <tr key={resource.id}>
                                        <td>
                                            <strong>{resource.name}</strong>
                                        </td>
                                        <td>
                                            {resource.resource_type
                                                .replace(/_/g, " ")
                                                .replace(/\b\w/g, (c) =>
                                                    c.toUpperCase(),
                                                )}
                                        </td>
                                        <td>{resource.quantity}</td>
                                        <td>{availableCount}</td>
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
                                    </tr>
                                );
                            })}
                        </tbody>
                    </Table>
                </Card.Body>
            </Card>

            {/* Booking Request Modal */}
            <Modal show={showModal} onHide={closeModal} size="lg" >
                <Modal.Header closeButton>
                    <Modal.Title>
                        <i className="bi bi-calendar-plus me-2"></i>New Booking
                        Request
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={handleSubmit(onSubmit)}>
                    <Modal.Body>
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
                                                    ? "#0d6efd"
                                                    : isAvailable
                                                        ? "#198754"
                                                        : "#6c757d";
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
                                        min={
                                            new Date(Date.now() + 86400000)
                                                .toISOString()
                                                .split("T")[0]
                                        }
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
                            <i className="bi bi-send me-1"></i>Submit Booking
                            Request
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            {/* My Requests */}
            <Card>
                <Card.Body>
                    <h5 className="mb-3">My Booking Requests</h5>
                    {myRequests.length > 0 ? (
                        <Table responsive>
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
                                {myRequests.map((req) => (
                                    <tr key={req.id}>
                                        <td>{req.request_number}</td>
                                        <td>{formatDate(req.date)}</td>
                                        <td>{req.time}</td>
                                        <td>{req.resources}</td>
                                        <td>{req.purpose}</td>
                                        <td>
                                            <Badge bg={statusBadge(req.status)}>
                                                {req.status
                                                    .replace(/_/g, " ")
                                                    .replace(/\b\w/g, (c) =>
                                                        c.toUpperCase(),
                                                    )}
                                            </Badge>
                                        </td>
                                        <td>
                                            <div className="d-flex gap-1">
                                                <Button
                                                    size="sm"
                                                    variant="outline-primary"
                                                    onClick={() =>
                                                        router.get(
                                                            `/resource-booking/${req.id}`,
                                                        )
                                                    }
                                                >
                                                    <i className="bi bi-eye"></i>
                                                </Button>
                                                {req.status ===
                                                    "pending_approval" && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline-danger"
                                                        onClick={() =>
                                                            handleCancel(req.id)
                                                        }
                                                    >
                                                        <i className="bi bi-x-circle"></i>
                                                    </Button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    ) : (
                        <Alert variant="info">
                            No booking requests found. Click "New Booking
                            Request" to submit one.
                        </Alert>
                    )}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
