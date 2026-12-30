import { Head, usePage, router, Link } from "@inertiajs/react";
import { Card, Button, Modal, Form, Row, Col, Badge, Alert } from "react-bootstrap";
import { useEffect, useState, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Select2Field from "../../Components/Select2Field";
import FormField from "../../Components/FormField";
import DataTable from "../../Components/DataTable";
import FormErrors from "../../Components/FormErrors";
import FlashAlert from "../../Components/FlashAlert";
import ActionGroup from "../../Components/ActionGroup";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const dayNames = ["I", "II", "III", "IV", "V", "VI"];

const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const toIsoDate = (raw) => {
    if (!raw) return today();
    const s = String(raw);
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substring(0, 10);
    const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return today();
};

const schema = z.object({
    original_employee_id: z.string().min(1, "Original staff is required"),
    substitute_employee_id: z.string().min(1, "Substitute is required"),
    class_id: z.string().min(1, "Class is required"),
    subject_id: z.string().min(1, "Subject is required"),
    day_of_week: z.string().min(1, "Day is required"),
    period_no: z.string().min(1, "Period is required"),
    leave_date: z.string().min(1, "Date is required"),
});

const compSchema = z.object({
    substitution_id: z.string().min(1, "Required"),
    original_employee_id: z.string().min(1, "Required"),
    substitute_employee_id: z.string().min(1, "Required"),
    class_id: z.string().min(1, "Required"),
    subject_id: z.string().min(1, "Required"),
    day_of_week: z.string().min(1, "Required"),
    period_no: z.string().min(1, "Required"),
    leave_date: z.string().min(1, "Required"),
});

export default function Index({
    substitutions,
    employees,
    allEmployees,
    classes,
    subjects,
    academicDays,
    timetableSlots,
    staffSubjects = [],
    prefill = null,
}) {
    const { auth, flash } = usePage().props;
    const user = auth?.user;
    const isStaff = !["admin", "principal", "vice_principal", "hod"].includes(user?.role);
    const isAdmin = user?.role === "admin";
    const [editingSub, setEditingSub] = useState(null);
    const [editSubForm, setEditSubForm] = useState({
        status: "pending",
        compensation_hours: "0",
    });

    const openEditSub = (s) => {
        setEditingSub(s);
        setEditSubForm({
            status: s.status || "pending",
            compensation_hours:
                s.compensation_hours != null ? String(s.compensation_hours) : "0",
        });
    };

    const submitEditSub = (e) => {
        e.preventDefault();
        if (!editingSub) return;
        router.put(`/substitution/${editingSub.id}`, editSubForm, {
            preserveState: true,
            preserveScroll: true,
            onSuccess: () => setEditingSub(null),
        });
    };
    const canManage = [
        "admin",
        "principal",
        "vice_principal",
        "hod",
    ].includes(user?.role);
    const [show, setShow] = useState(false);
    const [assignRole, setAssignRole] = useState("original");
    const [showComp, setShowComp] = useState(false);
    const [compSub, setCompSub] = useState(null);
    const [statusFilter, setStatusFilter] = useState("all");
    const [freeStaff, setFreeStaff] = useState([]);
    const [loadingFree, setLoadingFree] = useState(false);
    const [showFreePanel, setShowFreePanel] = useState(false);
    const [freeError, setFreeError] = useState("");

    const confirm = (opts) =>
        showConfirmCustom({
            title: opts.title,
            text: opts.text,
            confirmText: opts.confirmText || "Yes",
            confirmColor: opts.color || "#198754",
        });

    const stats = useMemo(() => {
        const list = substitutions || [];
        return {
            total: list.length,
            pending: list.filter((s) => (s.status || "pending") === "pending").length,
            completed: list.filter((s) => s.status === "completed").length,
            compensated: list.filter((s) => Boolean(s.compensated)).length,
            cancelled: list.filter((s) => s.status === "cancelled").length,
        };
    }, [substitutions]);

    const filteredSubstitutions = useMemo(() => {
        const list = substitutions || [];
        if (statusFilter === "all") return list;
        if (statusFilter === "compensated") {
            return list.filter((s) => Boolean(s.compensated));
        }
        return list.filter((s) => (s.status || "pending") === statusFilter);
    }, [substitutions, statusFilter]);
    const defaults = {
        original_employee_id: isStaff ? String(user.id) : "",
        substitute_employee_id: "",
        class_id: "",
        subject_id: "",
        day_of_week: "",
        period_no: "",
        leave_date: today(),
    };
    const {
        control,
        handleSubmit,
        reset,
        setError,
        setValue,
        watch,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: defaults,
    });
    const selectedOriginalId = watch("original_employee_id");
    const selectedSubstituteId = watch("substitute_employee_id");
    const selectedLeaveDate = watch("leave_date");
    const selectedDay = watch("day_of_week");
    const selectedPeriod = watch("period_no");

    const getAutoPickForSubstitution = (dateStr, empId) => {
        const dayOrder = dateStr && academicDays?.[dateStr] ? String(academicDays[dateStr]) : "";
        const allEmpSlots = empId
            ? (timetableSlots || []).filter((s) => String(s.employee_id) === String(empId))
            : [];
        const empDaySlots = dayOrder
            ? allEmpSlots.filter((s) => String(s.day) === String(dayOrder))
            : [];
        const periods = [...new Set(empDaySlots.map((s) => Number(s.period)).filter((p) => p >= 1))].sort(
            (a, b) => a - b,
        );
        const period = periods.length > 0 ? String(periods[0]) : "";
        const slot = period
            ? empDaySlots.find((s) => String(s.period) === String(period))
            : null;
        const empSubj = empId
            ? (staffSubjects || []).find((es) => String(es.employee_id) === String(empId))
            : null;
        const subjectId = slot?.subject_id
            ? String(slot.subject_id)
            : (empSubj?.subject_id ? String(empSubj.subject_id) : "");
        const fallbackSlot = slot || allEmpSlots.find((s) => !subjectId || String(s.subject_id) === subjectId) || allEmpSlots[0];
        return {
            day_of_week: dayOrder,
            period_no: period,
            class_id: fallbackSlot?.class_id ? String(fallbackSlot.class_id) : "",
            subject_id: subjectId,
        };
    };

    useEffect(() => {
        if (
            selectedOriginalId &&
            selectedSubstituteId &&
            String(selectedOriginalId) === String(selectedSubstituteId)
        ) {
            setValue("substitute_employee_id", "");
        }
    }, [selectedOriginalId, selectedSubstituteId, setValue]);

    useEffect(() => {
        if (!selectedLeaveDate) return;
        const dayOrder = academicDays?.[selectedLeaveDate];
        setValue("day_of_week", dayOrder ? String(dayOrder) : "", { shouldValidate: false });
    }, [selectedLeaveDate, academicDays, setValue]);

    useEffect(() => {
        if (!prefill?.from_leave || !prefill?.original_employee_id) return;
        const dateVal = prefill.leave_date || today();
        const empId = String(prefill.original_employee_id);
        const dayOrder = academicDays?.[dateVal] ? String(academicDays[dateVal]) : "";
        setAssignRole("original");
        reset({
            ...defaults,
            original_employee_id: empId,
            leave_date: dateVal,
            day_of_week: dayOrder,
        });
        setShow(true);
    }, []);

    const fetchFreeStaff = async () => {
        if (!selectedDay || !selectedPeriod) {
            setFreeError("Select Day and Period first to find free staff.");
            setShowFreePanel(true);
            return;
        }
        setLoadingFree(true);
        setFreeError("");
        setShowFreePanel(true);
        try {
            const params = new URLSearchParams({
                day_of_week: String(selectedDay),
                period_no: String(selectedPeriod),
            });
            if (selectedLeaveDate) params.set("leave_date", String(selectedLeaveDate));
            if (selectedOriginalId) params.set("exclude_employee_id", String(selectedOriginalId));
            const res = await fetch(`/substitution/free-staff?${params.toString()}`, {
                headers: { Accept: "application/json" },
            });
            if (!res.ok) throw new Error("Unable to load free staff.");
            const json = await res.json();
            setFreeStaff(Array.isArray(json.free_staff) ? json.free_staff : []);
        } catch (err) {
            setFreeError(err.message || "Unable to load free staff.");
            setFreeStaff([]);
        } finally {
            setLoadingFree(false);
        }
    };

    const dayPeriodOptions = useMemo(() => {
        const base = dayNames.map((p, i) => ({ value: String(i + 1), label: p }));
        if (!selectedOriginalId) return base;
        const allEmpSlots = (timetableSlots || []).filter(
            (s) => String(s.employee_id) === String(selectedOriginalId),
        );
        const daySlots = selectedDay
            ? allEmpSlots.filter((s) => String(s.day) === String(selectedDay))
            : [];
        const sourceSlots = daySlots.length > 0 ? daySlots : allEmpSlots;
        const periods = [
            ...new Set(
                sourceSlots
                    .map((s) => Number(s.period))
                    .filter((p) => p >= 1),
            ),
        ].sort((a, b) => a - b);
        if (periods.length === 0) return base;
        return periods.map((p) => ({ value: String(p), label: dayNames[p - 1] || String(p) }));
    }, [selectedDay, selectedOriginalId, timetableSlots]);

    const originalClassOptions = useMemo(() => {
        const allOpts = (classes || []).map((c) => ({
            value: c.id,
            label: `${c.name} - ${c.department?.name} - ${c.year}`,
        }));
        if (!selectedOriginalId) return allOpts;
        const empClassIds = new Set(
            (timetableSlots || [])
                .filter((s) => String(s.employee_id) === String(selectedOriginalId) && s.class_id)
                .map((s) => String(s.class_id)),
        );
        if (empClassIds.size === 0) return allOpts;
        return allOpts.filter((o) => empClassIds.has(String(o.value)));
    }, [classes, selectedOriginalId, timetableSlots]);

    const originalSubjectOptions = useMemo(() => {
        const allOpts = (subjects || []).map((s) => ({
            value: s.id,
            label: s.code ? `${s.name} (${s.code})` : s.name,
        }));
        if (!selectedOriginalId) return allOpts;
        const empSubjectIds = new Set([
            ...(timetableSlots || [])
                .filter((s) => String(s.employee_id) === String(selectedOriginalId) && s.subject_id)
                .map((s) => String(s.subject_id)),
            ...(staffSubjects || [])
                .filter((es) => String(es.employee_id) === String(selectedOriginalId) && es.subject_id)
                .map((es) => String(es.subject_id)),
        ]);
        if (empSubjectIds.size === 0) return allOpts;
        return allOpts.filter((o) => empSubjectIds.has(String(o.value)));
    }, [subjects, selectedOriginalId, timetableSlots, staffSubjects]);

    useEffect(() => {
        if (!selectedOriginalId) return;
        const allEmpSlots = (timetableSlots || []).filter(
            (s) => String(s.employee_id) === String(selectedOriginalId),
        );

        let effectiveDay = selectedDay;
        if (!effectiveDay && allEmpSlots.length > 0) {
            effectiveDay = String(allEmpSlots[0].day);
            setValue("day_of_week", effectiveDay, { shouldValidate: false });
        }

        const daySlots = effectiveDay
            ? allEmpSlots.filter((s) => String(s.day) === String(effectiveDay))
            : [];
        const sourceSlots = daySlots.length > 0 ? daySlots : allEmpSlots;
        const periods = [
            ...new Set(
                sourceSlots
                    .map((s) => Number(s.period))
                    .filter((p) => p >= 1),
            ),
        ].sort((a, b) => a - b);

        let effectivePeriod = String(selectedPeriod || "");
        if (periods.length > 0 && (!effectivePeriod || !periods.map(String).includes(effectivePeriod))) {
            effectivePeriod = String(periods[0]);
            setValue("period_no", effectivePeriod, { shouldValidate: false });
        }

        const exactSlot =
            effectiveDay && effectivePeriod
                ? allEmpSlots.find(
                      (s) =>
                          String(s.day) === String(effectiveDay) &&
                          String(s.period) === String(effectivePeriod),
                  )
                : null;
        const empSubj = (staffSubjects || []).find(
            (es) => String(es.employee_id) === String(selectedOriginalId),
        );
        const subjectId = exactSlot?.subject_id
            ? String(exactSlot.subject_id)
            : (empSubj?.subject_id ? String(empSubj.subject_id) : "");
        const classSlot =
            exactSlot ||
            allEmpSlots.find((s) => !subjectId || String(s.subject_id) === subjectId) ||
            allEmpSlots[0];
        const classId = classSlot?.class_id ? String(classSlot.class_id) : "";

        setValue("class_id", classId, { shouldValidate: false });
        setValue("subject_id", subjectId, { shouldValidate: false });
    }, [selectedOriginalId, selectedDay, selectedPeriod, timetableSlots, staffSubjects, setValue]);

    const compForm = useForm({ resolver: zodResolver(compSchema) });

    const openAssign = () => {
        const d = today();
        const empId = isStaff ? String(user.id) : "";
        const auto = empId
            ? getAutoPickForSubstitution(d, empId)
            : { day_of_week: academicDays?.[d] ? String(academicDays[d]) : "" };
        setAssignRole("original");
        reset({ ...defaults, leave_date: d, ...auto });
        setShow(true);
    };

    const handleAssignRoleChange = (role) => {
        setAssignRole(role);
        const d = selectedLeaveDate || today();
        if (role === "substitute") {
            setValue("original_employee_id", "", { shouldValidate: false });
            setValue("substitute_employee_id", String(user.id), { shouldValidate: false });
            setValue("period_no", "", { shouldValidate: false });
            setValue("class_id", "", { shouldValidate: false });
            setValue("subject_id", "", { shouldValidate: false });
        } else {
            const auto = getAutoPickForSubstitution(d, String(user.id));
            setValue("original_employee_id", String(user.id), { shouldValidate: false });
            setValue("substitute_employee_id", "", { shouldValidate: false });
            setValue("day_of_week", auto.day_of_week, { shouldValidate: false });
            setValue("period_no", auto.period_no, { shouldValidate: false });
            setValue("class_id", auto.class_id, { shouldValidate: false });
            setValue("subject_id", auto.subject_id, { shouldValidate: false });
        }
    };
    const submit = handleSubmit((formData) => {
        const done = () => {
            setShow(false);
            reset(defaults);
        };
        const onError = (serverErrors) =>
            Object.entries(serverErrors).forEach(([k, msgs]) =>
                setError(k, { message: Array.isArray(msgs) ? msgs[0] : msgs }),
            );
        router.post("/substitution", formData, {
            onSuccess: done,
            onError,
            preserveState: true,
        });
    });
    const openCompensation = (sub) => {
        setCompSub(sub);
        compForm.reset({
            substitution_id: String(sub.id),
            original_employee_id: String(sub.substitute_employee?.id),
            substitute_employee_id: String(sub.original_employee?.id),
            class_id: String(sub.class_id),
            subject_id: String(sub.subject_id),
            day_of_week: String(sub.day_of_week),
            period_no: String(sub.period_no),
            leave_date: toIsoDate(sub.leave_date),
        });
        setShowComp(true);
    };
    const submitComp = compForm.handleSubmit((formData) => {
        const done = () => {
            setShowComp(false);
            setCompSub(null);
            compForm.reset();
        };
        const onError = (serverErrors) =>
            Object.entries(serverErrors).forEach(([k, msgs]) =>
                compForm.setError(k, {
                    message: Array.isArray(msgs) ? msgs[0] : msgs,
                }),
            );
        router.post("/compensations", formData, {
            onSuccess: done,
            onError,
            preserveState: true,
        });
    });

    return (
        <AuthenticatedLayout>
            <Head title="Substitution - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Card className="mb-3">
                <Card.Body className="py-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div>
                            <h5 className="mb-1">Substitutions</h5>
                            <div className="text-muted small">
                                Assign cover staff for absent faculty and mark duties completed. If compensation hours are set, a compensation is created automatically.
                            </div>
                        </div>
                        <div className="d-flex gap-2">
                            <Link
                                href="/compensations"
                                className="btn btn-outline-info btn-sm d-flex align-items-center"
                            >
                                <i className="bi bi-arrow-left-right me-1"></i>
                                View Compensations
                            </Link>
                            <Button size="sm" onClick={openAssign}>
                                <i className="bi bi-plus-lg me-1"></i>Assign Substitution
                            </Button>
                        </div>
                    </div>

                    <div className="d-flex flex-wrap align-items-center gap-2 p-2 rounded bg-light border mb-3 small">
                        <span className="fw-semibold text-dark me-1">
                            <i className="bi bi-diagram-3 me-1 text-primary"></i>
                            Process Flow:
                        </span>
                        <Badge bg="primary">1. Assign Substitute</Badge>
                        <i className="bi bi-arrow-right text-muted"></i>
                        <Badge bg="success">
                            2. Complete Duty
                        </Badge>
                        <i className="bi bi-arrow-right text-muted"></i>
                        <Badge bg="info">3. Track Payback in Compensations</Badge>
                    </div>

                    <Row className="g-2 mb-3">
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setStatusFilter("all")}
                                className={`p-2 rounded border ${statusFilter === "all" ? "border-primary bg-primary bg-opacity-10" : "bg-white"}`}
                            >
                                <div className="text-muted small">Total</div>
                                <div className="fs-5 fw-bold">{stats.total}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setStatusFilter("pending")}
                                className={`p-2 rounded border ${statusFilter === "pending" ? "border-warning bg-warning bg-opacity-10" : "bg-white"}`}
                            >
                                <div className="text-muted small">Pending</div>
                                <div className="fs-5 fw-bold text-warning">{stats.pending}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setStatusFilter("completed")}
                                className={`p-2 rounded border ${statusFilter === "completed" ? "border-success bg-success bg-opacity-10" : "bg-white"}`}
                            >
                                <div className="text-muted small">Completed</div>
                                <div className="fs-5 fw-bold text-success">{stats.completed}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setStatusFilter("compensated")}
                                className={`p-2 rounded border ${statusFilter === "compensated" ? "border-info bg-info bg-opacity-10" : "bg-white"}`}
                            >
                                <div className="text-muted small">Compensated</div>
                                <div className="fs-5 fw-bold text-info">{stats.compensated}</div>
                            </div>
                        </Col>
                    </Row>

                    <div className="d-flex flex-wrap gap-1 mb-3">
                        {[
                            { key: "all", label: `All (${stats.total})` },
                            { key: "pending", label: `Pending (${stats.pending})` },
                            { key: "completed", label: `Completed (${stats.completed})` },
                            { key: "compensated", label: `Compensated (${stats.compensated})` },
                            { key: "cancelled", label: `Cancelled (${stats.cancelled})` },
                        ].map((tab) => (
                            <Button
                                key={tab.key}
                                size="sm"
                                variant={statusFilter === tab.key ? "primary" : "outline-secondary"}
                                onClick={() => setStatusFilter(tab.key)}
                            >
                                {tab.label}
                            </Button>
                        ))}
                    </div>

                    <DataTable
                        data={filteredSubstitutions}
                        columns={[
                            {
                                header: "Original Staff",
                                accessorKey: "original_employee.name",
                            },
                            {
                                header: "Substitute",
                                accessorKey: "substitute_employee.name",
                            },
                            { header: "Class", accessorKey: "class.name" },
                            {
                                header: "Subject",
                                id: "subject",
                                accessorFn: (r) =>
                                    r.subject
                                        ? `${r.subject.name}${r.subject.code ? ` (${r.subject.code})` : ""}`
                                        : "-",
                            },
                            {
                                header: "Day/Period",
                                cell: ({ row }) =>
                                    `Day ${dayNames[row.original.day_of_week - 1] || row.original.day_of_week} · P${row.original.period_no}`,
                            },
                            { header: "Date", accessorKey: "leave_date" },
                            {
                                header: "Status",
                                accessorKey: "status",
                                cell: ({ getValue }) => {
                                    const color =
                                        getValue() === "completed"
                                            ? "success"
                                            : getValue() === "cancelled"
                                              ? "danger"
                                              : "warning";
                                    return (
                                        <Badge bg={color}>
                                            {getValue()
                                                .charAt(0)
                                                .toUpperCase() +
                                                getValue().slice(1)}
                                        </Badge>
                                    );
                                },
                            },
                            {
                                header: "Actions",
                                id: "actions",
                                enableSorting: false,
                                cell: ({ row }) => {
                                    const s = row.original;
                                    const status = s.status || "pending";
                                    const isSubstitute =
                                        String(s.substitute_employee_id) ===
                                        String(user?.id);
                                    const isOriginal =
                                        String(s.original_employee_id) ===
                                        String(user?.id);
                                    const canAct =
                                        canManage || isSubstitute || isOriginal;

                                    const adminActions = isAdmin
                                        ? [
                                              {
                                                  key: "edit",
                                                  label: "Edit",
                                                  icon: "bi-pencil",
                                                  variant: "outline-primary",
                                                  onClick: () => openEditSub(s),
                                              },
                                              {
                                                  key: "delete",
                                                  label: "Delete",
                                                  icon: "bi-trash",
                                                  variant: "outline-danger",
                                                  onClick: async () => {
                                                      const r = await confirm({
                                                          title: "Delete Substitution?",
                                                          text: "This substitution duty will be permanently deleted.",
                                                          confirmText: "Delete",
                                                          color: "#dc3545",
                                                      });
                                                      if (r.isConfirmed) {
                                                          router.delete(
                                                              `/substitution/${s.id}`,
                                                              { preserveState: true, preserveScroll: true },
                                                          );
                                                      }
                                                  },
                                              },
                                          ]
                                        : [];

                                    if (s.compensated) {
                                        return (
                                            <div className="d-flex align-items-center gap-1 flex-wrap">
                                                <Badge
                                                    bg="info"
                                                    style={{ fontSize: "11px" }}
                                                >
                                                    <i className="bi bi-check-circle me-1"></i>
                                                    Compensated
                                                </Badge>
                                                <Link
                                                    href="/compensations"
                                                    className="btn btn-sm btn-outline-secondary py-0 px-2"
                                                >
                                                    <i className="bi bi-box-arrow-up-right me-1"></i>
                                                    Track
                                                </Link>
                                                {adminActions.length > 0 && (
                                                    <ActionGroup
                                                        actions={adminActions}
                                                        maxVisible={2}
                                                    />
                                                )}
                                            </div>
                                        );
                                    }

                                    if (status !== "pending") {
                                        return adminActions.length > 0 ? (
                                            <ActionGroup
                                                actions={adminActions}
                                                maxVisible={2}
                                            />
                                        ) : (
                                            <span className="text-muted small">
                                                No actions
                                            </span>
                                        );
                                    }

                                    return (
                                        <ActionGroup
                                            actions={[
                                                {
                                                    key: "compensate",
                                                    label: "Compensation",
                                                    icon: "bi-arrow-left-right",
                                                    variant: "outline-info",
                                                    onClick: () => openCompensation(s),
                                                },
                                                canAct && {
                                                    key: "complete",
                                                    label: "Complete",
                                                    icon: "bi-check-lg",
                                                    variant: "outline-success",
                                                    onClick: async () => {
                                                        const r = await confirm({
                                                            title: "Complete Substitution?",
                                                            text: Number(s.compensation_hours) > 0
                                                                ? "Mark this duty completed and automatically create a compensation owed back?"
                                                                : "Confirm that this substitution duty has been completed.",
                                                            confirmText: "Complete",
                                                            color: "#198754",
                                                        });
                                                        if (r.isConfirmed) {
                                                            router.post(
                                                                `/substitution/${s.id}/complete`,
                                                                {},
                                                                { preserveState: true },
                                                            );
                                                        }
                                                    },
                                                },
                                                (canManage || isOriginal) && {
                                                    key: "cancel",
                                                    label: "Cancel",
                                                    icon: "bi-x-lg",
                                                    variant: "outline-danger",
                                                    onClick: async () => {
                                                        const r = await confirm({
                                                            title: "Cancel Substitution?",
                                                            text: "Cancel this pending substitution duty?",
                                                            confirmText: "Cancel Duty",
                                                            color: "#dc3545",
                                                        });
                                                        if (r.isConfirmed) {
                                                            router.post(
                                                                `/substitution/${s.id}/cancel`,
                                                                {},
                                                                { preserveState: true },
                                                            );
                                                        }
                                                    },
                                                },
                                                ...adminActions,
                                            ]}
                                            maxVisible={2}
                                        />
                                    );
                                },
                            },
                        ]}
                        searchable
                    />
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => setShow(false)} size="lg">
                <Modal.Header closeButton>
                    <Modal.Title>Assign Substitution</Modal.Title>
                </Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        <div className="mb-3 p-2 bg-light rounded border d-flex flex-wrap gap-3 align-items-center">
                            <span className="small fw-semibold text-muted">Creating as:</span>
                            <Form.Check
                                type="radio"
                                id="assign-role-original"
                                name="assign_role"
                                label="Original Staff (assigning my class)"
                                checked={assignRole === "original"}
                                onChange={() => handleAssignRoleChange("original")}
                            />
                            <Form.Check
                                type="radio"
                                id="assign-role-substitute"
                                name="assign_role"
                                label="Substitute Staff (covering for someone)"
                                checked={assignRole === "substitute"}
                                onChange={() => handleAssignRoleChange("substitute")}
                            />
                        </div>
                        <Row>
                            <Col md={6}>
                                <Select2Field
                                    name="original_employee_id"
                                    label="Original Staff"
                                    control={control}
                                    errors={errors}
                                    options={(assignRole === "substitute" ? allEmployees : employees)
                                        ?.filter(
                                            (e) =>
                                                !selectedSubstituteId ||
                                                String(e.id) !==
                                                    String(selectedSubstituteId),
                                        )
                                        .map((e) => ({
                                            value: e.id,
                                            label: e.name,
                                        }))}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={6}>
                                <Select2Field
                                    name="substitute_employee_id"
                                    label="Substitute"
                                    control={control}
                                    errors={errors}
                                    options={allEmployees
                                        ?.filter(
                                            (e) =>
                                                !selectedOriginalId ||
                                                String(e.id) !==
                                                    String(selectedOriginalId),
                                        )
                                        .map((e) => ({
                                            value: e.id,
                                            label: e.name,
                                        }))}
                                    isClearable={false}
                                />
                            </Col>
                        </Row>
                        <Row>
                            <Col md={6}>
                                <Select2Field
                                    name="class_id"
                                    label="Class"
                                    control={control}
                                    errors={errors}
                                    options={originalClassOptions}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={6}>
                                <Select2Field
                                    name="subject_id"
                                    label="Subject"
                                    control={control}
                                    errors={errors}
                                    options={originalSubjectOptions}
                                    isClearable={false}
                                />
                            </Col>
                        </Row>
                        <Row>
                            <Col md={4}>
                                <Select2Field
                                    name="day_of_week"
                                    label="Day"
                                    control={control}
                                    errors={errors}
                                    options={dayNames.map((d, i) => ({
                                        value: String(i + 1),
                                        label: d,
                                    }))}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={4}>
                                <Select2Field
                                    name="period_no"
                                    label="Period"
                                    control={control}
                                    errors={errors}
                                    options={dayPeriodOptions}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={4}>
                                <FormField
                                    name="leave_date"
                                    label="Date"
                                    type="date"
                                    control={control}
                                    errors={errors}
                                />
                            </Col>
                        </Row>

                        <div className="border rounded-3 p-2 mt-2 bg-light">
                            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                                <div className="small text-muted">
                                    <i className="bi bi-person-check text-success me-1"></i>
                                    Find available teachers with no class, leave, or substitution at this slot.
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline-success"
                                    onClick={fetchFreeStaff}
                                    disabled={loadingFree}
                                >
                                    <i className={`bi ${loadingFree ? "bi-hourglass-split" : "bi-search"} me-1`}></i>
                                    {loadingFree ? "Searching..." : "Find Free Staff"}
                                </Button>
                            </div>
                            {showFreePanel && (
                                <div className="mt-2 pt-2 border-top">
                                    {freeError ? (
                                        <div className="text-danger small">{freeError}</div>
                                    ) : loadingFree ? (
                                        <div className="text-muted small">Checking timetable, leaves, and substitutions...</div>
                                    ) : freeStaff.length === 0 ? (
                                        <div className="text-muted small">No free staff found for this period.</div>
                                    ) : (
                                        <div className="d-flex flex-wrap gap-2" style={{ maxHeight: 160, overflowY: "auto" }}>
                                            {freeStaff.slice(0, 30).map((f) => {
                                                const isPicked = String(selectedSubstituteId) === String(f.id);
                                                return (
                                                    <Button
                                                        key={f.id}
                                                        type="button"
                                                        size="sm"
                                                        variant={isPicked ? "success" : f.same_department ? "outline-primary" : "outline-secondary"}
                                                        className="rounded-pill px-2 py-1 text-start"
                                                        onClick={() => setValue("substitute_employee_id", String(f.id), { shouldValidate: true })}
                                                        title={`${f.department || "General"} • Day load: ${f.daily_load} • Week load: ${f.weekly_load}`}
                                                    >
                                                        {f.same_department && <i className="bi bi-star-fill text-warning me-1" style={{ fontSize: 10 }}></i>}
                                                        <span>{f.name}</span>
                                                        <span className="ms-1 opacity-75" style={{ fontSize: 11 }}>
                                                            ({f.daily_load}d/{f.weekly_load}w)
                                                        </span>
                                                    </Button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button
                            variant="secondary"
                            onClick={() => setShow(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary">
                            Save
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal show={showComp} onHide={() => setShowComp(false)} size="lg">
                <Modal.Header closeButton>
                    <Modal.Title>Create Compensation</Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitComp}>
                    <Modal.Body>
                        <FormErrors errors={compForm.formState.errors} />
                        {compSub && (
                            <Alert variant="info" className="py-2 small">
                                <span className="flex-grow-1">
                                    <i className="bi bi-info-circle me-1"></i>
                                    <strong>
                                        {compSub.substitute_employee?.name}
                                    </strong>{" "}
                                    covered for{" "}
                                    <strong>
                                        {compSub.original_employee?.name}
                                    </strong>
                                    . Creating this compensation schedules{" "}
                                    <strong>
                                        {compSub.original_employee?.name}
                                    </strong>{" "}
                                    to repay a class on{" "}
                                    <strong>Compensations</strong>.
                                </span>
                            </Alert>
                        )}
                        <Row>
                            <Col md={6}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Owed To (Covered Earlier)</Form.Label>
                                    <Form.Control
                                        type="text"
                                        value={
                                            compSub?.substitute_employee
                                                ?.name || ""
                                        }
                                        disabled
                                    />
                                </Form.Group>
                            </Col>
                            <Col md={6}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Repaying Staff (Was Absent)</Form.Label>
                                    <Form.Control
                                        type="text"
                                        value={
                                            compSub?.original_employee?.name ||
                                            ""
                                        }
                                        disabled
                                    />
                                </Form.Group>
                            </Col>
                        </Row>
                        <Row>
                            <Col md={6}>
                                <Select2Field
                                    name="class_id"
                                    label="Class"
                                    control={compForm.control}
                                    errors={compForm.formState.errors}
                                    options={(classes || []).map((c) => ({
                                        value: String(c.id),
                                        label: [c.name, c.department?.name, c.year]
                                            .filter(Boolean)
                                            .join(" - "),
                                    }))}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={6}>
                                <Select2Field
                                    name="subject_id"
                                    label="Subject"
                                    control={compForm.control}
                                    errors={compForm.formState.errors}
                                    options={subjects?.map((s) => ({
                                        value: s.id,
                                        label: s.code
                                            ? `${s.name} (${s.code})`
                                            : s.name,
                                    }))}
                                    isClearable={false}
                                />
                            </Col>
                        </Row>
                        <Row>
                            <Col md={4}>
                                <Select2Field
                                    name="day_of_week"
                                    label="Day"
                                    control={compForm.control}
                                    errors={compForm.formState.errors}
                                    options={dayNames.map((d, i) => ({
                                        value: String(i + 1),
                                        label: d,
                                    }))}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={4}>
                                <Select2Field
                                    name="period_no"
                                    label="Period"
                                    control={compForm.control}
                                    errors={compForm.formState.errors}
                                    options={dayNames.map((p, i) => ({
                                        value: String(i + 1),
                                        label: p,
                                    }))}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={4}>
                                <FormField
                                    name="leave_date"
                                    label="Date"
                                    type="date"
                                    control={compForm.control}
                                    errors={compForm.formState.errors}
                                />
                            </Col>
                        </Row>
                        <input
                            type="hidden"
                            {...compForm.register("original_employee_id")}
                        />
                        <input
                            type="hidden"
                            {...compForm.register("substitute_employee_id")}
                        />
                        <input
                            type="hidden"
                            {...compForm.register("substitution_id")}
                        />
                    </Modal.Body>
                    <Modal.Footer>
                        <Button
                            variant="secondary"
                            onClick={() => setShowComp(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary">
                            Create Compensation
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal show={!!editingSub} onHide={() => setEditingSub(null)} centered>
                <Form onSubmit={submitEditSub}>
                    <Modal.Header closeButton>
                        <Modal.Title>Edit Substitution</Modal.Title>
                    </Modal.Header>
                    <Modal.Body>
                        <Form.Group className="mb-3">
                            <Form.Label>Status</Form.Label>
                            <Form.Select
                                value={editSubForm.status}
                                onChange={(e) =>
                                    setEditSubForm((f) => ({ ...f, status: e.target.value }))
                                }
                            >
                                <option value="pending">Pending</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                            </Form.Select>
                        </Form.Group>
                        <Form.Group className="mb-2">
                            <Form.Label>Compensation Hours</Form.Label>
                            <Form.Control
                                type="number"
                                min="0"
                                step="0.5"
                                value={editSubForm.compensation_hours}
                                onChange={(e) =>
                                    setEditSubForm((f) => ({
                                        ...f,
                                        compensation_hours: e.target.value,
                                    }))
                                }
                            />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setEditingSub(null)}>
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
