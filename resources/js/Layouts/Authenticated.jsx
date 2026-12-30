import { Link, usePage, router } from "@inertiajs/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Bell, BellRing, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import Swal from "sweetalert2";
import { toast } from "../Helpers/sweetAlert";
import { ShadcnBadge } from "../Components/ui/badge";

const DEFAULT_IDLE_TIMEOUT_MINUTES = 15;
const DEFAULT_WARNING_MINUTES_BEFORE = 1;

function IdleTimeout() {
    const { settings } = usePage().props;
    const idleMinutes =
        Number(settings?.idle_timeout_minutes) || DEFAULT_IDLE_TIMEOUT_MINUTES;
    const warningMinutes =
        Number(settings?.idle_warning_minutes) ||
        DEFAULT_WARNING_MINUTES_BEFORE;
    const idleRef = useRef(null);
    const warnedRef = useRef(false);

    useEffect(() => {
        const reset = () => {
            warnedRef.current = false;
            clearTimeout(idleRef.current);
            idleRef.current = setTimeout(onIdle, idleMinutes * 60 * 1000);
        };
        const onIdle = () => {
            if (!warnedRef.current) {
                warnedRef.current = true;
                toast.fire({
                    icon: "warning",
                    title: `You'll be logged out in ${warningMinutes} minute(s) due to inactivity.`,
                });
                idleRef.current = setTimeout(
                    logout,
                    warningMinutes * 60 * 1000,
                );
            }
        };
        const logout = () => {
            toast.close();
            Swal.fire({
                title: "Session Expired",
                text: "You were logged out due to inactivity.",
                icon: "info",
                confirmButtonText: "Sign in again",
                allowOutsideClick: false,
            }).then(() => {
                router.post("/logout");
            });
        };

        const events = [
            "mousemove",
            "keydown",
            "click",
            "scroll",
            "touchstart",
        ];
        events.forEach((ev) =>
            window.addEventListener(ev, reset, { passive: true }),
        );

        reset();
        return () => {
            clearTimeout(idleRef.current);
            events.forEach((ev) => window.removeEventListener(ev, reset));
        };
    }, [idleMinutes, warningMinutes]);

    return null;
}

