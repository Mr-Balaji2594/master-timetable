import { Head, usePage, router } from "@inertiajs/react";
import {
    Card,
    Button,
    Modal,
    Form,
    Row,
    Col,
    Spinner,
} from "react-bootstrap";
import { useState, useMemo, useEffect } from "react";
import { Link2, PlusCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Select2 from "../../Components/Select2";
import Select2Field from "../../Components/Select2Field";
import { ShadcnBadge } from "../../Components/ui/badge";
import { ShadcnCard, CardContent } from "../../Components/ui/card";
import FormErrors from "../../Components/FormErrors";
import FlashAlert from "../../Components/FlashAlert";
import {
    showConfirm,
    showConfirmCustom,
    showError,
} from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";
import TimetableGrid from "../../Components/Timetable/TimetableGrid";

const dayNames = ["I", "II", "III", "IV", "V", "VI"];
const DEFAULT_PERIODS = [1, 2, 3, 4, 5, 6];

const DEPT_COLORS = [
    "#4f46e5",
    "#0ea5e9",
    "#059669",
    "#d97706",
    "#dc2626",
    "#7c3aed",
    "#0891b2",
    "#db2777",
    "#65a30d",
    "#9333ea",
];

function deptColor(code) {
    let hash = 0;
    for (let i = 0; i < (code || "").length; i++)
        hash = (hash * 31 + code.charCodeAt(i)) >>> 0;
    return DEPT_COLORS[hash % DEPT_COLORS.length];
}

const semesterOptions = [
    { value: "Odd", label: "Odd" },
    { value: "Even", label: "Even" },
];

const schema = z.object({
    employee_id: z.string().min(1, "Employee is required"),
    class_id: z.string().min(1, "Class is required"),
    subject_id: z.string().min(1, "Subject is required"),
    day_of_week: z.string().min(1, "Day is required"),
    period_no: z.string().min(1, "Period is required"),
    semester: z.string().min(1, "Semester is required"),
});

export default function Index({
    slots,
    employees,
    classes,
    allClasses,
    subjects,
}) {
    const subjectOptions = useMemo(() => {
        if (!subjects) return [];
        const common = [];
        const byDept = {};
        subjects.forEach((s) => {
            const opt = { value: s.id, label: `${s.name} (${s.code})` };
            if (s.is_common) {
                common.push(opt);
            } else {
                const deptName = s.department?.name || "Unknown";
                if (!byDept[deptName]) byDept[deptName] = [];
                byDept[deptName].push(opt);
            }
        });
        const groups = [];
        if (common.length)
            groups.push({ label: "Common Papers", options: common });
        Object.keys(byDept)
            .sort()
            .forEach((dept) => {
                groups.push({ label: dept, options: byDept[dept] });
            });
        return groups;
    }, [subjects]);

    const { auth, flash, settings } = usePage().props;
    const user = auth?.user;
    const periodsCount = Math.min(
        12,
        Math.max(1, Number(settings?.periods_per_day) || 6),
    );
    const PERIODS = useMemo(
        () => Array.from({ length: periodsCount }, (_, index) => index + 1),
        [periodsCount],
    );
    const { periodTimingsMap, breaksAfterPeriod } = useMemo(() => {
        const to12 = (hhmm) => {
            const [h, m] = hhmm.split(":").map(Number);
            const suffix = h >= 12 ? "PM" : "AM";
            const h12 = h % 12 || 12;
            return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
        };
        const raw = String(settings?.period_timings || "");
        const slots = raw
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        const map = {};
        const parsed = [];
        slots.forEach((slot, idx) => {
            const match = slot.match(/^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/);
            if (match) {
                map[idx + 1] = `${to12(match[1])} - ${to12(match[2])}`;
                parsed[idx + 1] = { start: match[1], end: match[2] };
            }
        });
        const breaks = {};
        for (let p = 1; p < periodsCount; p++) {
            if (parsed[p] && parsed[p + 1] && parsed[p + 1].start > parsed[p].end) {
                breaks[p] = `${to12(parsed[p].end)} - ${to12(parsed[p + 1].start)}`;
            }
        }
        return { periodTimingsMap: map, breaksAfterPeriod: breaks };
    }, [settings?.period_timings, periodsCount]);
    const isStaff = user?.role === "staff";
    const isHod = user?.role === "hod";
    const isPrincipalAdmin = ["principal", "admin", "super_admin"].includes(
        user?.role,
    );
    const canManage = ["admin", "super_admin", "principal", "hod"].includes(
        user?.role,
    );
    const canEditSlot = (s) =>
        canManage ||
        (isStaff && s.employee_id === user?.id && s.status !== "approved");
    const [show, setShow] = useState(false);
    const [edit, setEdit] = useState(null);
    const [editGroup, setEditGroup] = useState(null);
    const [combined, setCombined] = useState([]);
    const [addPick, setAddPick] = useState("");
    const [filters, setFilters] = useState({
        employee_id: isStaff
            ? String(user?.id)
            : employees?.length > 0
              ? String(employees[0].id)
              : "",
        class_id: "",
        day_of_week: "",
    });

    const defaults = {
        employee_id: isStaff ? String(user?.id ?? "") : "",
        class_id: "",
        subject_id: "",
        day_of_week: "",
        period_no: "",
        semester: settings?.academic_semester || "Odd",
    };
    const {
        control,
        handleSubmit,
        reset,
        setError,
        watch,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: defaults,
    });

    const mainClassId = watch("class_id");
    const mainSubjectId = watch("subject_id");

    useEffect(() => {
        if (mainClassId) {
            setCombined((prev) =>
                prev.filter((c) => String(c.class_id) !== mainClassId),
            );
        }
    }, [mainClassId]);

    const combinedClassIds = useMemo(
        () => new Set(combined.map((c) => String(c.class_id))),
        [combined],
    );

    const combinedClassOptions = useMemo(() => {
        return (allClasses || [])
            .filter(
                (c) =>
                    String(c.id) !== mainClassId &&
                    !combinedClassIds.has(String(c.id)),
            )
            .map((c) => ({ value: c.id, label: c.label }));
    }, [allClasses, mainClassId, combinedClassIds]);

    const classLabelMap = useMemo(
        () => new Map((allClasses || []).map((c) => [String(c.id), c.label])),
        [allClasses],
    );

    const getClassLabel = (id) =>
        classLabelMap.get(String(id)) || `Class #${id}`;

    const getSlotGroup = (s) => {
        const groupId = s.combined_group_id || s.id;
        return (slots || []).filter(
            (x) => x.id === groupId || x.combined_group_id === groupId,
        );
    };

    const combinedLeaderIds = useMemo(() => {
        const ids = new Set();
        (slots || []).forEach((x) => {
            if (x.combined_group_id) ids.add(x.combined_group_id);
        });
        return ids;
    }, [slots]);

    const isCombinedSlot = (s) =>
        Boolean(s.combined_group_id) || combinedLeaderIds.has(s.id);

    const openCreate = (dow, pno) => {
        reset({
            ...defaults,
            day_of_week: String(dow),
            period_no: String(pno),
        });
        setCombined([]);
        setEdit(null);
        setEditGroup(null);
        setShow(true);
    };

    const openEdit = (s) => {
        const group = getSlotGroup(s);
        const groupId = s.combined_group_id || s.id;
        const primary = group.find((x) => x.id === groupId) || group[0];
        const others = group.filter((x) => x.id !== primary.id);

        reset({
            employee_id: String(primary.employee_id),
            class_id: String(primary.class_id),
            subject_id: String(primary.subject_id),
            day_of_week: String(primary.day_of_week),
            period_no: String(primary.period_no),
            semester: String(
                primary.semester || settings?.academic_semester || "Odd",
            ),
        });
        setCombined(
            others.map((x) => ({
                class_id: x.class_id,
                subject_id: x.subject_id,
            })),
        );
        setEdit(s);
        setEditGroup(group);
        setShow(true);
    };

    const addCombinedClass = (classId) => {
        if (!classId) return;
        const entry = {
            class_id: classId,
            subject_id: mainSubjectId ? Number(mainSubjectId) : "",
        };
        setCombined((prev) => [...prev, entry]);
    };

    const removeCombinedClass = (index) => {
        setCombined((prev) => prev.filter((_, i) => i !== index));
    };

    const setCombinedSubject = (index, subjectId) => {
        setCombined((prev) =>
            prev.map((c, i) =>
                i === index
                    ? { ...c, subject_id: subjectId ? Number(subjectId) : "" }
                    : c,
            ),
        );
    };

    const submit = handleSubmit((formData) => {
        const combinedPayload = combined.map((c) => ({
            class_id: Number(c.class_id),
            subject_id: Number(c.subject_id),
        }));
        const incomplete = combinedPayload.find(
            (c) => !c.class_id || !c.subject_id,
        );
        if (incomplete) {
            setError("combined_classes", {
                message: "Every combined class needs a subject selected",
            });
            return;
        }
        const payload = {
            ...formData,
            day_of_week: Number(formData.day_of_week),
            period_no: Number(formData.period_no),
            combined_classes: combinedPayload.length ? combinedPayload : [],
        };
        const done = () => {
            setShow(false);
            setEdit(null);
            setEditGroup(null);
            setCombined([]);
            reset(defaults);
        };
        const onError = (serverErrors) =>
            Object.entries(serverErrors).forEach(([k, msgs]) =>
                setError(k, { message: Array.isArray(msgs) ? msgs[0] : msgs }),
            );
        const method = edit ? "put" : "post";
        const url = edit ? `/timetable/${edit.id}` : "/timetable";
        router[method](url, payload, {
            onSuccess: done,
            onError,
            preserveState: true,
        });
    });

    const del = async (s) => {
        const label = isCombinedSlot(s)
            ? "this combined class group"
            : "this timetable slot";
        const result = await showConfirm(
            "Delete Slot?",
            `${label} will be removed.`,
        );
        if (result.isConfirmed) router.delete(`/timetable/${s.id}`);
    };

    const cellClick = (groups, dow, pno) => {
        const firstSlot = groups[0]?.slots[0];
        if (canManage) {
            if (firstSlot) openEdit(firstSlot);
            else openCreate(dow, pno);
            return;
        }
        if (isStaff) {
            if (!firstSlot) {
                openCreate(dow, pno);
                return;
            }
            if (canEditSlot(firstSlot)) openEdit(firstSlot);
        }
    };

    const forwardSlot = async (s) => {
        const result = await showConfirm(
            "Forward to Principal?",
            "This slot will move to the Principal for final approval.",
        );
        if (result.isConfirmed)
            router.post(
                `/timetable/${s.id}/approve-hod`,
                {},
                { preserveState: true },
            );
    };

    const approveSlot = async (s) => {
        const result = await showConfirm(
            "Approve Slot?",
            "This slot will be marked as approved.",
        );
        if (result.isConfirmed)
            router.post(
                `/timetable/${s.id}/approve-principal`,
                {},
                { preserveState: true },
            );
    };

    const rejectSlot = async (s) => {
        const result = await showConfirmCustom({
            title: "Reject Slot?",
            text: "The staff member will be notified that this slot was rejected.",
            confirmText: "Reject",
        });
        if (result.isConfirmed)
            router.post(
                `/timetable/${s.id}/reject`,
                {},
                { preserveState: true },
            );
    };

    const filtered = useMemo(
        () =>
            (slots || []).filter(
                (s) =>
                    (!filters.employee_id ||
                        s.employee_id == filters.employee_id) &&
                    (!filters.class_id || s.class_id == filters.class_id) &&
                    (!filters.day_of_week ||
                        s.day_of_week == filters.day_of_week),
            ),
        [slots, filters.employee_id, filters.class_id, filters.day_of_week],
    );

    const cellGroupMap = useMemo(() => {
        const map = {};
        const groupBuckets = {};
        filtered.forEach((s) => {
            const cellKey = `${s.day_of_week}-${s.period_no}`;
            const groupId = s.combined_group_id || s.id;
            const bucketKey = `${cellKey}:${groupId}`;
            if (!groupBuckets[bucketKey]) {
                const group = { combined: false, slots: [] };
                groupBuckets[bucketKey] = group;
                if (!map[cellKey]) map[cellKey] = [];
                map[cellKey].push(group);
            }
            const bucket = groupBuckets[bucketKey];
            bucket.slots.push(s);
            if (s.combined_group_id || bucket.slots.length > 1) {
                bucket.combined = true;
            }
        });
        return map;
    }, [filtered]);

    const getCellGroups = (dow, pno) => cellGroupMap[`${dow}-${pno}`] || [];

    const [pdfBusy, setPdfBusy] = useState(false);

    const buildPdfBlob = async () => {
        const emp = employees?.find((e) => e.id == filters.employee_id);
        const cls = classes?.find((c) => c.id == filters.class_id);
        const [{ pdf }, { default: TimetablePDF }] = await Promise.all([
            import("@react-pdf/renderer"),
            import("../../Components/TimetablePDF"),
        ]);
        return pdf(
            <TimetablePDF
                slots={filtered}
                employee={emp}
                className={cls?.label}
                periods={PERIODS}
                institutionName={settings?.institution_name}
            />,
        ).toBlob();
    };

    const pdfFileName = () => {
        const emp = employees?.find((e) => e.id == filters.employee_id);
        const cls = classes?.find((c) => c.id == filters.class_id);
        const parts = ["Timetable"];
        parts.push(emp ? emp.name : cls ? cls.label : "All");
        if (emp && cls) parts.push(cls.label);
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
        const printWin = window.open("", "_blank");
        try {
            await new Promise((r) => setTimeout(r, 0));
            const blob = await buildPdfBlob();
            const url = URL.createObjectURL(blob);
            if (printWin) {
                printWin.location.href = url;
            } else {
                window.open(url, "_blank");
            }
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err) {
            if (printWin) printWin.close();
            console.error(err);
            showError("Failed to generate the PDF. Please try again.");
        } finally {
            setPdfBusy(false);
        }
    };

    const emp = employees?.find((e) => e.id == filters.employee_id);
    const cls = classes?.find((c) => c.id == filters.class_id);
    const activeSemester = settings?.academic_semester || "Odd";
    const hasActiveFilters = Boolean(
        (!isStaff && filters.employee_id) ||
            filters.class_id ||
            filters.day_of_week,
    );
    const totalHours = filtered.length;
    const combinedCount = filtered.filter((s) => isCombinedSlot(s)).length;

    return (
        <AuthenticatedLayout>
            <Head title="Timetable - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <ShadcnCard>
                <CardContent className="pt-4">
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 no-print gap-2">
                        <div>
                            <div className="d-flex align-items-center gap-2 mb-1">
                                <h5 className="mb-0">
                                    {emp
                                        ? "Staff Timetable"
                                        : cls
                                          ? "Class Timetable"
                                          : "Master Timetable"}
                                </h5>
                                <ShadcnBadge variant="default">
                                    {activeSemester} Semester
                                </ShadcnBadge>
                                <ShadcnBadge variant="secondary">
                                    {totalHours} slot{totalHours === 1 ? "" : "s"}
                                    {combinedCount > 0 ? ` (${combinedCount} combined)` : ""}
                                </ShadcnBadge>
                            </div>
                            <span className="text-muted small">
                                {emp ? (
                                    <>
                                        <i className="bi bi-person-badge me-1"></i>
                                        {emp.name}
                                    </>
                                ) : null}
                                {cls ? (
                                    <>
                                        <i className="bi bi-mortarboard me-1"></i>
                                        {cls.label}
                                    </>
                                ) : null}
                                {!emp && !cls ? (
                                    <>
                                        <i className="bi bi-calendar3 me-1"></i>
                                        All departments, staff and classes
                                    </>
                                ) : null}
                            </span>
                        </div>
                        <div className="d-flex flex-wrap gap-2">
                            {hasActiveFilters && (
                                <Button
                                    variant="outline-secondary"
                                    size="sm"
                                    onClick={() =>
                                        setFilters({
                                            employee_id: isStaff ? String(user?.id) : "",
                                            class_id: "",
                                            day_of_week: "",
                                        })
                                    }
                                >
                                    <i className="bi bi-x-circle me-1"></i>Clear Filters
                                </Button>
                            )}
                            {canManage && (
                                <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => openCreate(1, 1)}
                                >
                                    <i className="bi bi-plus-lg me-1"></i>Add Slot
                                </Button>
                            )}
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

                    <Row className="mb-3 g-2 no-print">
                        {!isStaff && (
                            <>
                                <Col md={3}>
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
                                <Col md={3}>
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
                                            label: c.label,
                                        }))}
                                        placeholder="All Classes"
                                    />
                                </Col>
                                <Col md={3}>
                                    <Select2
                                        value={filters.day_of_week}
                                        onChange={(v) =>
                                            setFilters((f) => ({
                                                ...f,
                                                day_of_week: v,
                                            }))
                                        }
                                        options={dayNames.map((d, i) => ({
                                            value: String(i + 1),
                                            label: d,
                                        }))}
                                        placeholder="All Days"
                                    />
                                </Col>
                            </>
                        )}
                    </Row>

                    <TimetableGrid
                        periods={PERIODS}
                        periodTimingsMap={periodTimingsMap}
                        breaksAfterPeriod={breaksAfterPeriod}
                        getCellGroups={getCellGroups}
                        canInteract={canManage || isStaff}
                        canEditSlot={canEditSlot}
                        onCellClick={cellClick}
                        onAddClick={openCreate}
                        deptColor={deptColor}
                        activeDayFilter={filters.day_of_week}
                        hasSlots={filtered.length > 0}
                    />

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 mt-4 pt-3 border-t border-slate-100 no-print">
                        <span className="inline-flex items-center gap-1.5">
                            <ShadcnBadge className="!text-[10px] !px-1.5 !py-0 bg-slate-800 text-white border-slate-800 uppercase">
                                <Link2 className="w-2.5 h-2.5" />
                                Combined
                            </ShadcnBadge>
                            Combined class (same teacher, multiple classes)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span
                                className="inline-block w-2 h-2 rounded-full"
                                style={{ background: "#4f46e5" }}
                            />
                            Class colour indicates department
                        </span>
                        {isStaff && (
                            <span className="inline-flex items-center gap-1.5">
                                <ShadcnBadge variant="warning" className="!text-[10px] !px-1.5 !py-0">
                                    Pending HOD
                                </ShadcnBadge>
                                Awaiting HOD approval
                            </span>
                        )}
                        {isHod && (
                            <span className="inline-flex items-center gap-1.5">
                                <ShadcnBadge variant="warning" className="!text-[10px] !px-1.5 !py-0">
                                    Pending HOD
                                </ShadcnBadge>
                                Click to forward to Principal
                            </span>
                        )}
                        {isPrincipalAdmin && (
                            <span className="inline-flex items-center gap-1.5">
                                <ShadcnBadge variant="default" className="!text-[10px] !px-1.5 !py-0">
                                    Pending Principal
                                </ShadcnBadge>
                                Click to approve or reject
                            </span>
                        )}
                        {(canManage || isStaff) && (
                            <span className="inline-flex items-center gap-1.5">
                                <PlusCircle className="w-3.5 h-3.5 text-slate-400" />
                                Click a cell to add or edit
                            </span>
                        )}
                    </div>
                </CardContent>
            </ShadcnCard>

            <Modal show={show} onHide={() => setShow(false)} size="lg">
                <Modal.Header closeButton>
                    <Modal.Title>
                        {edit
                            ? editGroup?.length > 1
                                ? "Edit Combined Class"
                                : "Edit Timetable Slot"
                            : "Add Timetable Slot"}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors />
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
                                    options={PERIODS.map((p) => ({
                                        value: String(p),
                                        label: String(p),
                                    }))}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={4}>
                                <Select2Field
                                    name="semester"
                                    label="Semester"
                                    control={control}
                                    errors={errors}
                                    options={semesterOptions}
                                    isClearable={false}
                                />
                            </Col>
                        </Row>
                        {isStaff ? (
                            <div className="mb-3">
                                <Form.Label>Employee</Form.Label>
                                <Form.Control
                                    type="text"
                                    value={
                                        employees?.find((e) => e.id == user?.id)
                                            ?.name || "You"
                                    }
                                    readOnly
                                />
                            </div>
                        ) : (
                            <Select2Field
                                name="employee_id"
                                label="Employee"
                                control={control}
                                errors={errors}
                                options={employees?.map((e) => ({
                                    value: e.id,
                                    label: e.name,
                                }))}
                                isClearable={false}
                            />
                        )}
                        <Row>
                            <Col md={6}>
                                <Select2Field
                                    name="class_id"
                                    label="Primary Class"
                                    control={control}
                                    errors={errors}
                                    options={allClasses?.map((c) => ({
                                        value: c.id,
                                        label: c.label,
                                    }))}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={6}>
                                <Select2Field
                                    name="subject_id"
                                    label="Subject"
                                    control={control}
                                    errors={errors}
                                    options={subjectOptions}
                                    isClearable={false}
                                />
                            </Col>
                        </Row>

                        <hr />
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <h6 className="mb-0">
                                <i className="bi bi-link-45deg me-1"></i>
                                Combined Classes
                            </h6>
                            <span className="text-muted small">
                                Combine this slot with other classes taught
                                together by the same teacher
                            </span>
                        </div>
                        <Row className="g-2 mb-2">
                            <Col md={8}>
                                <Select2
                                    value={addPick}
                                    onChange={(v) =>
                                        setAddPick(String(v ?? ""))
                                    }
                                    options={combinedClassOptions}
                                    placeholder="Select a class to combine..."
                                    isClearable
                                />
                            </Col>
                            <Col md={4} className="d-grid">
                                <Button
                                    variant="outline-primary"
                                    disabled={!addPick}
                                    onClick={() => {
                                        addCombinedClass(Number(addPick));
                                        setAddPick("");
                                    }}
                                >
                                    <i className="bi bi-plus-lg me-1"></i>Add
                                    Class
                                </Button>
                            </Col>
                        </Row>
                        {errors.combined_classes && (
                            <div className="text-danger small mb-2">
                                <i className="bi bi-exclamation-circle me-1"></i>
                                {errors.combined_classes.message}
                            </div>
                        )}
                        {combined.length === 0 ? (
                            <div className="text-muted small p-2 border rounded bg-light">
                                No combined classes. Add a class to teach two or
                                more classes together in this slot.
                            </div>
                        ) : (
                            <>
                                <Row className="px-2 mb-1 small text-muted fw-semibold">
                                    <Col md={6}>Class</Col>
                                    <Col md={5}>Subject</Col>
                                    <Col md={1}></Col>
                                </Row>
                                {combined.map((c, idx) => (
                                    <div
                                        key={idx}
                                        className="border rounded p-2 mb-2"
                                    >
                                        <Row className="g-2 align-items-center">
                                            <Col md={6}>
                                                <div
                                                    className="fw-semibold small text-secondary text-truncate"
                                                    title={getClassLabel(
                                                        c.class_id,
                                                    )}
                                                >
                                                    <i className="bi bi-mortarboard me-1"></i>
                                                    {getClassLabel(c.class_id)}
                                                </div>
                                            </Col>
                                            <Col md={5}>
                                                <Select2
                                                    value={c.subject_id}
                                                    onChange={(v) =>
                                                        setCombinedSubject(
                                                            idx,
                                                            v,
                                                        )
                                                    }
                                                    options={subjectOptions}
                                                    placeholder="Select subject (may differ from primary)"
                                                    isClearable
                                                />
                                            </Col>
                                            <Col md={1} className="text-end">
                                                <Button
                                                    size="sm"
                                                    variant="outline-danger"
                                                    onClick={() =>
                                                        removeCombinedClass(idx)
                                                    }
                                                >
                                                    <i className="bi bi-x-lg"></i>
                                                </Button>
                                            </Col>
                                        </Row>
                                    </div>
                                ))}
                            </>
                        )}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button
                            variant="secondary"
                            onClick={() => setShow(false)}
                        >
                            Cancel
                        </Button>
                        {edit &&
                            (isStaff || canManage) &&
                            (isStaff ? edit.status !== "approved" : true) && (
                                <Button
                                    variant="outline-danger"
                                    onClick={() => {
                                        del(edit);
                                        setShow(false);
                                    }}
                                >
                                    Delete
                                </Button>
                            )}
                        {edit && edit.status === "pending_hod" && isHod && (
                            <Button
                                variant="success"
                                onClick={() => {
                                    forwardSlot(edit);
                                    setShow(false);
                                }}
                            >
                                <i className="bi bi-arrow-right-circle me-1"></i>
                                Forward to Principal
                            </Button>
                        )}
                        {edit &&
                            ["pending_hod", "pending_principal"].includes(
                                edit.status,
                            ) &&
                            isPrincipalAdmin && (
                                <Button
                                    variant="success"
                                    onClick={() => {
                                        approveSlot(edit);
                                        setShow(false);
                                    }}
                                >
                                    <i className="bi bi-check-circle me-1"></i>
                                    Approve
                                </Button>
                            )}
                        {edit &&
                            ["pending_hod", "pending_principal"].includes(
                                edit.status,
                            ) &&
                            (isHod || isPrincipalAdmin) && (
                                <Button
                                    variant="outline-danger"
                                    onClick={() => {
                                        rejectSlot(edit);
                                        setShow(false);
                                    }}
                                >
                                    <i className="bi bi-x-circle me-1"></i>
                                    Reject
                                </Button>
                            )}
                        {edit && edit.status === "approved" && !canManage && (
                            <Form.Text className="text-muted">
                                Approved slot - cannot be edited
                            </Form.Text>
                        )}
                        <Button
                            type="submit"
                            variant="primary"
                            disabled={edit && !canEditSlot(edit)}
                        >
                            {edit ? "Update" : "Save"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
