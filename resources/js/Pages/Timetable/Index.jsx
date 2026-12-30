import { Head, usePage, router } from "@inertiajs/react";
import {
    Card,
    Button,
    Modal,
    Form,
    Row,
    Col,
    Spinner,
    Badge,
    Table,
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
    period_to: z.string().optional(),
    semester: z.string().min(1, "Semester is required"),
});

export default function Index({
    slots,
    employees,
    classes,
    allClasses,
    subjects,
    staffSubjectMap = {},
    commonPaperClasses = {},
}) {
    const buildSubjectGroups = (list) => {
        if (!list) return [];
        const common = [];
        const byDept = {};
        list.forEach((s) => {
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
    };

    const subjectOptions = useMemo(
        () => buildSubjectGroups(subjects),
        [subjects],
    );

    const getSubjectOptionsForEmployee = (empId) => {
        const assignedIds = empId ? staffSubjectMap?.[String(empId)] : null;
        if (!assignedIds || assignedIds.length === 0) return subjectOptions;
        const idSet = new Set(assignedIds.map(String));
        const filtered = (subjects || []).filter((s) =>
            idSet.has(String(s.id)),
        );
        return filtered.length > 0
            ? buildSubjectGroups(filtered)
            : subjectOptions;
    };

    const getClassOptionsForEmployee = (empId, selectedSubjectId) => {
        const allOpts = (allClasses || classes || []).map((c) => ({
            value: c.id,
            label: c.label || c.name,
        }));
        const relevantSubjectIds = selectedSubjectId
            ? [String(selectedSubjectId)]
            : empId
              ? (staffSubjectMap?.[String(empId)] || []).map(String)
              : [];
        if (relevantSubjectIds.length === 0) return allOpts;

        const idSet = new Set(relevantSubjectIds);
        const relSubjects = (subjects || []).filter((s) =>
            idSet.has(String(s.id)),
        );
        const deptSet = new Set(
            relSubjects
                .map((s) => s.department_id)
                .filter(Boolean)
                .map(String),
        );
        const commonClassSet = new Set();
        relevantSubjectIds.forEach((sid) => {
            (commonPaperClasses?.[sid] || []).forEach((cid) =>
                commonClassSet.add(String(cid)),
            );
        });

        const matched = (allClasses || classes || []).filter(
            (c) =>
                commonClassSet.has(String(c.id)) ||
                (c.department_id && deptSet.has(String(c.department_id))),
        );
        return matched.length > 0
            ? matched.map((c) => ({ value: c.id, label: c.label || c.name }))
            : allOpts;
    };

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
            if (
                parsed[p] &&
                parsed[p + 1] &&
                parsed[p + 1].start > parsed[p].end
            ) {
                breaks[p] =
                    `${to12(parsed[p].end)} - ${to12(parsed[p + 1].start)}`;
            }
        }
        return { periodTimingsMap: map, breaksAfterPeriod: breaks };
    }, [settings?.period_timings, periodsCount]);
    const isStaff = !["admin", "principal", "vice_principal", "office_admin", "hod"].includes(user?.role);
    const isHod = Boolean(user?.acts_as_hod || user?.role === "hod");
    const isPrincipalAdmin = ["principal", "admin"].includes(
        user?.role,
    );
    const isApprover = isHod || isPrincipalAdmin;
    const canManage = ["admin", "principal", "hod"].includes(
        user?.role,
    );
    const canEditSlot = (s) =>
        canManage ||
        (isStaff && s.employee_id === user?.id && s.status !== "approved");
    const [show, setShow] = useState(false);
    const [showBulk, setShowBulk] = useState(false);
    const [showBulkApprove, setShowBulkApprove] = useState(false);
    const [showSuggest, setShowSuggest] = useState(false);
    const [suggestForm, setSuggestForm] = useState({ employee_id: "", class_id: "", room_no: "" });
    const [suggestResults, setSuggestResults] = useState(null);
    const [suggestLoading, setSuggestLoading] = useState(false);
    const [showSwap, setShowSwap] = useState(false);
    const [swapForm, setSwapForm] = useState({ slot_a_id: "", slot_b_id: "" });
    const [swapSaving, setSwapSaving] = useState(false);

    const runSuggest = async (e) => {
        e.preventDefault();
        if (!suggestForm.employee_id || !suggestForm.class_id) return;
        setSuggestLoading(true);
        try {
            const qs = new URLSearchParams({
                employee_id: suggestForm.employee_id,
                class_id: suggestForm.class_id,
                room_no: suggestForm.room_no || "",
            }).toString();
            const res = await fetch(`/timetable/suggest?${qs}`, { headers: { Accept: "application/json" } });
            if (res.ok) setSuggestResults(await res.json());
        } finally {
            setSuggestLoading(false);
        }
    };

    const runSwap = (e) => {
        e.preventDefault();
        if (!swapForm.slot_a_id || !swapForm.slot_b_id) return;
        setSwapSaving(true);
        router.post("/timetable/swap", swapForm, {
            preserveScroll: true,
            onFinish: () => setSwapSaving(false),
            onSuccess: () => {
                setShowSwap(false);
                setSwapForm({ slot_a_id: "", slot_b_id: "" });
            },
        });
    };
    const [bulkSelectedIds, setBulkSelectedIds] = useState(() => new Set());
    const [bulkSaving, setBulkSaving] = useState(false);
    const [bulkErrors, setBulkErrors] = useState({});
    const [bulkDay, setBulkDay] = useState("1");
    const [bulkStaff, setBulkStaff] = useState(
        isStaff
            ? String(user?.id ?? "")
            : employees?.[0]?.id
              ? String(employees[0].id)
              : "",
    );
    const makeBulkRow = (overrides = {}) => ({
        day_of_week: bulkDay || "1",
        period_no: "1",
        period_to: "",
        employee_id: isStaff ? String(user?.id ?? "") : bulkStaff || "",
        class_id: "",
        subject_id: "",
        semester: settings?.academic_semester || "Odd",
        room_no: "",
        is_split: false,
        combined_classes: [],
        combine_pick: "",
        ...overrides,
    });
    const [bulkRows, setBulkRows] = useState(() => [
        makeBulkRow({ period_no: "1" }),
        makeBulkRow({ period_no: "2" }),
    ]);
    const [edit, setEdit] = useState(null);
    const [editGroup, setEditGroup] = useState(null);
    const [combined, setCombined] = useState([]);
    const [addPick, setAddPick] = useState("");
    const [isSplit, setIsSplit] = useState(false);
    const [splitEntries, setSplitEntries] = useState([]);
    const [filters, setFilters] = useState({
        employee_id: isStaff
            ? String(user?.id)
            : employees?.length > 0
              ? String(employees[0].id)
              : "",
        class_id: "",
        day_of_week: "",
        room_no: "",
        status: "",
    });

    const defaults = {
        employee_id: isStaff ? String(user?.id ?? "") : "",
        class_id: "",
        subject_id: "",
        day_of_week: "",
        period_no: "",
        period_to: "",
        semester: settings?.academic_semester || "Odd",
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

    const mainClassId = watch("class_id");
    const mainSubjectId = watch("subject_id");
    const mainEmployeeId = watch("employee_id");
    const mainPeriodNo = watch("period_no");
    const mainPeriodTo = watch("period_to");

    useEffect(() => {
        if (mainPeriodTo && Number(mainPeriodTo) <= Number(mainPeriodNo || 0)) {
            setValue("period_to", "");
        }
    }, [mainPeriodNo, mainPeriodTo, setValue]);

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
        setIsSplit(false);
        setSplitEntries([]);
        setEdit(null);
        setEditGroup(null);
        setShow(true);
    };

    const openBulk = () => {
        const defaultEmp = isStaff
            ? String(user?.id ?? "")
            : filters.employee_id ||
              (employees?.[0]?.id ? String(employees[0].id) : "");
        const defaultDay = filters.day_of_week || "1";
        setBulkStaff(defaultEmp);
        setBulkDay(defaultDay);
        setBulkRows([
            makeBulkRow({
                day_of_week: defaultDay,
                period_no: "1",
                employee_id: defaultEmp,
            }),
            makeBulkRow({
                day_of_week: defaultDay,
                period_no: "2",
                employee_id: defaultEmp,
            }),
        ]);
        setBulkErrors({});
        setShowBulk(true);
    };

    const updateBulkRow = (idx, field, value) => {
        setBulkRows((prev) =>
            prev.map((r, i) => {
                if (i !== idx) return r;
                const next = { ...r, [field]: value };
                if (field === "employee_id") {
                    const assigned = staffSubjectMap?.[String(value)] || [];
                    if (
                        assigned.length > 0 &&
                        next.subject_id &&
                        !assigned.map(String).includes(String(next.subject_id))
                    ) {
                        next.subject_id = "";
                    }
                }
                if (
                    field === "period_no" &&
                    next.period_to &&
                    Number(next.period_to) <= Number(value)
                ) {
                    next.period_to = "";
                }
                if (field === "class_id" && value) {
                    next.combined_classes = (
                        next.combined_classes || []
                    ).filter((c) => String(c.class_id) !== String(value));
                }
                return next;
            }),
        );
        setBulkErrors((prev) => {
            const copy = { ...prev };
            delete copy[`entries.${idx}.${field}`];
            delete copy.entries;
            return copy;
        });
    };

    const addBulkCombinedClass = (idx, classId) => {
        if (!classId) return;
        setBulkRows((prev) =>
            prev.map((r, i) => {
                if (i !== idx) return r;
                const existing = r.combined_classes || [];
                if (
                    String(r.class_id) === String(classId) ||
                    existing.some((c) => String(c.class_id) === String(classId))
                ) {
                    return { ...r, combine_pick: "" };
                }
                return {
                    ...r,
                    combine_pick: "",
                    combined_classes: [
                        ...existing,
                        {
                            class_id: String(classId),
                            subject_id: r.subject_id || "",
                        },
                    ],
                };
            }),
        );
    };

    const updateBulkCombinedSubject = (idx, cIdx, subjectId) => {
        setBulkRows((prev) =>
            prev.map((r, i) => {
                if (i !== idx) return r;
                const list = [...(r.combined_classes || [])];
                list[cIdx] = {
                    ...list[cIdx],
                    subject_id: String(subjectId ?? ""),
                };
                return { ...r, combined_classes: list };
            }),
        );
    };

    const removeBulkCombinedClass = (idx, cIdx) => {
        setBulkRows((prev) =>
            prev.map((r, i) => {
                if (i !== idx) return r;
                return {
                    ...r,
                    combined_classes: (r.combined_classes || []).filter(
                        (_, j) => j !== cIdx,
                    ),
                };
            }),
        );
    };

    const addBulkRow = () => {
        setBulkRows((prev) => {
            const last = prev[prev.length - 1];
            const nextP =
                last?.period_no && Number(last.period_no) < periodsCount
                    ? String(Number(last.period_no) + 1)
                    : "1";
            return [
                ...prev,
                makeBulkRow({
                    day_of_week: last?.day_of_week || bulkDay || "1",
                    period_no: nextP,
                    employee_id: isStaff
                        ? String(user?.id ?? "")
                        : last?.employee_id || bulkStaff || "",
                }),
            ];
        });
    };

    const duplicateBulkRow = (idx) => {
        setBulkRows((prev) => {
            const src = prev[idx];
            const basePeriod = Number(src.period_to || src.period_no || 1);
            const nextP =
                basePeriod < periodsCount
                    ? String(basePeriod + 1)
                    : String(src.period_no || 1);
            const next = [...prev];
            next.splice(idx + 1, 0, {
                ...src,
                period_no: nextP,
                period_to: "",
                combine_pick: "",
                combined_classes: (src.combined_classes || []).map((c) => ({
                    ...c,
                })),
            });
            return next;
        });
    };

    const removeBulkRow = (idx) => {
        setBulkRows((prev) =>
            prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev,
        );
    };

    const fillDayForBulk = () => {
        const emp = isStaff ? String(user?.id ?? "") : bulkStaff;
        const d = bulkDay || "1";
        setBulkRows(
            PERIODS.map((p) =>
                makeBulkRow({
                    day_of_week: d,
                    period_no: String(p),
                    employee_id: emp,
                }),
            ),
        );
        setBulkErrors({});
    };

    const submitBulk = (e) => {
        e.preventDefault();
        const errs = {};
        const seenEmp = new Set();
        const seenClass = new Set();
        bulkRows.forEach((row, idx) => {
            const empId = isStaff ? String(user?.id ?? "") : row.employee_id;
            if (!row.day_of_week)
                errs[`entries.${idx}.day_of_week`] = "Day is required";
            if (!row.period_no)
                errs[`entries.${idx}.period_no`] = "Period is required";
            if (!empId)
                errs[`entries.${idx}.employee_id`] = "Staff is required";
            if (!row.class_id)
                errs[`entries.${idx}.class_id`] = "Class is required";
            if (!row.subject_id)
                errs[`entries.${idx}.subject_id`] = "Subject is required";

            const pFrom = Number(row.period_no || 0);
            const pTo = row.period_to ? Number(row.period_to) : pFrom;
            if (row.period_to && pTo <= pFrom) {
                errs[`entries.${idx}.period_to`] =
                    "Period To must be after Period";
            }

            const comb = row.combined_classes || [];
            if (comb.some((c) => !c.class_id || !c.subject_id)) {
                errs[`entries.${idx}.combined_classes`] =
                    "Each combined class must have a subject selected";
            }

            if (
                row.day_of_week &&
                pFrom > 0 &&
                pTo >= pFrom &&
                empId &&
                row.class_id
            ) {
                const allCids = [
                    String(row.class_id),
                    ...comb.map((c) => String(c.class_id)),
                ];
                for (let p = pFrom; p <= pTo; p++) {
                    const ek = `${empId}|${row.day_of_week}|${p}|${row.semester || "Odd"}`;
                    if (seenEmp.has(ek))
                        errs[`entries.${idx}.employee_id`] =
                            `Duplicate staff slot in batch (Period ${p})`;
                    seenEmp.add(ek);

                    allCids.forEach((cid) => {
                        const ck = row.is_split
                            ? `${cid}|${row.subject_id}|${row.day_of_week}|${p}|${row.semester || "Odd"}`
                            : `${cid}|${row.day_of_week}|${p}|${row.semester || "Odd"}`;
                        if (seenClass.has(ck))
                            errs[`entries.${idx}.class_id`] = row.is_split
                                ? `Duplicate class & subject slot in batch (Period ${p})`
                                : `Duplicate class slot in batch (Period ${p})`;
                        seenClass.add(ck);
                    });
                }
            }
        });
        if (Object.keys(errs).length > 0) {
            setBulkErrors(errs);
            return;
        }
        const entries = bulkRows.map((row) => ({
            day_of_week: row.day_of_week,
            period_no: row.period_no,
            period_to: row.period_to || null,
            employee_id: isStaff ? String(user?.id ?? "") : row.employee_id,
            class_id: row.class_id,
            subject_id: row.subject_id,
            semester: row.semester,
            room_no: row.room_no || null,
            is_split: Boolean(row.is_split),
            combined_classes: (row.combined_classes || []).map((c) => ({
                class_id: c.class_id,
                subject_id: c.subject_id || row.subject_id,
            })),
        }));
        setBulkSaving(true);
        router.post(
            "/timetable",
            { entries },
            {
                preserveState: true,
                onSuccess: () => {
                    setShowBulk(false);
                    setBulkErrors({});
                },
                onError: (serverErrors) => {
                    const mapped = {};
                    Object.entries(serverErrors).forEach(([k, msgs]) => {
                        mapped[k] = Array.isArray(msgs) ? msgs[0] : msgs;
                    });
                    setBulkErrors(mapped);
                },
                onFinish: () => setBulkSaving(false),
            },
        );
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
        setIsSplit(Boolean(primary.is_split));
        setSplitEntries([]);
        setEdit(s);
        setEditGroup(group);
        setShow(true);
    };

    const addSplitEntry = () => {
        setSplitEntries((prev) => [
            ...prev,
            { employee_id: "", subject_id: "" },
        ]);
    };

    const updateSplitEntry = (idx, field, value) => {
        setSplitEntries((prev) =>
            prev.map((row, i) => {
                if (i !== idx) return row;
                const next = { ...row, [field]: value };
                if (field === "employee_id") {
                    const opts = getSubjectOptionsForEmployee(value);
                    if (
                        next.subject_id &&
                        !opts.some(
                            (o) => String(o.value) === String(next.subject_id),
                        )
                    ) {
                        next.subject_id = "";
                    }
                    if (!next.subject_id && opts.length === 1) {
                        next.subject_id = String(opts[0].value);
                    }
                }
                return next;
            }),
        );
    };

    const removeSplitEntry = (idx) => {
        setSplitEntries((prev) => prev.filter((_, i) => i !== idx));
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
        const splitPayload =
            !edit && isSplit
                ? splitEntries.map((sp) => ({
                      employee_id: Number(sp.employee_id),
                      subject_id: Number(sp.subject_id),
                  }))
                : [];
        if (splitPayload.some((sp) => !sp.employee_id || !sp.subject_id)) {
            setError("split_entries", {
                message:
                    "Every split elective batch needs both a staff member and a subject selected",
            });
            return;
        }
        const payload = {
            ...formData,
            day_of_week: Number(formData.day_of_week),
            period_no: Number(formData.period_no),
            is_split: isSplit,
            split_entries: splitPayload.length ? splitPayload : [],
            combined_classes: combinedPayload.length ? combinedPayload : [],
        };
        const done = () => {
            setShow(false);
            setEdit(null);
            setEditGroup(null);
            setCombined([]);
            setIsSplit(false);
            setSplitEntries([]);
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

    const runBulkApproval = async (
        title,
        text,
        url,
        ids,
        confirmColor = "#198754",
        confirmText = "Confirm",
    ) => {
        if (!ids || ids.length === 0) return;
        const result = await showConfirmCustom({
            title,
            text,
            confirmColor,
            confirmText,
        });
        if (result.isConfirmed) {
            router.post(
                url,
                { ids },
                {
                    preserveState: true,
                    onSuccess: () => {
                        setShowBulkApprove(false);
                        setBulkSelectedIds(new Set());
                    },
                },
            );
        }
    };

    const roomOptions = useMemo(() => {
        const rooms = new Set();
        (slots || []).forEach((s) => {
            const r = String(s.room_no || "").trim();
            if (r) rooms.add(r);
        });
        return [...rooms]
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
            .map((r) => ({ value: r, label: `Room ${r}` }));
    }, [slots]);

    const filtered = useMemo(
        () =>
            (slots || []).filter(
                (s) =>
                    (!filters.employee_id ||
                        s.employee_id == filters.employee_id) &&
                    (!filters.class_id || s.class_id == filters.class_id) &&
                    (!filters.day_of_week ||
                        s.day_of_week == filters.day_of_week) &&
                    (!filters.room_no ||
                        String(s.room_no || "").trim().toLowerCase() ===
                            String(filters.room_no).trim().toLowerCase()) &&
                    (!filters.status || s.status === filters.status),
            ),
        [
            slots,
            filters.employee_id,
            filters.class_id,
            filters.day_of_week,
            filters.room_no,
            filters.status,
        ],
    );

    const approvablePendingSlots = useMemo(() => {
        if (!isApprover) return [];
        return filtered.filter((s) => {
            if (Number(s.employee_id) === Number(user?.id)) return false;
            if (isPrincipalAdmin) {
                return ["pending_hod", "pending_principal"].includes(s.status);
            }
            if (isHod) {
                if (s.status !== "pending_hod") return false;
                const managedIds = (
                    user?.managed_department_ids?.length
                        ? user.managed_department_ids
                        : user?.department_id
                          ? [user.department_id]
                          : []
                ).map(Number);
                if (s.employee?.department_id && managedIds.length > 0) {
                    return managedIds.includes(Number(s.employee.department_id));
                }
                return true;
            }
            return false;
        });
    }, [
        filtered,
        isApprover,
        isPrincipalAdmin,
        isHod,
        user?.id,
        user?.department_id,
        user?.managed_department_ids,
    ]);

    const openBulkApproveModal = () => {
        setBulkSelectedIds(new Set(approvablePendingSlots.map((s) => s.id)));
        setShowBulkApprove(true);
    };

    const toggleBulkSelectId = (id) => {
        setBulkSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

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
                periodTimingsMap={periodTimingsMap}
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
        filters.day_of_week ||
        filters.status,
    );
    const kpiStats = useMemo(() => {
        const subjectIds = new Set();
        const classIds = new Set();
        const occupiedCells = new Set();
        let combined = 0;
        let approved = 0;
        let pending = 0;
        let rejected = 0;

        filtered.forEach((s) => {
            if (s.subject_id) subjectIds.add(s.subject_id);
            if (s.class_id) classIds.add(s.class_id);
            occupiedCells.add(`${s.day_of_week}-${s.period_no}`);
            if (isCombinedSlot(s)) combined++;
            if (s.status === "approved") approved++;
            else if (
                s.status === "pending_hod" ||
                s.status === "pending_principal"
            )
                pending++;
            else if (s.status === "rejected") rejected++;
        });

        const weeklyCapacity = dayNames.length * PERIODS.length;
        const freePeriods = Math.max(0, weeklyCapacity - occupiedCells.size);

        return {
            totalHours: filtered.length,
            uniqueSubjects: subjectIds.size,
            uniqueClasses: classIds.size,
            combinedCount: combined,
            approvedCount: approved,
            pendingCount: pending,
            rejectedCount: rejected,
            freePeriods,
            weeklyCapacity,
        };
    }, [filtered, PERIODS.length, combinedLeaderIds]);

    const totalHours = kpiStats.totalHours;
    const combinedCount = kpiStats.combinedCount;

    return (
        <AuthenticatedLayout>
            <Head title="Timetable - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3 no-print">
                <div>
                    <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
                        <h4 className="fw-bold mb-0">
                            <i className="bi bi-calendar3-week me-2 text-primary"></i>
                            {emp
                                ? "Staff Timetable"
                                : cls
                                  ? "Class Timetable"
                                  : "Master Timetable"}
                        </h4>
                        <ShadcnBadge variant="default">
                            {activeSemester} Semester
                        </ShadcnBadge>
                        <ShadcnBadge variant="secondary">
                            {totalHours} slot{totalHours === 1 ? "" : "s"}
                            {combinedCount > 0
                                ? ` (${combinedCount} combined)`
                                : ""}
                        </ShadcnBadge>
                    </div>
                    <p className="text-muted small mb-0">
                        {emp ? (
                            <>
                                <i className="bi bi-person-badge me-1"></i>
                                Viewing weekly schedule for{" "}
                                <strong className="text-dark">
                                    {emp.name}
                                </strong>
                                {cls ? ` · Filtered by ${cls.label}` : ""}
                            </>
                        ) : cls ? (
                            <>
                                <i className="bi bi-mortarboard me-1"></i>
                                Viewing weekly schedule for{" "}
                                <strong className="text-dark">
                                    {cls.label}
                                </strong>
                            </>
                        ) : (
                            <>
                                <i className="bi bi-grid-3x3-gap me-1"></i>
                                View, schedule, and manage weekly timetable
                                slots across departments, staff, and classes.
                            </>
                        )}
                    </p>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    {hasActiveFilters && (
                        <Button
                            variant="outline-secondary"
                            size="sm"
                            onClick={() =>
                                setFilters({
                                    employee_id: isStaff
                                        ? String(user?.id)
                                        : "",
                                    class_id: "",
                                    day_of_week: "",
                                    status: "",
                                })
                            }
                        >
                            <i className="bi bi-x-circle me-1"></i>Clear Filters
                        </Button>
                    )}
                    {(canManage || isStaff) && (
                        <Button
                            variant="outline-primary"
                            size="sm"
                            onClick={openBulk}
                        >
                            <i className="bi bi-list-check me-1"></i>Bulk
                            Timetable
                        </Button>
                    )}
                    {canManage && (
                        <>
                            <Button
                                variant="outline-info"
                                size="sm"
                                onClick={() => {
                                    setSuggestResults(null);
                                    setShowSuggest(true);
                                }}
                            >
                                <i className="bi bi-lightbulb me-1"></i>Suggest Slot
                            </Button>
                            <Button
                                variant="outline-secondary"
                                size="sm"
                                onClick={() => setShowSwap(true)}
                            >
                                <i className="bi bi-arrow-left-right me-1"></i>Swap Slots
                            </Button>
                            <Button
                                variant="primary"
                                size="sm"
                                onClick={() => openCreate(1, 1)}
                            >
                                <i className="bi bi-plus-lg me-1"></i>Add Slot
                            </Button>
                        </>
                    )}
                    <a
                        href="/public/timetables"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm btn-outline-dark"
                        title="Open printable Public Timetable QR Boards"
                    >
                        <i className="bi bi-qr-code me-1"></i>QR Boards
                    </a>
                    <a
                        href={`/timetable/export-ics${filters.employee_id ? `?employee_id=${encodeURIComponent(filters.employee_id)}` : ""}`}
                        className="btn btn-outline-success btn-sm"
                        title="Export weekly timetable to Google / Outlook / Apple Calendar (.ics)"
                    >
                        <i className="bi bi-calendar-plus me-1"></i>Export .ics
                    </a>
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

            <Row className="g-3 mb-3 no-print">
                <Col xs={6} md={3}>
                    <Card className="stat-card h-100">
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-primary bg-opacity-10 text-primary">
                                <i className="bi bi-clock-history"></i>
                            </div>
                            <div className="stat-value">
                                {kpiStats.totalHours}
                            </div>
                            <p className="stat-label mb-0">Weekly Periods</p>
                            <small className="text-muted">
                                {kpiStats.approvedCount} approved
                            </small>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="stat-card h-100">
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-info bg-opacity-10 text-info">
                                <i className="bi bi-book"></i>
                            </div>
                            <div className="stat-value">
                                {kpiStats.uniqueSubjects}
                            </div>
                            <p className="stat-label mb-0">Subjects</p>
                            <small className="text-muted">
                                In current view
                            </small>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="stat-card h-100">
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-success bg-opacity-10 text-success">
                                <i className="bi bi-mortarboard"></i>
                            </div>
                            <div className="stat-value">
                                {kpiStats.uniqueClasses}
                            </div>
                            <p className="stat-label mb-0">Classes</p>
                            <small className="text-muted">
                                {kpiStats.combinedCount} combined slot
                                {kpiStats.combinedCount === 1 ? "" : "s"}
                            </small>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="stat-card h-100">
                        <Card.Body className="text-center">
                            {emp || cls ? (
                                <>
                                    <div className="stat-icon bg-warning bg-opacity-10 text-warning">
                                        <i className="bi bi-hourglass-split"></i>
                                    </div>
                                    <div className="stat-value">
                                        {kpiStats.freePeriods}
                                    </div>
                                    <p className="stat-label mb-0">
                                        Free Periods
                                    </p>
                                    <small className="text-muted">
                                        Out of {kpiStats.weeklyCapacity} weekly
                                        slots
                                    </small>
                                </>
                            ) : (
                                <>
                                    <div className="stat-icon bg-warning bg-opacity-10 text-warning">
                                        <i className="bi bi-shield-check"></i>
                                    </div>
                                    <div className="stat-value">
                                        {kpiStats.pendingCount}
                                    </div>
                                    <p className="stat-label mb-0">
                                        Pending Approval
                                    </p>
                                    <small className="text-muted">
                                        {kpiStats.rejectedCount} rejected
                                    </small>
                                </>
                            )}
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <ShadcnCard>
                <CardContent className="pt-4">
                    <div className="bg-light border rounded-3 p-3 mb-3 no-print">
                        <Row className="g-2 align-items-center">
                            {!isStaff && (
                                <>
                                    <Col md={3}>
                                        <Select2
                                            value={filters.employee_id}
                                            onChange={(v) =>
                                                setFilters((f) => ({
                                                    ...f,
                                                    employee_id: v,
                                                    room_no: v ? "" : f.room_no,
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
                                                    room_no: v ? "" : f.room_no,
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
                                                label: `Day ${d}`,
                                            }))}
                                            placeholder="All Days"
                                        />
                                    </Col>
                                    <Col md={3}>
                                        <Select2
                                            value={filters.room_no}
                                            onChange={(v) =>
                                                setFilters((f) => ({
                                                    ...f,
                                                    room_no: v || "",
                                                    ...(v ? { employee_id: "", class_id: "" } : {}),
                                                }))
                                            }
                                            options={roomOptions}
                                            placeholder="All Rooms / Labs"
                                            isClearable
                                        />
                                    </Col>
                                </>
                            )}
                        </Row>
                        <div className="d-flex flex-wrap align-items-center gap-2 mt-2 pt-2 border-top">
                            <span className="text-muted small fw-semibold me-1">
                                <i className="bi bi-funnel me-1"></i>Status:
                            </span>
                            {[
                                { value: "", label: "All" },
                                { value: "approved", label: "Approved" },
                                { value: "pending_hod", label: "Pending HOD" },
                                {
                                    value: "pending_principal",
                                    label: "Pending Principal",
                                },
                                { value: "rejected", label: "Rejected" },
                            ].map((opt) => (
                                <Button
                                    key={opt.value || "all"}
                                    size="sm"
                                    variant={
                                        filters.status === opt.value
                                            ? "primary"
                                            : "outline-secondary"
                                    }
                                    className="rounded-pill px-3 py-0"
                                    style={{
                                        fontSize: "12px",
                                        lineHeight: "24px",
                                    }}
                                    onClick={() =>
                                        setFilters((f) => ({
                                            ...f,
                                            status: opt.value,
                                        }))
                                    }
                                >
                                    {opt.label}
                                </Button>
                            ))}
                        </div>
                    </div>

                    {isApprover && approvablePendingSlots.length > 0 && (
                        <div className="alert alert-light border d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 px-3 mb-3 no-print">
                            <div className="small">
                                <i className="bi bi-check2-square text-primary me-1"></i>
                                <strong>{approvablePendingSlots.length}</strong>{" "}
                                pending timetable slot(s) in current view
                            </div>
                            <div className="d-flex flex-wrap gap-2">
                                {isHod && (
                                    <Button
                                        size="sm"
                                        variant="success"
                                        onClick={() =>
                                            runBulkApproval(
                                                "Forward All to Principal?",
                                                `Forward ${approvablePendingSlots.length} pending timetable slot(s) to Principal?`,
                                                "/timetable/bulk-approve-hod",
                                                approvablePendingSlots.map(
                                                    (s) => s.id,
                                                ),
                                                "#198754",
                                                "Forward All",
                                            )
                                        }
                                    >
                                        <i className="bi bi-send-check me-1"></i>
                                        Forward All (
                                        {approvablePendingSlots.length})
                                    </Button>
                                )}
                                {isPrincipalAdmin && (
                                    <Button
                                        size="sm"
                                        variant="success"
                                        onClick={() =>
                                            runBulkApproval(
                                                "Approve All Pending Slots?",
                                                `Approve ${approvablePendingSlots.length} pending timetable slot(s)?`,
                                                "/timetable/bulk-approve-principal",
                                                approvablePendingSlots.map(
                                                    (s) => s.id,
                                                ),
                                                "#198754",
                                                "Approve All",
                                            )
                                        }
                                    >
                                        <i className="bi bi-check-all me-1"></i>
                                        Approve All (
                                        {approvablePendingSlots.length})
                                    </Button>
                                )}
                                <Button
                                    size="sm"
                                    variant="outline-primary"
                                    onClick={openBulkApproveModal}
                                >
                                    <i className="bi bi-list-check me-1"></i>
                                    Select &amp; Approve
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline-danger"
                                    onClick={() =>
                                        runBulkApproval(
                                            "Reject All Pending Slots?",
                                            `Reject ${approvablePendingSlots.length} pending timetable slot(s)?`,
                                            "/timetable/bulk-reject",
                                            approvablePendingSlots.map(
                                                (s) => s.id,
                                            ),
                                            "#dc3545",
                                            "Reject All",
                                        )
                                    }
                                >
                                    <i className="bi bi-x-circle me-1"></i>
                                    Reject All
                                </Button>
                            </div>
                        </div>
                    )}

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
                            <ShadcnBadge className="!text-[10px] !px-1.5 !py-0 bg-amber-100 text-amber-800 border-amber-200 uppercase">
                                Split
                            </ShadcnBadge>
                            Split / Elective (same class, parallel papers)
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
                                <ShadcnBadge
                                    variant="warning"
                                    className="!text-[10px] !px-1.5 !py-0"
                                >
                                    Pending HOD
                                </ShadcnBadge>
                                Awaiting HOD approval
                            </span>
                        )}
                        {isHod && (
                            <span className="inline-flex items-center gap-1.5">
                                <ShadcnBadge
                                    variant="warning"
                                    className="!text-[10px] !px-1.5 !py-0"
                                >
                                    Pending HOD
                                </ShadcnBadge>
                                Click to forward to Principal
                            </span>
                        )}
                        {isPrincipalAdmin && (
                            <span className="inline-flex items-center gap-1.5">
                                <ShadcnBadge
                                    variant="default"
                                    className="!text-[10px] !px-1.5 !py-0"
                                >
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
                        <FormErrors errors={errors} />
                        <Row>
                            <Col md={edit ? 4 : 3}>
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
                            <Col md={edit ? 4 : 3}>
                                <Select2Field
                                    name="period_no"
                                    label="Period"
                                    control={control}
                                    errors={errors}
                                    options={PERIODS.map((p) => ({
                                        value: String(p),
                                        label: dayNames[p - 1] || String(p),
                                    }))}
                                    isClearable={false}
                                />
                            </Col>
                            {!edit && (
                                <Col md={3}>
                                    <Select2Field
                                        name="period_to"
                                        label="Period To (Lab)"
                                        control={control}
                                        errors={errors}
                                        options={PERIODS.filter(
                                            (p) =>
                                                p > Number(mainPeriodNo || 0),
                                        ).map((p) => ({
                                            value: String(p),
                                            label: dayNames[p - 1] || String(p),
                                        }))}
                                        placeholder="Single"
                                        isClearable={true}
                                    />
                                </Col>
                            )}
                            <Col md={edit ? 4 : 3}>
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
                                    options={getClassOptionsForEmployee(
                                        isStaff ? user?.id : mainEmployeeId,
                                        mainSubjectId,
                                    )}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={6}>
                                <Select2Field
                                    name="subject_id"
                                    label="Subject"
                                    control={control}
                                    errors={errors}
                                    options={getSubjectOptionsForEmployee(
                                        isStaff ? user?.id : mainEmployeeId,
                                    )}
                                    isClearable={false}
                                />
                            </Col>
                        </Row>

                        <hr />
                        <div className="mb-3">
                            <Form.Check
                                type="switch"
                                id="is_split_slot"
                                label="Split / Elective Slot (same class, parallel elective paper & staff in the same period)"
                                checked={isSplit}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setIsSplit(checked);
                                    if (!checked) setSplitEntries([]);
                                }}
                            />
                            {isSplit && !edit && (
                                <div className="mt-2 p-2 border rounded bg-light">
                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                        <span className="small fw-semibold text-secondary">
                                            Parallel Elective Papers (Optional —
                                            add more electives for this same
                                            class &amp; period now, or add them
                                            separately later)
                                        </span>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline-primary"
                                            onClick={addSplitEntry}
                                        >
                                            <i className="bi bi-plus-lg me-1"></i>
                                            Add Elective Paper
                                        </Button>
                                    </div>
                                    {errors.split_entries && (
                                        <div className="text-danger small mb-2">
                                            <i className="bi bi-exclamation-circle me-1"></i>
                                            {errors.split_entries.message}
                                        </div>
                                    )}
                                    {splitEntries.length === 0 ? (
                                        <div className="text-muted small">
                                            No extra elective added here. Saving
                                            with Split enabled allows another
                                            elective paper to be scheduled in
                                            this same class &amp; period.
                                        </div>
                                    ) : (
                                        splitEntries.map((sp, sIdx) => (
                                            <Row
                                                key={sIdx}
                                                className="g-2 align-items-center mb-2"
                                            >
                                                <Col md={5}>
                                                    <Select2
                                                        value={sp.employee_id}
                                                        onChange={(v) =>
                                                            updateSplitEntry(
                                                                sIdx,
                                                                "employee_id",
                                                                String(v ?? ""),
                                                            )
                                                        }
                                                        options={employees?.map(
                                                            (e) => ({
                                                                value: String(
                                                                    e.id,
                                                                ),
                                                                label: e.name,
                                                            }),
                                                        )}
                                                        placeholder="Select Elective Staff..."
                                                        isClearable={false}
                                                    />
                                                </Col>
                                                <Col md={6}>
                                                    <Select2
                                                        value={sp.subject_id}
                                                        onChange={(v) =>
                                                            updateSplitEntry(
                                                                sIdx,
                                                                "subject_id",
                                                                String(v ?? ""),
                                                            )
                                                        }
                                                        options={getSubjectOptionsForEmployee(
                                                            sp.employee_id,
                                                        )}
                                                        placeholder="Select Elective Subject..."
                                                        isClearable={false}
                                                    />
                                                </Col>
                                                <Col
                                                    md={1}
                                                    className="text-end"
                                                >
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline-danger"
                                                        onClick={() =>
                                                            removeSplitEntry(
                                                                sIdx,
                                                            )
                                                        }
                                                    >
                                                        <i className="bi bi-x-lg"></i>
                                                    </Button>
                                                </Col>
                                            </Row>
                                        ))
                                    )}
                                </div>
                            )}
                        </div>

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

            <Modal show={showBulk} onHide={() => setShowBulk(false)} size="xl">
                <Modal.Header closeButton>
                    <Modal.Title>
                        <i className="bi bi-list-check me-2"></i>Bulk Timetable
                        Entry
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitBulk}>
                    <Modal.Body>
                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 p-2 mb-3 rounded bg-light border">
                            <div className="d-flex flex-wrap align-items-center gap-2">
                                <span className="small fw-semibold text-muted">
                                    Quick Fill:
                                </span>
                                <div style={{ width: "130px" }}>
                                    <Select2
                                        value={bulkDay}
                                        onChange={(v) =>
                                            setBulkDay(String(v || "1"))
                                        }
                                        options={dayNames.map((d, i) => ({
                                            value: String(i + 1),
                                            label: `Day ${d}`,
                                        }))}
                                        isClearable={false}
                                    />
                                </div>
                                {!isStaff && (
                                    <div style={{ width: "230px" }}>
                                        <Select2
                                            value={bulkStaff}
                                            onChange={(v) =>
                                                setBulkStaff(String(v ?? ""))
                                            }
                                            options={(employees || []).map(
                                                (emp) => ({
                                                    value: String(emp.id),
                                                    label: emp.name,
                                                }),
                                            )}
                                            placeholder="Select Staff..."
                                            isClearable
                                        />
                                    </div>
                                )}
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline-info"
                                    onClick={fillDayForBulk}
                                >
                                    <i className="bi bi-calendar-week me-1"></i>
                                    Fill Periods I–
                                    {dayNames[periodsCount - 1] || periodsCount}
                                </Button>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline-primary"
                                onClick={addBulkRow}
                            >
                                <i className="bi bi-plus-lg me-1"></i>Add Row (
                                {bulkRows.length})
                            </Button>
                        </div>

                        {Object.keys(bulkErrors).length > 0 && (
                            <div className="alert alert-danger py-2 small">
                                <div className="fw-semibold mb-1">
                                    {bulkErrors.entries ||
                                        "Please fix the highlighted fields or schedule conflicts before saving:"}
                                </div>
                                <ul className="mb-0 ps-3">
                                    {Object.entries(bulkErrors)
                                        .filter(([k]) => k !== "entries")
                                        .map(([k, msg]) => {
                                            const m = k.match(
                                                /^entries\.(\d+)\.(.+)$/,
                                            );
                                            const prefix = m
                                                ? `Slot #${Number(m[1]) + 1}: `
                                                : "";
                                            return (
                                                <li key={k}>
                                                    {prefix}
                                                    {msg}
                                                </li>
                                            );
                                        })}
                                </ul>
                            </div>
                        )}

                        {bulkRows.map((row, idx) => {
                            const rowHasError = Object.keys(bulkErrors).some(
                                (k) => k.startsWith(`entries.${idx}.`),
                            );
                            return (
                                <div
                                    key={idx}
                                    className={`border rounded p-3 mb-2 ${rowHasError ? "border-danger bg-danger bg-opacity-10" : "bg-white"}`}
                                >
                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                        <Badge
                                            bg={
                                                rowHasError
                                                    ? "danger"
                                                    : "secondary"
                                            }
                                        >
                                            Slot #{idx + 1}
                                        </Badge>
                                        <div className="d-flex gap-1">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline-secondary"
                                                onClick={() =>
                                                    duplicateBulkRow(idx)
                                                }
                                                title="Duplicate slot for next period"
                                            >
                                                <i className="bi bi-files me-1"></i>
                                                Duplicate
                                            </Button>
                                            {bulkRows.length > 1 && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline-danger"
                                                    onClick={() =>
                                                        removeBulkRow(idx)
                                                    }
                                                    title="Remove slot"
                                                >
                                                    <i className="bi bi-trash"></i>
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                    <Row className="g-2">
                                        <Col md={2}>
                                            <Form.Label className="small mb-1">
                                                Day *
                                            </Form.Label>
                                            <Select2
                                                value={row.day_of_week}
                                                onChange={(v) =>
                                                    updateBulkRow(
                                                        idx,
                                                        "day_of_week",
                                                        String(v ?? ""),
                                                    )
                                                }
                                                options={dayNames.map(
                                                    (d, i) => ({
                                                        value: String(i + 1),
                                                        label: `Day ${d}`,
                                                    }),
                                                )}
                                                isClearable={false}
                                            />
                                            {bulkErrors[
                                                `entries.${idx}.day_of_week`
                                            ] && (
                                                <div className="invalid-feedback d-block">
                                                    {
                                                        bulkErrors[
                                                            `entries.${idx}.day_of_week`
                                                        ]
                                                    }
                                                </div>
                                            )}
                                        </Col>
                                        <Col md={2}>
                                            <Form.Label className="small mb-1">
                                                Period *
                                            </Form.Label>
                                            <Select2
                                                value={row.period_no}
                                                onChange={(v) =>
                                                    updateBulkRow(
                                                        idx,
                                                        "period_no",
                                                        String(v ?? ""),
                                                    )
                                                }
                                                options={PERIODS.map((p) => ({
                                                    value: String(p),
                                                    label:
                                                        dayNames[p - 1] ||
                                                        String(p),
                                                }))}
                                                isClearable={false}
                                            />
                                            {bulkErrors[
                                                `entries.${idx}.period_no`
                                            ] && (
                                                <div className="invalid-feedback d-block">
                                                    {
                                                        bulkErrors[
                                                            `entries.${idx}.period_no`
                                                        ]
                                                    }
                                                </div>
                                            )}
                                        </Col>
                                        <Col md={2}>
                                            <Form.Label className="small mb-1">
                                                Period To (Lab)
                                            </Form.Label>
                                            <Select2
                                                value={row.period_to}
                                                onChange={(v) =>
                                                    updateBulkRow(
                                                        idx,
                                                        "period_to",
                                                        String(v ?? ""),
                                                    )
                                                }
                                                options={PERIODS.filter(
                                                    (p) =>
                                                        p >
                                                        Number(
                                                            row.period_no || 0,
                                                        ),
                                                ).map((p) => ({
                                                    value: String(p),
                                                    label:
                                                        dayNames[p - 1] ||
                                                        String(p),
                                                }))}
                                                placeholder="Single"
                                                isDisabled={
                                                    !row.period_no ||
                                                    Number(row.period_no) >=
                                                        periodsCount
                                                }
                                                isClearable
                                            />
                                            {bulkErrors[
                                                `entries.${idx}.period_to`
                                            ] && (
                                                <div className="invalid-feedback d-block">
                                                    {
                                                        bulkErrors[
                                                            `entries.${idx}.period_to`
                                                        ]
                                                    }
                                                </div>
                                            )}
                                        </Col>
                                        <Col md={3}>
                                            <Form.Label className="small mb-1">
                                                Staff *
                                            </Form.Label>
                                            <Select2
                                                value={
                                                    isStaff
                                                        ? String(user?.id ?? "")
                                                        : row.employee_id
                                                }
                                                onChange={(v) =>
                                                    updateBulkRow(
                                                        idx,
                                                        "employee_id",
                                                        String(v ?? ""),
                                                    )
                                                }
                                                options={(employees || []).map(
                                                    (emp) => ({
                                                        value: String(emp.id),
                                                        label: emp.name,
                                                    }),
                                                )}
                                                placeholder="Select Staff..."
                                                isDisabled={isStaff}
                                                isClearable={false}
                                            />
                                            {bulkErrors[
                                                `entries.${idx}.employee_id`
                                            ] && (
                                                <div className="invalid-feedback d-block">
                                                    {
                                                        bulkErrors[
                                                            `entries.${idx}.employee_id`
                                                        ]
                                                    }
                                                </div>
                                            )}
                                        </Col>
                                        <Col md={3}>
                                            <Form.Label className="small mb-1">
                                                Semester
                                            </Form.Label>
                                            <Select2
                                                value={row.semester}
                                                onChange={(v) =>
                                                    updateBulkRow(
                                                        idx,
                                                        "semester",
                                                        String(v || "Odd"),
                                                    )
                                                }
                                                options={[
                                                    {
                                                        value: "Odd",
                                                        label: "Odd",
                                                    },
                                                    {
                                                        value: "Even",
                                                        label: "Even",
                                                    },
                                                ]}
                                                isClearable={false}
                                            />
                                        </Col>
                                        <Col md={4}>
                                            <Form.Label className="small mb-1">
                                                Primary Class *
                                            </Form.Label>
                                            <Select2
                                                value={row.class_id}
                                                onChange={(v) =>
                                                    updateBulkRow(
                                                        idx,
                                                        "class_id",
                                                        String(v ?? ""),
                                                    )
                                                }
                                                options={getClassOptionsForEmployee(
                                                    isStaff
                                                        ? user?.id
                                                        : row.employee_id,
                                                    row.subject_id,
                                                ).map((c) => ({
                                                    value: String(c.value),
                                                    label: c.label,
                                                }))}
                                                placeholder="Select Class..."
                                                isClearable={false}
                                            />
                                            {bulkErrors[
                                                `entries.${idx}.class_id`
                                            ] && (
                                                <div className="invalid-feedback d-block">
                                                    {
                                                        bulkErrors[
                                                            `entries.${idx}.class_id`
                                                        ]
                                                    }
                                                </div>
                                            )}
                                        </Col>
                                        <Col md={5}>
                                            <Form.Label className="small mb-1">
                                                Subject *
                                            </Form.Label>
                                            <Select2
                                                value={row.subject_id}
                                                onChange={(v) =>
                                                    updateBulkRow(
                                                        idx,
                                                        "subject_id",
                                                        String(v ?? ""),
                                                    )
                                                }
                                                options={getSubjectOptionsForEmployee(
                                                    isStaff
                                                        ? user?.id
                                                        : row.employee_id,
                                                )}
                                                placeholder="Select Subject..."
                                                isClearable={false}
                                            />
                                            {bulkErrors[
                                                `entries.${idx}.subject_id`
                                            ] && (
                                                <div className="invalid-feedback d-block">
                                                    {
                                                        bulkErrors[
                                                            `entries.${idx}.subject_id`
                                                        ]
                                                    }
                                                </div>
                                            )}
                                        </Col>
                                        {settings?.field_timetable_room_no_enabled !== false && (
                                            <Col md={3}>
                                                <Form.Label className="small mb-1">
                                                    Room No
                                                </Form.Label>
                                                <Form.Control
                                                    type="text"
                                                    placeholder="Optional (e.g. Lab 2)"
                                                    value={row.room_no}
                                                    onChange={(e) =>
                                                        updateBulkRow(
                                                            idx,
                                                            "room_no",
                                                            e.target.value,
                                                        )
                                                    }
                                                />
                                            </Col>
                                        )}
                                    </Row>

                                    <div className="mt-2 pt-2 border-top">
                                        <div className="mb-2">
                                            <Form.Check
                                                type="switch"
                                                id={`bulk_split_${idx}`}
                                                label="Split / Elective Slot (allow parallel elective subject in the same class & period)"
                                                checked={Boolean(row.is_split)}
                                                onChange={(e) =>
                                                    updateBulkRow(
                                                        idx,
                                                        "is_split",
                                                        e.target.checked,
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                                            <span className="small fw-semibold text-muted">
                                                <i className="bi bi-link-45deg me-1"></i>
                                                Combined Classes (Optional)
                                            </span>
                                            <div style={{ width: "260px" }}>
                                                <Select2
                                                    value={row.combine_pick}
                                                    onChange={(v) =>
                                                        addBulkCombinedClass(
                                                            idx,
                                                            v,
                                                        )
                                                    }
                                                    options={(
                                                        allClasses ||
                                                        classes ||
                                                        []
                                                    )
                                                        .filter(
                                                            (c) =>
                                                                String(c.id) !==
                                                                    String(
                                                                        row.class_id,
                                                                    ) &&
                                                                !(
                                                                    row.combined_classes ||
                                                                    []
                                                                ).some(
                                                                    (cc) =>
                                                                        String(
                                                                            cc.class_id,
                                                                        ) ===
                                                                        String(
                                                                            c.id,
                                                                        ),
                                                                ),
                                                        )
                                                        .map((c) => ({
                                                            value: String(c.id),
                                                            label:
                                                                c.label ||
                                                                c.name,
                                                        }))}
                                                    placeholder="+ Add combined class..."
                                                    isClearable
                                                />
                                            </div>
                                        </div>
                                        {bulkErrors[
                                            `entries.${idx}.combined_classes`
                                        ] && (
                                            <div className="invalid-feedback d-block mb-1">
                                                {
                                                    bulkErrors[
                                                        `entries.${idx}.combined_classes`
                                                    ]
                                                }
                                            </div>
                                        )}
                                        {(row.combined_classes || []).length >
                                            0 && (
                                            <div className="d-flex flex-column gap-2">
                                                {row.combined_classes.map(
                                                    (cc, cIdx) => (
                                                        <Row
                                                            key={cIdx}
                                                            className="g-2 align-items-center bg-light rounded p-2 mx-0 border"
                                                        >
                                                            <Col
                                                                md={5}
                                                                className="small fw-semibold text-secondary text-truncate"
                                                            >
                                                                <i className="bi bi-mortarboard me-1"></i>
                                                                {getClassLabel(
                                                                    cc.class_id,
                                                                )}
                                                            </Col>
                                                            <Col md={6}>
                                                                <Select2
                                                                    value={
                                                                        cc.subject_id
                                                                    }
                                                                    onChange={(
                                                                        v,
                                                                    ) =>
                                                                        updateBulkCombinedSubject(
                                                                            idx,
                                                                            cIdx,
                                                                            v,
                                                                        )
                                                                    }
                                                                    options={
                                                                        subjectOptions
                                                                    }
                                                                    placeholder="Select subject for combined class..."
                                                                    isClearable={
                                                                        false
                                                                    }
                                                                />
                                                            </Col>
                                                            <Col
                                                                md={1}
                                                                className="text-end"
                                                            >
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline-danger"
                                                                    onClick={() =>
                                                                        removeBulkCombinedClass(
                                                                            idx,
                                                                            cIdx,
                                                                        )
                                                                    }
                                                                >
                                                                    <i className="bi bi-x-lg"></i>
                                                                </Button>
                                                            </Col>
                                                        </Row>
                                                    ),
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </Modal.Body>
                    <Modal.Footer className="d-flex justify-content-between">
                        <Button
                            type="button"
                            variant="outline-primary"
                            onClick={addBulkRow}
                        >
                            <i className="bi bi-plus-lg me-1"></i>Add Another
                            Slot
                        </Button>
                        <div className="d-flex gap-2">
                            <Button
                                variant="secondary"
                                onClick={() => setShowBulk(false)}
                                disabled={bulkSaving}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                disabled={bulkSaving}
                            >
                                {bulkSaving
                                    ? "Saving..."
                                    : `Save ${bulkRows.length} Slots`}
                            </Button>
                        </div>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal
                show={showBulkApprove}
                onHide={() => setShowBulkApprove(false)}
                size="lg"
            >
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-check2-square me-2 text-primary"></i>
                        Bulk Timetable Approval ({bulkSelectedIds.size}{" "}
                        selected)
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body style={{ maxHeight: "65vh", overflowY: "auto" }}>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="small text-muted">
                            Select the pending timetable slots you want to
                            approve, forward, or reject.
                        </span>
                        <div className="d-flex gap-2">
                            <Button
                                size="sm"
                                variant="outline-secondary"
                                onClick={() =>
                                    setBulkSelectedIds(
                                        new Set(
                                            approvablePendingSlots.map(
                                                (s) => s.id,
                                            ),
                                        ),
                                    )
                                }
                            >
                                Select All
                            </Button>
                            <Button
                                size="sm"
                                variant="outline-secondary"
                                onClick={() => setBulkSelectedIds(new Set())}
                            >
                                Clear
                            </Button>
                        </div>
                    </div>
                    <Table
                        size="sm"
                        hover
                        responsive
                        className="align-middle mb-0"
                    >
                        <thead className="table-light">
                            <tr>
                                <th style={{ width: "36px" }}>
                                    <Form.Check
                                        type="checkbox"
                                        checked={
                                            approvablePendingSlots.length > 0 &&
                                            bulkSelectedIds.size ===
                                                approvablePendingSlots.length
                                        }
                                        onChange={(e) =>
                                            setBulkSelectedIds(
                                                e.target.checked
                                                    ? new Set(
                                                          approvablePendingSlots.map(
                                                              (s) => s.id,
                                                          ),
                                                      )
                                                    : new Set(),
                                            )
                                        }
                                    />
                                </th>
                                <th>Day / Period</th>
                                <th>Class</th>
                                <th>Subject</th>
                                <th>Staff</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {approvablePendingSlots.map((s) => (
                                <tr key={s.id}>
                                    <td>
                                        <Form.Check
                                            type="checkbox"
                                            checked={bulkSelectedIds.has(s.id)}
                                            onChange={() =>
                                                toggleBulkSelectId(s.id)
                                            }
                                        />
                                    </td>
                                    <td className="small">
                                        Day{" "}
                                        {dayNames[(s.day_of_week || 1) - 1] ||
                                            s.day_of_week}{" "}
                                        • P
                                        {dayNames[(s.period_no || 1) - 1] ||
                                            s.period_no}
                                    </td>
                                    <td className="small">
                                        {s.school_class?.name ||
                                            s.class?.name ||
                                            `#${s.class_id}`}
                                    </td>
                                    <td className="small">
                                        {s.subject?.name || `#${s.subject_id}`}
                                    </td>
                                    <td className="small">
                                        {s.employee?.name ||
                                            `#${s.employee_id}`}
                                    </td>
                                    <td>
                                        <Badge
                                            bg={
                                                s.status === "pending_principal"
                                                    ? "info"
                                                    : "warning"
                                            }
                                            text={
                                                s.status === "pending_hod"
                                                    ? "dark"
                                                    : undefined
                                            }
                                        >
                                            {s.status === "pending_principal"
                                                ? "Pending Principal"
                                                : "Pending HOD"}
                                        </Badge>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                </Modal.Body>
                <Modal.Footer className="d-flex justify-content-between">
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setShowBulkApprove(false)}
                    >
                        Close
                    </Button>
                    <div className="d-flex flex-wrap gap-2">
                        <Button
                            size="sm"
                            variant="danger"
                            disabled={bulkSelectedIds.size === 0}
                            onClick={() =>
                                runBulkApproval(
                                    "Reject Selected Slots?",
                                    `Reject ${bulkSelectedIds.size} selected timetable slot(s)?`,
                                    "/timetable/bulk-reject",
                                    [...bulkSelectedIds],
                                    "#dc3545",
                                    "Reject Selected",
                                )
                            }
                        >
                            Reject Selected ({bulkSelectedIds.size})
                        </Button>
                        {isHod && (
                            <Button
                                size="sm"
                                variant="success"
                                disabled={bulkSelectedIds.size === 0}
                                onClick={() =>
                                    runBulkApproval(
                                        "Forward Selected Slots?",
                                        `Forward ${bulkSelectedIds.size} selected timetable slot(s) to Principal?`,
                                        "/timetable/bulk-approve-hod",
                                        [...bulkSelectedIds],
                                        "#198754",
                                        "Forward Selected",
                                    )
                                }
                            >
                                Forward Selected ({bulkSelectedIds.size})
                            </Button>
                        )}
                        {isPrincipalAdmin && (
                            <Button
                                size="sm"
                                variant="success"
                                disabled={bulkSelectedIds.size === 0}
                                onClick={() =>
                                    runBulkApproval(
                                        "Approve Selected Slots?",
                                        `Approve ${bulkSelectedIds.size} selected timetable slot(s)?`,
                                        "/timetable/bulk-approve-principal",
                                        [...bulkSelectedIds],
                                        "#198754",
                                        "Approve Selected",
                                    )
                                }
                            >
                                Approve Selected ({bulkSelectedIds.size})
                            </Button>
                        )}
                    </div>
                </Modal.Footer>
            </Modal>

            <Modal show={showSuggest} onHide={() => setShowSuggest(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-lightbulb text-info me-2"></i>Suggest Free Timetable Slots
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={runSuggest}>
                    <Modal.Body>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Faculty *</Form.Label>
                            <Select2
                                value={suggestForm.employee_id}
                                onChange={(v) => setSuggestForm((f) => ({ ...f, employee_id: String(v ?? "") }))}
                                options={(employees || []).map((e) => ({ value: String(e.id), label: `${e.name} (${e.emp_id})` }))}
                                placeholder="Select faculty..."
                            />
                        </Form.Group>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Class *</Form.Label>
                            <Select2
                                value={suggestForm.class_id}
                                onChange={(v) => setSuggestForm((f) => ({ ...f, class_id: String(v ?? "") }))}
                                options={(classes || []).map((c) => ({ value: String(c.id), label: c.label }))}
                                placeholder="Select class..."
                            />
                        </Form.Group>
                        {settings?.field_timetable_room_no_enabled !== false && (
                            <Form.Group className="mb-3">
                                <Form.Label className="small fw-semibold">Room / Lab (optional)</Form.Label>
                                <Form.Control
                                    size="sm"
                                    placeholder="e.g. Lab 1, Room 204"
                                    value={suggestForm.room_no}
                                    onChange={(e) => setSuggestForm((f) => ({ ...f, room_no: e.target.value }))}
                                />
                            </Form.Group>
                        )}
                        {suggestResults && (
                            <div className="border rounded p-2 bg-light">
                                <div className="small mb-2">
                                    Faculty current load: <strong>{suggestResults.employee_hours} hr/week</strong> •{" "}
                                    <strong>{suggestResults.suggestions?.length || 0}</strong> clash-free slot(s):
                                </div>
                                <div className="d-flex flex-wrap gap-1" style={{ maxHeight: 180, overflowY: "auto" }}>
                                    {(suggestResults.suggestions || []).map((sg) => (
                                        <Button
                                            key={`${sg.day_of_week}-${sg.period_no}`}
                                            type="button"
                                            size="sm"
                                            variant="outline-success"
                                            onClick={() => {
                                                setShowSuggest(false);
                                                openCreate(sg.day_of_week, sg.period_no);
                                            }}
                                        >
                                            Day {dayNames[sg.day_of_week - 1] || sg.day_of_week} · P{sg.period_no}
                                        </Button>
                                    ))}
                                    {suggestResults.suggestions?.length === 0 && (
                                        <span className="text-muted small">No free slots match all constraints.</span>
                                    )}
                                </div>
                            </div>
                        )}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowSuggest(false)}>Close</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={suggestLoading || !suggestForm.employee_id || !suggestForm.class_id}>
                            {suggestLoading ? "Checking..." : "Find Free Slots"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal show={showSwap} onHide={() => setShowSwap(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-arrow-left-right text-primary me-2"></i>Quick Swap Two Timetable Slots
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={runSwap}>
                    <Modal.Body>
                        <div className="text-muted small mb-2">
                            Swaps the day &amp; period of two active slots atomically after checking for clashes.
                        </div>
                        <Form.Group className="mb-2">
                            <Form.Label className="small fw-semibold">Slot A *</Form.Label>
                            <Select2
                                value={swapForm.slot_a_id}
                                onChange={(v) => setSwapForm((f) => ({ ...f, slot_a_id: String(v ?? "") }))}
                                options={(slots || []).map((s) => ({
                                    value: String(s.id),
                                    label: `Day ${dayNames[(s.day_of_week || 1) - 1] || s.day_of_week} P${s.period_no} — ${s.employee?.name || ""} (${s.subject?.name || ""})`,
                                }))}
                                placeholder="Select first slot..."
                            />
                        </Form.Group>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Slot B *</Form.Label>
                            <Select2
                                value={swapForm.slot_b_id}
                                onChange={(v) => setSwapForm((f) => ({ ...f, slot_b_id: String(v ?? "") }))}
                                options={(slots || [])
                                    .filter((s) => String(s.id) !== swapForm.slot_a_id)
                                    .map((s) => ({
                                        value: String(s.id),
                                        label: `Day ${dayNames[(s.day_of_week || 1) - 1] || s.day_of_week} P${s.period_no} — ${s.employee?.name || ""} (${s.subject?.name || ""})`,
                                    }))}
                                placeholder="Select second slot..."
                            />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowSwap(false)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={swapSaving || !swapForm.slot_a_id || !swapForm.slot_b_id}>
                            {swapSaving ? "Swapping..." : "Swap Slots"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