const navigation = [
    // 1. Overview — daily entry points & live awareness
    { section: "Overview", roles: ["any"] },
    { name: "Dashboard", href: "/", icon: "speedometer2", module: "dashboard", roles: ["any"] },
    {
        name: "Command Center",
        href: "/command-center",
        icon: "radar",
        module: "command_center",
        roles: ["admin", "principal", "vice_principal", "hod"],
    },
    {
        name: "Approval Inbox",
        href: "/approvals",
        icon: "inbox",
        module: "approvals",
        roles: ["admin", "principal", "vice_principal", "hod"],
    },
    {
        name: "Ask Your Campus",
        href: "/ask-campus",
        icon: "stars",
        module: "ask_campus",
        roles: ["any"],
    },
    {
        name: "Circulars & Notices",
        href: "/notices",
        icon: "megaphone",
        module: "notices",
        roles: ["any"],
    },
    {
        name: "Live Pulse Board",
        href: "/public/live-pulse",
        icon: "broadcast",
        module: "live_pulse",
        roles: ["any"],
    },

    // 2. Timetable & Teaching — daily scheduling, exams & classroom execution
    { section: "Timetable & Teaching", roles: ["any"] },
    {
        name: "Timetable",
        href: "/timetable",
        icon: "calendar-week",
        module: "timetable",
        roles: ["any"],
    },
    {
        name: "Academic Calendar",
        href: "/academic-calendar",
        icon: "calendar2-week",
        module: "academic_calendar",
        roles: ["any"],
    },
    {
        name: "Substitution",
        href: "/substitution",
        icon: "arrow-repeat",
        module: "substitution",
        roles: ["admin", "principal", "vice_principal", "hod", "staff"],
    },
    {
        name: "Exams & Invigilation",
        href: "/exams",
        icon: "file-earmark-check",
        module: "exams",
        roles: ["any"],
    },
    {
        name: "Lesson Plan",
        href: "/lesson-plans",
        icon: "journal-text",
        module: "lesson_plans",
        roles: ["admin", "principal", "vice_principal", "hod", "staff"],
    },
    {
        name: "Lesson Report",
        href: "/lesson-reports",
        icon: "clipboard-data",
        module: "lesson_reports",
        roles: ["admin", "principal", "vice_principal", "hod", "staff"],
    },
    {
        name: "Syllabus Progress",
        href: "/syllabus-progress",
        icon: "graph-up-arrow",
        module: "syllabus_progress",
        roles: ["admin", "principal", "vice_principal", "hod", "staff"],
    },
    {
        name: "My Subjects",
        href: "/staff-subjects",
        icon: "diagram-3",
        module: "staff_subjects",
        roles: ["staff"],
    },
    {
        name: "Timetable Simulator",
        href: "/timetable-simulator",
        icon: "boxes",
        module: "timetable_simulator",
        roles: ["admin", "principal", "vice_principal", "hod"],
    },

    // 3. Academic Setup — master data & workload mapping
    { section: "Academic Setup", roles: ["admin", "principal", "vice_principal", "hod"] },
    {
        name: "Departments",
        href: "/departments",
        icon: "building",
        module: "departments",
        roles: ["admin", "principal", "vice_principal"],
    },
    {
        name: "Staff",
        href: "/employees",
        icon: "people",
        module: "employees",
        roles: ["admin", "principal", "vice_principal", "hod"],
    },
    {
        name: "Classes",
        href: "/classes",
        icon: "mortarboard",
        module: "classes",
        roles: ["admin", "principal", "vice_principal"],
    },
    {
        name: "Subjects",
        href: "/subjects",
        icon: "book",
        module: "subjects",
        roles: ["admin", "principal", "vice_principal", "hod"],
    },
    {
        name: "Staff Subjects",
        href: "/staff-subjects",
        icon: "diagram-3",
        module: "staff_subjects",
        roles: ["admin", "principal", "vice_principal", "hod"],
    },
    {
        name: "Common Papers",
        href: "/common-papers",
        icon: "globe2",
        module: "common_papers",
        roles: ["admin", "principal", "vice_principal"],
    },
    {
        name: "Workload",
        href: "/workload",
        icon: "bar-chart",
        module: "workload",
        roles: ["admin", "principal", "hod"],
    },

    // 4. Leave & Attendance — time off, attendance & monthly HR reports
    { section: "Leave & Attendance", roles: ["any"] },
    {
        name: "Attendance",
        href: "/attendance",
        icon: "fingerprint",
        module: "attendance",
        roles: ["any"],
    },
    { name: "Leave", href: "/leave", icon: "file-text", module: "leave", roles: ["any"] },
    {
        name: "Leave Calendar",
        href: "/leave-calendar",
        icon: "calendar-event",
        module: "leave_calendar",
        roles: ["admin", "principal", "vice_principal", "office_admin", "hod", "staff"],
    },
    {
        name: "Leave Balance",
        href: "/leave-balance",
        icon: "sliders",
        module: "leave_balance",
        roles: ["admin", "office_admin"],
    },
    {
        name: "Earned Leave",
        href: "/earned-leave",
        icon: "calendar-check",
        module: "earned_leave",
        roles: ["admin"],
    },
    {
        name: "Monthly Report",
        href: "/monthly-report",
        icon: "file-earmark-spreadsheet",
        module: "monthly_report",
        roles: ["admin", "principal", "vice_principal", "office_admin", "hod", "staff"],
    },

    // 5. Payroll & Appraisal — compensation, faculty growth & feedback
    { section: "Payroll & Appraisal", roles: ["any"] },
    {
        name: "Payroll",
        href: "/payroll",
        icon: "wallet2",
        module: "payroll",
        roles: ["admin", "office_admin", "principal"],
    },
    {
        name: "My Payslips",
        href: "/my-payslips",
        icon: "receipt",
        module: "my_payslips",
        roles: ["any"],
    },
    {
        name: "Faculty Appraisal",
        href: "/appraisal",
        icon: "award",
        module: "appraisal",
        roles: ["any"],
    },
    {
        name: "FDP & Research",
        href: "/research-fdp",
        icon: "journal-bookmark",
        module: "research_fdp",
        roles: ["any"],
    },
    {
        name: "Student Feedback",
        href: "/student-feedback",
        icon: "chat-square-heart",
        module: "student_feedback",
        roles: ["admin", "principal", "vice_principal", "hod", "staff"],
    },

    // 6. IQAC & Analytics — accreditation, OBE & campus intelligence
    { section: "IQAC & Analytics", roles: ["any"] },
    {
        name: "OBE / CO-PO",
        href: "/obe-mapping",
        icon: "grid-3x3-gap",
        module: "obe_mapping",
        roles: ["admin", "principal", "vice_principal", "hod", "staff"],
    },
    {
        name: "IQAC / NAAC Reports",
        href: "/iqac-reports",
        icon: "file-earmark-bar-graph",
        module: "iqac_reports",
        roles: ["admin", "principal", "vice_principal", "office_admin", "hod"],
    },
    {
        name: "Meetings & MoM",
        href: "/meetings",
        icon: "journal-richtext",
        module: "meetings",
        roles: ["admin", "principal", "vice_principal", "office_admin", "hod", "staff"],
    },
    {
        name: "IQAC Readiness",
        href: "/iqac-readiness",
        icon: "shield-check",
        module: "iqac_readiness",
        roles: ["admin", "principal", "vice_principal", "office_admin", "hod"],
    },
    {
        name: "Syllabus Drift",
        href: "/syllabus-drift",
        icon: "graph-down-arrow",
        module: "syllabus_drift",
        roles: ["admin", "principal", "vice_principal", "office_admin", "hod", "staff"],
    },
    {
        name: "Fairness Radar",
        href: "/fairness-radar",
        icon: "speedometer",
        module: "fairness_radar",
        roles: ["admin", "principal", "vice_principal", "office_admin", "hod"],
    },

    // 7. Campus & Resources — rooms, facilities & directory
    { section: "Campus & Resources", roles: ["any"] },
    {
        name: "Room Heatmap",
        href: "/room-heatmap",
        icon: "grid-3x2-gap",
        module: "room_heatmap",
        roles: ["any"],
    },
    {
        name: "Resource Booking",
        href: "/resource-booking",
        icon: "folder",
        module: "resource_booking",
        roles: ["hod", "staff"],
    },
    {
        name: "Booking Management",
        href: "/resource-booking/admin",
        icon: "clipboard-check",
        module: "booking_management",
        roles: ["admin", "principal", "office_admin"],
    },
    {
        name: "Resource Management",
        href: "/resources/manage",
        icon: "gear",
        module: "resources_manage",
        roles: ["admin"],
    },
    {
        name: "Staff Directory",
        href: "/directory",
        icon: "person-lines-fill",
        module: "directory",
        roles: ["any"],
    },
    {
        name: "Helpdesk",
        href: "/helpdesk",
        icon: "life-preserver",
        module: "helpdesk",
        roles: ["any"],
    },

    // 8. Digital Tools — AI assistant & certificates
    { section: "Digital Tools", roles: ["any"] },
    {
        name: "AI Copilot",
        href: "/ai-copilot",
        icon: "cpu",
        module: "ai_copilot",
        roles: ["admin", "principal", "vice_principal", "office_admin", "hod", "staff"],
    },
    {
        name: "Digital Certificates",
        href: "/documents",
        icon: "file-earmark-lock2",
        module: "documents_studio",
        roles: ["any"],
    },

    // 9. Administration — system configuration, governance & security
    { section: "Administration", roles: ["admin", "principal", "vice_principal"] },
    {
        name: "HOD Delegations",
        href: "/delegations",
        icon: "person-badge",
        module: "delegations",
        roles: ["admin", "principal", "vice_principal"],
    },
    {
        name: "Bulk Upload",
        href: "/bulk-upload",
        icon: "upload",
        module: "bulk_upload",
        roles: ["admin"],
    },
    {
        name: "Semester Rollover",
        href: "/semester-rollover",
        icon: "arrow-left-right",
        module: "semester_rollover",
        roles: ["admin"],
    },
    {
        name: "Settings",
        href: "/settings",
        icon: "sliders2",
        module: "settings",
        roles: ["admin"],
    },
    {
        name: "System Health",
        href: "/system-health",
        icon: "heart-pulse",
        module: "system_health",
        roles: ["admin"],
    },
    {
        name: "Audit Log",
        href: "/audit-log",
        icon: "clock-history",
        module: "audit_log",
        roles: ["admin"],
    },
    {
        name: "Login Attempts",
        href: "/login-attempts",
        icon: "shield-lock",
        module: "login_attempts",
        roles: ["admin"],
    },

    // 10. Account — personal profile & security
    { section: "Account", roles: ["any"] },
    {
        name: "My Profile",
        href: "/profile",
        icon: "person-circle",
        roles: ["any"],
    },
    {
        name: "Change Password",
        href: "/change-password",
        icon: "key",
        roles: ["any"],
    },
];

function hasAccess(user, roles, moduleKey = null, rbac = null, permissions = null) {
    if (moduleKey && permissions && typeof permissions[moduleKey] === "boolean") {
        return permissions[moduleKey];
    }
    if (moduleKey && rbac && Array.isArray(rbac[moduleKey])) {
        return rbac[moduleKey].includes(user?.role);
    }
    if (roles.includes("any")) return true;
    if (roles.includes("admin") && user?.role === "admin") return true;
    return roles.includes(user?.role);
}

function roleBadgeColor(role) {
    const colors = {
        admin: "#ef4444",
        principal: "#8b5cf6",
        vice_principal: "#a78bfa",
        hod: "#f59e0b",
    };
    return colors[role] || "#94a3b8";
}

function getPageTitle(path) {
    const titles = {
        "/": "Dashboard",
        "/departments": "Departments",
        "/employees": "Staff",
        "/classes": "Classes",
        "/subjects": "Subjects",
        "/timetable": "Timetable",
        "/academic-calendar": "Academic Calendar",
        "/attendance": "Biometric Attendance",
        "/notices": "Circulars & Notices",
        "/exams": "Exams & Invigilation",
        "/delegations": "Acting HOD Delegations",
        "/appraisal": "Faculty Appraisal",
        "/research-fdp": "FDP & Research Repository",
        "/obe-mapping": "OBE & CO-PO Mapping",
        "/iqac-reports": "IQAC / NAAC & AISHE Reports",
        "/meetings": "Meetings & Minutes (MoM)",
        "/student-feedback": "Student Feedback & ATR",
        "/command-center": "Zero-Free-Class Command Center",
        "/iqac-readiness": "NAAC / IQAC Readiness Detector",
        "/syllabus-drift": "Syllabus Drift Predictor",
        "/fairness-radar": "Fairness & Burnout Radar",
        "/timetable-simulator": "What-If Timetable Simulator",
        "/ask-campus": "Ask Your Campus",
        "/room-heatmap": "Room & Lab Occupancy Heatmap",
        "/documents": "Digital Certificate Studio",
        "/ai-copilot": "Pedagogical AI Copilot",
        "/directory": "Staff Directory",
        "/helpdesk": "IT & Maintenance Helpdesk",
        "/leave": "Leave",
        "/substitution": "Substitution",
        "/compensations": "Compensation",
        "/workload": "Workload",
        "/lesson-plans": "Lesson Plan",
        "/lesson-reports": "Lesson Report",
        "/syllabus-progress": "Syllabus Progress",
        "/monthly-report": "Monthly HR Report",
        "/payroll": "Payroll Management",
        "/payroll/structures": "Salary Structures",
        "/my-payslips": "My Payslips",
        "/leave-calendar": "Leave Calendar",
        "/semester-rollover": "Semester Rollover",
        "/system-health": "System Health & Backups",
        "/bulk-upload": "Bulk Upload",
        "/staff-subjects": "Staff Subjects",
        "/change-password": "Change Password",
        "/audit-log": "Audit Log",
        "/leave-balance": "Leave Balance",
        "/earned-leave": "Earned Leave",
        "/common-papers": "Common Papers",
        "/login-attempts": "Login Attempts",
        "/resource-booking": "Resource Booking",
        "/resource-booking/admin": "Booking Management",
        "/resources/manage": "Resource Management",
    };
    return titles[path] || "Dashboard";
}

function getPageIcon(path) {
    const icons = {
        "/": "house-door",
        "/departments": "building",
        "/employees": "people",
        "/classes": "mortarboard",
        "/subjects": "book",
        "/timetable": "calendar-week",
        "/academic-calendar": "calendar2-week",
        "/attendance": "fingerprint",
        "/notices": "megaphone",
        "/exams": "file-earmark-check",
        "/delegations": "person-badge",
        "/appraisal": "award",
        "/research-fdp": "journal-bookmark",
        "/obe-mapping": "grid-3x3-gap",
        "/iqac-reports": "file-earmark-bar-graph",
        "/meetings": "journal-richtext",
        "/student-feedback": "chat-square-heart",
        "/command-center": "radar",
        "/iqac-readiness": "shield-check",
        "/syllabus-drift": "graph-down-arrow",
        "/fairness-radar": "speedometer",
        "/timetable-simulator": "boxes",
        "/ask-campus": "stars",
        "/room-heatmap": "grid-3x2-gap",
        "/documents": "file-earmark-lock2",
        "/ai-copilot": "cpu",
        "/directory": "person-lines-fill",
        "/helpdesk": "life-preserver",
        "/leave": "file-text",
        "/substitution": "arrow-repeat",
        "/compensations": "arrow-left-right",
        "/workload": "bar-chart",
        "/lesson-plans": "journal-text",
        "/lesson-reports": "clipboard-data",
        "/syllabus-progress": "graph-up-arrow",
        "/monthly-report": "file-earmark-spreadsheet",
        "/payroll": "wallet2",
        "/payroll/structures": "sliders",
        "/my-payslips": "receipt",
        "/leave-calendar": "calendar-event",
        "/semester-rollover": "arrow-left-right",
        "/system-health": "heart-pulse",
        "/bulk-upload": "upload",
        "/staff-subjects": "diagram-3",
        "/change-password": "key",
        "/audit-log": "clock-history",
        "/leave-balance": "sliders",
        "/earned-leave": "calendar-check",
        "/common-papers": "globe2",
        "/login-attempts": "shield-lock",
        "/resource-booking": "folder",
        "/resource-booking/admin": "clipboard-check",
        "/resources/manage": "gear",
    };
    return icons[path] || "circle";
}

let savedSidebarScrollTop = 0;

function readStorage(key, fallback) {
    try {
        const val = localStorage.getItem(key);
        return val === null ? fallback : val;
    } catch {
        return fallback;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch {
        // ignore storage errors
    }
}

export default function AuthenticatedLayout({ children }) {
    const { auth, loginAlerts = [], settings, unreadNotificationsCount = 0 } = usePage().props;
    const url = usePage().url;
    const pathname = useMemo(() => (url || "/").split("?")[0].split("#")[0] || "/", [url]);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(() => readStorage("sidebar_collapsed", "0") === "1");
    const [collapsedSections, setCollapsedSections] = useState(() => {
        try {
            const parsed = JSON.parse(readStorage("sidebar_collapsed_sections", "[]"));
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    });
    const [railTooltip, setRailTooltip] = useState(null);
    const [pageBusy, setPageBusy] = useState(false);
    const [alertsDismissed, setAlertsDismissed] = useState(false);
    const [alertsCollapsed, setAlertsCollapsed] = useState(() => {
        try {
            return sessionStorage.getItem("iar_collapsed") === "1";
        } catch {
            return false;
        }
    });
    const [alertFilter, setAlertFilter] = useState("all");

    const toggleAlertsCollapsed = () => {
        setAlertsCollapsed((prev) => {
            const next = !prev;
            try {
                sessionStorage.setItem("iar_collapsed", next ? "1" : "0");
            } catch {
                // ignore storage errors
            }
            return next;
        });
    };
    const [notifOpen, setNotifOpen] = useState(false);
    const [notifItems, setNotifItems] = useState([]);
    const [notifLoading, setNotifLoading] = useState(false);
    const [unreadCount, setUnreadCount] = useState(Number(unreadNotificationsCount || 0));
    const [qsOpen, setQsOpen] = useState(false);
    const [qsQuery, setQsQuery] = useState("");
    const [qsRemote, setQsRemote] = useState([]);
    const [qsLoading, setQsLoading] = useState(false);
    const qsInputRef = useRef(null);
    const notifRef = useRef(null);

    useEffect(() => {
        const findSubmitButton = (form) => {
            if (!form) return null;
            const inner = form.querySelector(
                'button[type="submit"]:not([disabled]), input[type="submit"]:not([disabled])',
            );
            if (inner) return inner;
            if (form.id && typeof CSS !== "undefined" && CSS.escape) {
                return document.querySelector(
                    `button[type="submit"][form="${CSS.escape(form.id)}"]:not([disabled]), input[type="submit"][form="${CSS.escape(form.id)}"]:not([disabled])`,
                );
            }
            return null;
        };

        const isSaveableForm = (form) => {
            if (!form) return false;
            const method = (form.getAttribute("method") || "post").toLowerCase();
            if (method === "get") return false;
            const action = (form.getAttribute("action") || "").toLowerCase();
            if (action.includes("/logout")) return false;
            return true;
        };

        const onKey = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setQsOpen((o) => !o);
                return;
            }
            if (e.key === "Escape") {
                setQsOpen(false);
                setSidebarOpen(false);
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
                const tag = (e.target?.tagName || "").toLowerCase();
                const isEditable =
                    tag === "input" ||
                    tag === "textarea" ||
                    tag === "select" ||
                    e.target?.isContentEditable;
                if (!isEditable) {
                    e.preventDefault();
                    if (window.innerWidth <= 768) {
                        setSidebarOpen((prev) => !prev);
                    } else {
                        setCollapsed((prev) => {
                            const next = !prev;
                            writeStorage("sidebar_collapsed", next ? "1" : "0");
                            setRailTooltip(null);
                            return next;
                        });
                    }
                    return;
                }
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                if (e.defaultPrevented) return;

                // 1. Prefer top-most open modal form.
                const modals = document.querySelectorAll(".modal.show");
                const topModal = modals.length > 0 ? modals[modals.length - 1] : null;
                let targetForm = null;

                if (topModal) {
                    const modalForms = [...topModal.querySelectorAll("form")].filter(isSaveableForm);
                    targetForm = modalForms.find((f) => Boolean(findSubmitButton(f))) || modalForms[0] || null;
                }

                // 2. Otherwise use the focused element's form if saveable.
                if (!targetForm) {
                    const focusedForm = document.activeElement?.closest?.("form");
                    if (isSaveableForm(focusedForm)) {
                        targetForm = focusedForm;
                    }
                }

                // 3. Otherwise pick an explicit save-shortcut / main page form.
                if (!targetForm) {
                    const pageRoot = document.querySelector(".page-fade") || document;
                    const candidates = [
                        pageRoot.querySelector('form[data-save-shortcut="true"]'),
                        pageRoot.querySelector("form#settings-form"),
                        pageRoot.querySelector("form#profile-form"),
                        ...[...pageRoot.querySelectorAll("form")].filter(isSaveableForm),
                    ].filter(isSaveableForm);

                    targetForm = candidates.find((f) => Boolean(findSubmitButton(f))) || null;
                }

                if (!targetForm) return;

                e.preventDefault();
                const btn = findSubmitButton(targetForm);
                if (btn) {
                    if (typeof targetForm.requestSubmit === "function") {
                        try {
                            targetForm.requestSubmit(btn);
                        } catch {
                            btn.click();
                        }
                    } else {
                        btn.click();
                    }
                } else {
                    toast.fire({
                        icon: "info",
                        title: "Nothing ready to save right now.",
                    });
                }
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    useEffect(() => {
        if (qsOpen) {
            setTimeout(() => qsInputRef.current?.focus(), 40);
        } else {
            setQsQuery("");
            setQsRemote([]);
        }
    }, [qsOpen]);

    useEffect(() => {
        if (!qsOpen) return;
        const q = qsQuery.trim();
        if (q.length < 2) {
            setQsRemote([]);
            return;
        }
        const timer = setTimeout(async () => {
            setQsLoading(true);
            try {
                const res = await fetch(`/quick-search?q=${encodeURIComponent(q)}`, {
                    headers: { Accept: "application/json" },
                });
                if (res.ok) {
                    const json = await res.json();
                    setQsRemote(Array.isArray(json.results) ? json.results : []);
                }
            } catch {
                // ignore
            } finally {
                setQsLoading(false);
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [qsOpen, qsQuery]);
    const sidebarNavRef = useRef(null);
    const user = auth?.user;

    useEffect(() => {
        setUnreadCount(Number(unreadNotificationsCount || 0));
    }, [unreadNotificationsCount]);

    useEffect(() => {
        if (!notifOpen) return;
        const onClickOutside = (e) => {
            if (notifRef.current && !notifRef.current.contains(e.target)) {
                setNotifOpen(false);
            }
        };
        document.addEventListener("mousedown", onClickOutside);
        return () => document.removeEventListener("mousedown", onClickOutside);
    }, [notifOpen]);

    const getCsrfToken = () =>
        document.querySelector('meta[name="csrf-token"]')?.getAttribute("content") || "";

    const toggleNotifications = async () => {
        const next = !notifOpen;
        setNotifOpen(next);
        if (!next) return;
        setNotifLoading(true);
        try {
            const res = await fetch("/notifications", {
                headers: { Accept: "application/json" },
            });
            if (res.ok) {
                const json = await res.json();
                setNotifItems(Array.isArray(json.notifications) ? json.notifications : []);
                if (typeof json.unread_count === "number") {
                    setUnreadCount(json.unread_count);
                }
            }
        } catch {
            // Keep existing items if request fails.
        } finally {
            setNotifLoading(false);
        }
    };

    const openNotification = async (item) => {
        if (!item.is_read) {
            try {
                const res = await fetch(`/notifications/${item.id}/read`, {
                    method: "POST",
                    headers: {
                        Accept: "application/json",
                        "X-CSRF-TOKEN": getCsrfToken(),
                    },
                });
                if (res.ok) {
                    const json = await res.json();
                    setNotifItems((prev) =>
                        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)),
                    );
                    if (typeof json.unread_count === "number") {
                        setUnreadCount(json.unread_count);
                    }
                }
            } catch {
                // Ignore read-state failure and still navigate.
            }
        }
        setNotifOpen(false);
        if (item.href) {
            router.visit(item.href);
        }
    };

    const markAllNotificationsRead = async () => {
        try {
            const res = await fetch("/notifications/read-all", {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "X-CSRF-TOKEN": getCsrfToken(),
                },
            });
            if (res.ok) {
                setNotifItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
                setUnreadCount(0);
            }
        } catch {
            // Ignore network error.
        }
    };

    useEffect(() => {
        const navEl = sidebarNavRef.current;
        if (!navEl) return;
        navEl.scrollTop = savedSidebarScrollTop;
        const activeEl = navEl.querySelector("a.active");
        if (activeEl) {
            const navTop = navEl.scrollTop;
            const navBottom = navTop + navEl.clientHeight;
            const elTop = activeEl.offsetTop;
            const elBottom = elTop + activeEl.offsetHeight;
            if (elTop < navTop || elBottom > navBottom) {
                activeEl.scrollIntoView({ block: "nearest", behavior: "auto" });
                savedSidebarScrollTop = navEl.scrollTop;
            }
        }
    }, [url]);

    useEffect(() => {
        if (loginAlerts?.length > 0) {
            setAlertsDismissed(false);
        }
    }, [loginAlerts]);

    useEffect(() => {
        const offStart = router.on("start", () => setPageBusy(true));
        const offFinish = router.on("finish", () => setPageBusy(false));
        return () => {
            offStart();
            offFinish();
        };
    }, []);

    const toggleSidebar = () => setSidebarOpen((prev) => !prev);
    const toggleCollapsed = () => {
        setCollapsed((prev) => {
            const next = !prev;
            writeStorage("sidebar_collapsed", next ? "1" : "0");
            return next;
        });
        setRailTooltip(null);
    };

    const toggleSection = (sectionName) => {
        setCollapsedSections((prev) => {
            const isOpening = prev.includes(sectionName);
            const allSections = navGroups
                .map((g) => g.section)
                .filter(Boolean);
            const next = isOpening
                ? allSections.filter((s) => s !== sectionName)
                : [...prev, sectionName];
            writeStorage("sidebar_collapsed_sections", JSON.stringify(next));
            return next;
        });
    };

    const showRailTooltip = (e, label, sublabel = null) => {
        if (!collapsed || window.innerWidth <= 768) return;
        const rect = e.currentTarget.getBoundingClientRect();
        setRailTooltip({
            label,
            sublabel,
            top: rect.top + rect.height / 2,
            left: rect.right + 12,
        });
    };

    const hideRailTooltip = () => setRailTooltip(null);

    useEffect(() => {
        setRailTooltip(null);
    }, [url, collapsed]);

    useEffect(() => {
        if (!sidebarOpen) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, [sidebarOpen]);

    useEffect(() => {
        const onResize = () => {
            if (window.innerWidth > 768 && sidebarOpen) {
                setSidebarOpen(false);
            }
            if (window.innerWidth <= 768) {
                setRailTooltip(null);
            }
        };
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, [sidebarOpen]);

    const rbacPermissions = settings?.rbac_permissions;
    const effectivePermissions = auth?.permissions;
    const payrollEnabled = settings?.payroll_enabled !== false;
    const myPayslipsEnabled = settings?.my_payslips_enabled !== false;
    const visibleNav = useMemo(
        () =>
            navigation.filter((item) => {
                if (item.section) return true;
                if (item.href === "/approvals") {
                    return (
                        ["admin", "principal", "vice_principal", "hod"].includes(user?.role) ||
                        Boolean(user?.acts_as_hod)
                    );
                }
                if (item.name === "Staff Subjects" && user?.role === "staff") {
                    return false;
                }
                if (item.name === "My Subjects" && user?.role !== "staff") {
                    return false;
                }
                if (item.module === "payroll" && !payrollEnabled) {
                    return false;
                }
                if (item.module === "my_payslips" && !myPayslipsEnabled) {
                    return false;
                }
                const moduleFlags = {
                    // Overview & Alerts
                    "/command-center": "module_command_center_enabled",
                    "/ask-campus": "module_ask_campus_enabled",
                    "/notices": "module_notices_enabled",
                    "/public/live-pulse": "module_live_pulse_enabled",
                    // Timetable & Teaching
                    "/timetable": "module_timetable_enabled",
                    "/academic-calendar": "module_academic_calendar_enabled",
                    "/substitution": "module_substitution_enabled",
                    "/exams": "module_exams_enabled",
                    "/lesson-plans": "module_lesson_plans_enabled",
                    "/lesson-reports": "module_lesson_reports_enabled",
                    "/syllabus-progress": "module_syllabus_progress_enabled",
                    "/timetable-simulator": "module_simulator_enabled",
                    // Academic Setup
                    "/departments": "module_departments_enabled",
                    "/employees": "module_employees_enabled",
                    "/classes": "module_classes_enabled",
                    "/subjects": "module_subjects_enabled",
                    "/staff-subjects": "module_staff_subjects_enabled",
                    "/common-papers": "module_common_papers_enabled",
                    "/workload": "module_workload_enabled",
                    // Leave & Attendance
                    "/attendance": "module_attendance_enabled",
                    "/leave": "module_leave_enabled",
                    "/leave-calendar": "module_leave_calendar_enabled",
                    "/leave-balance": "module_leave_balance_enabled",
                    "/earned-leave": "module_earned_leave_enabled",
                    "/monthly-report": "module_monthly_report_enabled",
                    // Appraisal & Feedback
                    "/appraisal": "module_appraisal_enabled",
                    "/research-fdp": "module_research_fdp_enabled",
                    "/student-feedback": "module_feedback_enabled",
                    // IQAC & Analytics
                    "/obe-mapping": "module_obe_enabled",
                    "/iqac-reports": "module_iqac_reports_enabled",
                    "/meetings": "module_meetings_enabled",
                    "/iqac-readiness": "module_intelligence_enabled",
                    "/syllabus-drift": "module_intelligence_enabled",
                    "/fairness-radar": "module_intelligence_enabled",
                    // Campus & Resources
                    "/room-heatmap": "module_room_heatmap_enabled",
                    "/resource-booking": "module_resource_booking_enabled",
                    "/resource-booking/admin": "module_resource_booking_enabled",
                    "/resources/manage": "module_resource_booking_enabled",
                    "/directory": "module_directory_enabled",
                    "/helpdesk": "module_helpdesk_enabled",
                    // Digital Tools
                    "/ai-copilot": "module_ai_copilot_enabled",
                    "/documents": "module_documents_enabled",
                    // Administration
                    "/delegations": "module_delegations_enabled",
                    "/bulk-upload": "module_bulk_upload_enabled",
                    "/semester-rollover": "module_semester_rollover_enabled",
                    "/system-health": "module_system_health_enabled",
                    "/audit-log": "module_audit_log_enabled",
                    "/login-attempts": "module_login_attempts_enabled",
                };
                const flagKey = moduleFlags[item.href];
                if (flagKey && settings?.[flagKey] === false) {
                    return false;
                }
                return hasAccess(user, item.roles, item.module, rbacPermissions, effectivePermissions);
            }),
        [user?.role, user?.acts_as_hod, rbacPermissions, effectivePermissions, payrollEnabled, myPayslipsEnabled, settings],
    );

    const navGroups = useMemo(() => {
        const groups = [];
        let current = null;
        visibleNav.forEach((item) => {
            if (item.section) {
                current = { section: item.section, items: [] };
                groups.push(current);
            } else {
                if (!current) {
                    current = { section: null, items: [] };
                    groups.push(current);
                }
                current.items.push(item);
            }
        });
        return groups.filter((g) => g.items.length > 0);
    }, [visibleNav]);

    const activeHref = useMemo(() => {
        const allItems = navGroups.flatMap((g) => g.items);
        const exact = allItems.find((item) => item.href === pathname);
        if (exact) return exact.href;
        const prefixMatch = allItems
            .filter((item) => item.href !== "/" && pathname.startsWith(`${item.href}/`))
            .sort((a, b) => b.href.length - a.href.length)[0];
        return prefixMatch ? prefixMatch.href : pathname;
    }, [navGroups, pathname]);

    useEffect(() => {
        const activeGroup = navGroups.find(
            (g) => g.section && g.items.some((item) => item.href === activeHref),
        );
        if (!activeGroup) return;
        setCollapsedSections((prev) => {
            if (!prev.includes(activeGroup.section)) return prev;
            const next = prev.filter((s) => s !== activeGroup.section);
            writeStorage("sidebar_collapsed_sections", JSON.stringify(next));
            return next;
        });
    }, [activeHref, navGroups]);

    const qsPageMatches = useMemo(() => {
        const q = qsQuery.trim().toLowerCase();
        return visibleNav
            .filter((item) => !item.section && (!q || item.name.toLowerCase().includes(q) || item.href.toLowerCase().includes(q)))
            .slice(0, 8);
    }, [visibleNav, qsQuery]);

    const handleLogout = (e) => {
        e.preventDefault();
        router.post("/logout");
    };

    const userInitial = user?.name ? user.name.charAt(0).toUpperCase() : "?";
    const roleLabel = user?.role
        ?.replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());

    return (
        <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""} ${sidebarOpen ? "sidebar-mobile-open" : ""}`}>
            <IdleTimeout />
            <button
                type="button"
                className="sidebar-toggle"
                onClick={toggleSidebar}
                aria-label={sidebarOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={sidebarOpen}
            >
                {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div
                className={`sidebar-overlay ${sidebarOpen ? "show" : ""}`}
                onClick={() => setSidebarOpen(false)}
                aria-hidden="true"
            ></div>

            {railTooltip && collapsed && (
                <div
                    className="sidebar-rail-tooltip"
                    style={{ top: railTooltip.top, left: railTooltip.left }}
                    role="tooltip"
                >
                    <span className="sidebar-rail-tooltip-label">{railTooltip.label}</span>
                    {railTooltip.sublabel && (
                        <span className="sidebar-rail-tooltip-sub">{railTooltip.sublabel}</span>
                    )}
                </div>
            )}

            {pageBusy && (
                <div
                    className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
                    style={{
                        background: "rgba(15, 23, 42, 0.35)",
                        backdropFilter: "blur(2px)",
                        zIndex: 2000,
                    }}
                >
                    <div className="text-center">
                        <div
                            className="spinner-border text-light"
                            style={{ width: "3rem", height: "3rem" }}
                            role="status"
                        >
                            <span className="visually-hidden">Loading...</span>
                        </div>
                        <div className="mt-3 text-white fw-semibold small">
                            Loading, please wait…
                        </div>
                    </div>
                </div>
            )}

            <aside
                className={`sidebar ${sidebarOpen ? "open" : ""}`}
                aria-label="Primary navigation"
            >
                <div className="sidebar-header">
                    <div className="sidebar-header-row">
                        <Link
                            href="/"
                            className="brand"
                            onClick={() => {
                                if (window.innerWidth <= 768) setSidebarOpen(false);
                            }}
                            onMouseEnter={(e) => showRailTooltip(e, "Master Timetable", "Dashboard")}
                            onMouseLeave={hideRailTooltip}
                            onFocus={(e) => showRailTooltip(e, "Master Timetable", "Dashboard")}
                            onBlur={hideRailTooltip}
                        >
                            <span className="brand-logo">
                                <img
                                    src="/images/favicon.png"
                                    alt="Master Timetable Logo"
                                />
                            </span>
                            <span className="brand-text">Master Timetable</span>
                        </Link>
                        <button
                            type="button"
                            className="sidebar-mobile-close"
                            onClick={() => setSidebarOpen(false)}
                            aria-label="Close sidebar"
                        >
                            <X size={18} />
                        </button>
                    </div>
                    <div className="brand-sub">College Management System</div>
                </div>

                <nav
                    ref={sidebarNavRef}
                    className="sidebar-nav"
                    onScroll={(e) => {
                        savedSidebarScrollTop = e.currentTarget.scrollTop;
                        if (railTooltip) hideRailTooltip();
                    }}
                >
                    {navGroups.map((group, groupIdx) => {
                        const isSectionCollapsed =
                            !collapsed &&
                            Boolean(group.section) &&
                            collapsedSections.includes(group.section);
                        const hasActiveItem = group.items.some(
                            (item) => item.href === activeHref,
                        );

                        return (
                            <div
                                key={group.section || `group-${groupIdx}`}
                                className="sidebar-group"
                            >
                                {group.section && (
                                    <>
                                        <button
                                            type="button"
                                            className={`sidebar-section ${isSectionCollapsed ? "is-collapsed" : ""} ${hasActiveItem ? "has-active" : ""}`}
                                            onClick={() => toggleSection(group.section)}
                                            aria-expanded={!isSectionCollapsed}
                                        >
                                            <span className="sidebar-section-label">
                                                {group.section}
                                            </span>
                                            <span className="sidebar-section-meta">
                                                {isSectionCollapsed && (
                                                    <span className="sidebar-section-count">
                                                        {group.items.length}
                                                    </span>
                                                )}
                                                <ChevronDown
                                                    size={13}
                                                    className="sidebar-section-chevron"
                                                />
                                            </span>
                                        </button>
                                        <div
                                            className="sidebar-rail-divider"
                                            aria-hidden="true"
                                        />
                                    </>
                                )}
                                <div
                                    className={`sidebar-group-collapse ${isSectionCollapsed ? "is-collapsed" : ""}`}
                                >
                                    <div className="sidebar-group-inner">
                                        {group.items.map((item) => {
                                            const isActive = item.href === activeHref;
                                            return (
                                                <Link
                                                    key={item.name}
                                                    href={item.href}
                                                    className={isActive ? "active" : ""}
                                                    aria-current={isActive ? "page" : undefined}
                                                    onClick={() => {
                                                        hideRailTooltip();
                                                        if (window.innerWidth <= 768)
                                                            setSidebarOpen(false);
                                                    }}
                                                    onMouseEnter={(e) =>
                                                        showRailTooltip(e, item.name)
                                                    }
                                                    onMouseLeave={hideRailTooltip}
                                                    onFocus={(e) =>
                                                        showRailTooltip(e, item.name)
                                                    }
                                                    onBlur={hideRailTooltip}
                                                >
                                                    <i
                                                        className={`bi bi-${item.icon} icon`}
                                                        aria-hidden="true"
                                                    ></i>
                                                    <span className="sidebar-link-label">
                                                        {item.name}
                                                    </span>
                                                </Link>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </nav>

                {user && (
                    <Link
                        href="/profile"
                        className="sidebar-profile"
                        onClick={() => {
                            hideRailTooltip();
                            if (window.innerWidth <= 768) setSidebarOpen(false);
                        }}
                        onMouseEnter={(e) =>
                            showRailTooltip(e, user.name, roleLabel)
                        }
                        onMouseLeave={hideRailTooltip}
                        onFocus={(e) =>
                            showRailTooltip(e, user.name, roleLabel)
                        }
                        onBlur={hideRailTooltip}
                    >
                        <div className="sidebar-avatar">{userInitial}</div>
                        <div className="sidebar-profile-info">
                            <div className="sidebar-profile-name">
                                {user.name}
                            </div>
                            <div className="sidebar-profile-role">
                                {roleLabel}
                            </div>
                        </div>
                    </Link>
                )}
            </aside>

            <button
                type="button"
                className="sidebar-rail-handle"
                onClick={toggleCollapsed}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!collapsed}
                title={
                    collapsed
                        ? "Expand sidebar (Ctrl+B)"
                        : "Collapse sidebar (Ctrl+B)"
                }
            >
                {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            </button>

            <div className="main-content">
                <div className="navbar-custom">
                    <div className="navbar-title-group">
                        <button
                            type="button"
                            className="sidebar-collapse-btn"
                            onClick={toggleCollapsed}
                            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                            aria-expanded={!collapsed}
                            title={
                                collapsed
                                    ? "Expand sidebar (Ctrl+B)"
                                    : "Collapse sidebar (Ctrl+B)"
                            }
                        >
                            {collapsed ? (
                                <PanelLeftOpen size={17} />
                            ) : (
                                <PanelLeftClose size={17} />
                            )}
                        </button>
                        <h4>
                            <i
                                className={`bi bi-${getPageIcon(pathname)} me-2`}
                            ></i>
                            {getPageTitle(pathname)}
                        </h4>
                    </div>
                    <div className="user-badges">
                        {user && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setQsOpen(true)}
                                    className="btn btn-sm btn-light border rounded-pill d-inline-flex align-items-center gap-1.5 px-2.5 px-sm-3 text-muted"
                                    title="Quick Search (Ctrl+K)"
                                    aria-label="Quick Search"
                                >
                                    <Search className="w-3.5 h-3.5" />
                                    <span className="d-none d-md-inline small">Search…</span>
                                    <kbd className="d-none d-md-inline bg-white border text-muted rounded px-1" style={{ fontSize: "0.65rem" }}>Ctrl K</kbd>
                                </button>
                                <div ref={notifRef} className="position-relative notif-bell-wrap">
                                    <button
                                        type="button"
                                        onClick={toggleNotifications}
                                        aria-label="Notifications"
                                        title="Notifications"
                                        className="btn btn-sm position-relative rounded-circle notif-bell-btn"
                                        style={{
                                            width: 36,
                                            height: 36,
                                            padding: 0,
                                            display: "inline-flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            backgroundColor: "#f8fafc",
                                            border: "1px solid #cbd5e1",
                                            color: "#0f172a",
                                            flexShrink: 0,
                                        }}
                                    >
                                        <Bell size={17} strokeWidth={2.2} color="#0f172a" />
                                        {unreadCount > 0 && (
                                            <span
                                                className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger"
                                                style={{ fontSize: "0.62rem", padding: "0.2rem 0.4rem" }}
                                            >
                                                {unreadCount > 99 ? "99+" : unreadCount}
                                            </span>
                                        )}
                                    </button>
                                    {notifOpen && (
                                        <div
                                            className="notif-dropdown-panel position-absolute mt-2 bg-white border rounded-3 shadow-lg"
                                            style={{ width: "min(340px, 88vw)", zIndex: 40 }}
                                        >
                                            <div className="d-flex align-items-center justify-content-between px-3 py-2 border-bottom bg-light rounded-top-3">
                                                <span className="fw-semibold small text-dark">
                                                    Notifications {unreadCount > 0 ? `(${unreadCount})` : ""}
                                                </span>
                                                {unreadCount > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={markAllNotificationsRead}
                                                        className="btn btn-link btn-sm p-0 text-decoration-none d-inline-flex align-items-center gap-1"
                                                        style={{ fontSize: "0.75rem" }}
                                                    >
                                                        <CheckCheck className="w-3.5 h-3.5" />
                                                        <span>Mark all read</span>
                                                    </button>
                                                )}
                                            </div>
                                            <div style={{ maxHeight: 340, overflowY: "auto" }}>
                                                {notifLoading ? (
                                                    <div className="text-center text-muted small py-4">
                                                        Loading notifications...
                                                    </div>
                                                ) : notifItems.length === 0 ? (
                                                    <div className="text-center text-muted small py-4">
                                                        No notifications yet.
                                                    </div>
                                                ) : (
                                                    notifItems.map((n) => (
                                                        <button
                                                            key={n.id}
                                                            type="button"
                                                            onClick={() => openNotification(n)}
                                                            className={`w-100 text-start border-0 border-bottom px-3 py-2.5 d-block ${
                                                                n.is_read ? "bg-white" : "bg-primary-subtle bg-opacity-25"
                                                            }`}
                                                            style={{ cursor: "pointer" }}
                                                        >
                                                            <div className="d-flex justify-content-between align-items-start gap-2">
                                                                <span className={`small ${n.is_read ? "fw-medium text-dark" : "fw-bold text-primary-emphasis"}`}>
                                                                    {n.title}
                                                                </span>
                                                                {!n.is_read && (
                                                                    <span
                                                                        className="rounded-circle bg-primary flex-shrink-0 mt-1"
                                                                        style={{ width: 7, height: 7 }}
                                                                    />
                                                                )}
                                                            </div>
                                                            <div className="text-muted mt-0.5" style={{ fontSize: "0.75rem", lineHeight: 1.35 }}>
                                                                {n.message}
                                                            </div>
                                                            <div className="text-muted mt-1" style={{ fontSize: "0.68rem" }}>
                                                                {n.created_at}
                                                            </div>
                                                        </button>
                                                    ))
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div className="user-info">
                                    <div className="user-avatar">
                                        {userInitial}
                                    </div>
                                    <div>
                                        <div className="user-name">
                                            {user.name}
                                        </div>
                                    </div>
                                </div>
                                <span
                                    className="badge"
                                    style={{ background: "#4f46e5" }}
                                >
                                    {user.dept_name}
                                </span>
                                <span
                                    className="badge"
                                    style={{
                                        background: roleBadgeColor(user.role),
                                    }}
                                >
                                    {user.role
                                        .replace(/_/g, " ")
                                        .replace(/\b\w/g, (c) =>
                                            c.toUpperCase(),
                                        )}
                                </span>
                                <a
                                    href="#"
                                    onClick={handleLogout}
                                    className="btn-logout-nav"
                                >
                                    <i className="bi bi-box-arrow-right"></i>
                                    <span>Logout</span>
                                </a>
                            </>
                        )}
                    </div>
                </div>

                <div id="page-content-wrapper">
                    {auth?.impersonating && (
                        <div className="mb-3 p-2 px-3 rounded-3 bg-warning-subtle border border-warning d-flex flex-wrap align-items-center justify-content-between gap-2 no-print">
                            <div className="small text-dark fw-medium">
                                <i className="bi bi-person-badge me-2"></i>
                                Viewing as <strong>{user?.name}</strong> ({user?.role}).
                            </div>
                            <button
                                type="button"
                                className="btn btn-sm btn-warning fw-semibold"
                                onClick={() => router.post("/impersonate/leave")}
                            >
                                <i className="bi bi-arrow-return-left me-1"></i>
                                Return to Admin
                            </button>
                        </div>
                    )}
                    {!alertsDismissed && loginAlerts?.length > 0 && (() => {
                        const priorityOrder = { danger: 0, warning: 1, info: 2, default: 3 };
                        const sortedAlerts = [...loginAlerts].sort(
                            (a, b) => (priorityOrder[a.type] ?? 3) - (priorityOrder[b.type] ?? 3),
                        );
                        const dangerCount = sortedAlerts.filter((a) => a.type === "danger").length;
                        const warningCount = sortedAlerts.filter((a) => a.type === "warning").length;
                        const infoCount = sortedAlerts.filter((a) => a.type === "info").length;
                        const visibleAlerts =
                            alertFilter === "all"
                                ? sortedAlerts
                                : sortedAlerts.filter((a) => a.type === alertFilter);
                        const totalPending = sortedAlerts.reduce((sum, a) => sum + Number(a.count || 0), 0);
                        const activeTypesCount = [dangerCount > 0, warningCount > 0, infoCount > 0].filter(Boolean).length;
                        const gridCols =
                            visibleAlerts.length === 1
                                ? "grid-cols-1"
                                : visibleAlerts.length >= 3
                                  ? "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
                                  : "grid-cols-1 md:grid-cols-2";

                        return (
                            <section
                                aria-label="Important Actions Required"
                                className="mt-2 mb-4 sm:mb-5 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm no-print"
                            >
                                <div className="h-1.5 w-full bg-gradient-to-r from-red-500 via-amber-500 to-indigo-500" />
                                <div className="p-3 sm:p-4 lg:p-5 bg-gradient-to-br from-amber-50/50 via-white to-slate-50/60">
                                    <div className="flex flex-wrap items-start sm:items-center justify-between gap-2.5 sm:gap-3">
                                        <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
                                            <span className="position-relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/25">
                                                <BellRing className="w-5 h-5 shrink-0" />
                                                {dangerCount > 0 && (
                                                    <span
                                                        className="position-absolute top-0 end-0 translate-middle-y rounded-circle bg-danger border border-white"
                                                        style={{ width: 9, height: 9, marginTop: 4, marginRight: -2 }}
                                                        aria-hidden="true"
                                                    />
                                                )}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                                    <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900">
                                                        Important Actions Required
                                                    </span>
                                                    <ShadcnBadge variant={dangerCount > 0 ? "destructive" : "warning"} className="!text-[11px] !px-2 !py-0.5 font-semibold shrink-0">
                                                        {totalPending} pending
                                                    </ShadcnBadge>
                                                    {dangerCount > 0 && (
                                                        <span className="badge rounded-pill bg-danger-subtle text-danger fw-semibold" style={{ fontSize: "0.68rem" }}>
                                                            {dangerCount} urgent
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="mt-0.5 text-xs text-slate-500">
                                                    {alertsCollapsed
                                                        ? `${sortedAlerts.length} action item(s) minimized — tap Show to review.`
                                                        : "Sorted by urgency. Tap any action to review immediately."}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0 ms-auto">
                                            <button
                                                type="button"
                                                onClick={toggleAlertsCollapsed}
                                                aria-expanded={!alertsCollapsed}
                                                aria-label={alertsCollapsed ? "Expand alerts" : "Collapse alerts"}
                                                title={alertsCollapsed ? "Show actions" : "Minimize"}
                                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
                                            >
                                                {alertsCollapsed ? (
                                                    <>
                                                        <ChevronDown className="w-4 h-4" />
                                                        <span className="hidden sm:inline">Show</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <ChevronUp className="w-4 h-4" />
                                                        <span className="hidden sm:inline">Hide</span>
                                                    </>
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setAlertsDismissed(true)}
                                                aria-label="Dismiss alerts"
                                                title="Dismiss for now"
                                                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200 cursor-pointer transition-colors"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>

                                    {!alertsCollapsed && activeTypesCount >= 2 && (
                                        <div className="mt-3 d-flex flex-nowrap gap-1.5 overflow-auto pb-1">
                                            {[
                                                { key: "all", label: `All (${sortedAlerts.length})`, cls: alertFilter === "all" ? "btn-dark" : "btn-outline-secondary bg-white" },
                                                ...(dangerCount > 0 ? [{ key: "danger", label: `Urgent (${dangerCount})`, cls: alertFilter === "danger" ? "btn-danger" : "btn-outline-danger bg-white" }] : []),
                                                ...(warningCount > 0 ? [{ key: "warning", label: `Warning (${warningCount})`, cls: alertFilter === "warning" ? "btn-warning text-dark" : "btn-outline-warning text-dark bg-white" }] : []),
                                                ...(infoCount > 0 ? [{ key: "info", label: `Info (${infoCount})`, cls: alertFilter === "info" ? "btn-primary" : "btn-outline-primary bg-white" }] : []),
                                            ].map((pill) => (
                                                <button
                                                    key={pill.key}
                                                    type="button"
                                                    onClick={() => setAlertFilter(pill.key)}
                                                    className={`btn btn-sm rounded-pill text-nowrap flex-shrink-0 px-3 py-1 ${pill.cls}`}
                                                    style={{ fontSize: "0.75rem", minHeight: 30 }}
                                                >
                                                    {pill.label}
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    {!alertsCollapsed && (
                                        <div className={`mt-3 sm:mt-3.5 grid ${gridCols} gap-2.5 sm:gap-3.5`}>
                                            {visibleAlerts.map((a, idx) => {
                                                const isDanger = a.type === "danger";
                                                const isWarning = a.type === "warning";
                                                const accentColor = isDanger
                                                    ? "#ef4444"
                                                    : isWarning
                                                      ? "#f59e0b"
                                                      : "#4f46e5";
                                                const iconBgClass = isDanger
                                                    ? "bg-danger-subtle text-danger"
                                                    : isWarning
                                                      ? "bg-warning-subtle text-warning-emphasis"
                                                      : "bg-primary-subtle text-primary";
                                                const ctaClass = isDanger
                                                    ? "btn-danger"
                                                    : isWarning
                                                      ? "btn-warning text-dark"
                                                      : "btn-primary";

                                                return (
                                                    <div
                                                        key={a.id || idx}
                                                        style={{ borderLeft: `4px solid ${accentColor}` }}
                                                        className="group flex flex-col justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-3 sm:p-3.5 shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-150"
                                                    >
                                                        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                                                            <span
                                                                className={`inline-flex items-center justify-center rounded-xl shrink-0 ${iconBgClass}`}
                                                                style={{ width: 40, height: 40 }}
                                                            >
                                                                <i className={`bi bi-${a.icon || "bell"} fs-5`}></i>
                                                            </span>
                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    <span className="text-xs sm:text-[13px] font-bold text-slate-900 break-words">
                                                                        {a.title}
                                                                    </span>
                                                                    <ShadcnBadge
                                                                        variant={isDanger ? "destructive" : isWarning ? "warning" : "default"}
                                                                        className="!text-[10px] !px-1.5 !py-0 shrink-0"
                                                                    >
                                                                        {a.count}
                                                                    </ShadcnBadge>
                                                                    {a.badge && (
                                                                        <span
                                                                            className={`badge rounded-pill ${isDanger ? "bg-danger-subtle text-danger" : isWarning ? "bg-warning-subtle text-warning-emphasis" : "bg-info-subtle text-info-emphasis"}`}
                                                                            style={{ fontSize: "0.65rem" }}
                                                                        >
                                                                            {a.badge}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="mt-1 text-xs leading-snug text-slate-600">
                                                                    {a.message}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <Link
                                                            href={a.href}
                                                            onClick={() => setAlertsDismissed(true)}
                                                            className={`btn btn-sm ${ctaClass} w-100 justify-content-center text-nowrap d-inline-flex align-items-center gap-1.5 rounded-pill fw-semibold`}
                                                            style={{ minHeight: 38 }}
                                                        >
                                                            <span>{a.cta}</span>
                                                            <ArrowRight className="w-3.5 h-3.5" />
                                                        </Link>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </section>
                        );
                    })()}
                    <div key={url} className="page-fade">
                        {children}
                    </div>
                </div>
            </div>

            {qsOpen && (
                <div
                    className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-start justify-content-center pt-5 px-3"
                    style={{ background: "rgba(15, 23, 42, 0.45)", zIndex: 2100 }}
                    onClick={() => setQsOpen(false)}
                >
                    <div
                        className="bg-white rounded-3 shadow-lg border w-100 overflow-hidden"
                        style={{ maxWidth: 540, marginTop: "4vh" }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="d-flex align-items-center gap-2 px-3 py-2 border-bottom">
                            <Search className="w-4 h-4 text-muted flex-shrink-0" />
                            <input
                                ref={qsInputRef}
                                type="text"
                                className="form-control border-0 shadow-none px-1"
                                placeholder="Jump to page or search staff, subjects, classes, notices..."
                                value={qsQuery}
                                onChange={(e) => setQsQuery(e.target.value)}
                            />
                            <button
                                type="button"
                                className="btn btn-sm btn-light border-0 text-muted"
                                onClick={() => setQsOpen(false)}
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div style={{ maxHeight: 360, overflowY: "auto" }} className="p-2">
                            {qsPageMatches.length > 0 && (
                                <div className="mb-2">
                                    <div className="text-muted small fw-semibold px-2 py-1" style={{ fontSize: "0.7rem", letterSpacing: "0.05em" }}>
                                        PAGES
                                    </div>
                                    {qsPageMatches.map((item) => (
                                        <button
                                            key={`${item.name}-${item.href}`}
                                            type="button"
                                            className="w-100 btn btn-sm text-start d-flex align-items-center gap-2 px-2 py-2 rounded hover-bg-light border-0"
                                            onClick={() => {
                                                setQsOpen(false);
                                                router.visit(item.href);
                                            }}
                                        >
                                            <i className={`bi bi-${item.icon} text-primary`}></i>
                                            <span className="fw-medium">{item.name}</span>
                                            <span className="ms-auto text-muted small">{item.href}</span>
                                        </button>
                                    ))}
                                </div>
                            )}

                            {qsQuery.trim().length >= 2 && (
                                <div>
                                    <div className="text-muted small fw-semibold px-2 py-1" style={{ fontSize: "0.7rem", letterSpacing: "0.05em" }}>
                                        RESULTS {qsLoading ? "• searching…" : ""}
                                    </div>
                                    {!qsLoading && qsRemote.length === 0 && (
                                        <div className="text-muted small px-2 py-2">No matching records found.</div>
                                    )}
                                    {qsRemote.map((r, idx) => (
                                        <button
                                            key={`${r.type}-${idx}`}
                                            type="button"
                                            className="w-100 btn btn-sm text-start d-flex align-items-center gap-2 px-2 py-2 rounded border-0"
                                            onClick={() => {
                                                setQsOpen(false);
                                                router.visit(r.href);
                                            }}
                                        >
                                            <i className={`bi bi-${r.icon} text-secondary`}></i>
                                            <div className="min-w-0">
                                                <div className="fw-medium text-truncate">{r.label}</div>
                                                <div className="text-muted" style={{ fontSize: "0.75rem" }}>{r.sub}</div>
                                            </div>
                                            <span className="ms-auto badge bg-light text-secondary border">{r.type}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
