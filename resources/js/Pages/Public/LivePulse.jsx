import { Head, Link, router, usePage } from "@inertiajs/react";
import QRCode from "qrcode";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Card, Col, Container, Form, Modal, ProgressBar, Row } from "react-bootstrap";

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];
const LIVE_PULSE_URL = "/public/live-pulse";
const PAGE_SIZE_COMFORTABLE = 12;
const PAGE_SIZE_COMPACT = 18;
const REFRESH_OPTIONS = [
    { label: "30s", value: 30 },
    { label: "60s", value: 60 },
    { label: "2m", value: 120 },
    { label: "5m", value: 300 },
];

function formatLiveClock(date) {
    return date
        .toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
        })
        .toUpperCase();
}

function parseSlotRange(slotStr) {
    const m = /^(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})$/.exec(String(slotStr || "").trim());
    if (!m) return null;
    const startSec = Number(m[1]) * 3600 + Number(m[2]) * 60;
    const endSec = Number(m[3]) * 3600 + Number(m[4]) * 60;
    return endSec > startSec ? { startSec, endSec } : null;
}

function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function escapeCsvCell(value) {
    const str = String(value ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function playPeriodChime() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.18);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.62);
    } catch {}
}

export default function LivePulse({
    institution = "Campus",
    today = "",
    currentTime = "",
    syncedAt = "",
    isWorkingDay = true,
    dayOrder = null,
    selectedDay = null,
    activePeriod = null,
    selectedPeriod = null,
    activeTimingLabel = null,
    periods = [],
    periodCounts = {},
    liveClasses = [],
    substitutionsSummary = [],
    departmentStats = [],
    roomSchedules = {},
    facultyStatus = [],
    conflicts = { rooms: [], faculty: [], total: 0 },
    todayEvents = { remarks: "", exams: [] },
    departments = [],
    years = [],
    blocks = [],
    floors = [],
    freeRooms = [],
    totalRooms = 0,
    occupiedRoomsCount = 0,
    upNext = null,
    notices = [],
    isKiosk: initialKiosk = false,
    initialFilters = {},
}) {
    const { auth } = usePage().props;
    const isAuthenticated = Boolean(auth?.user);
    const searchInputRef = useRef(null);
    const lastChimePeriodRef = useRef(null);

    const [search, setSearch] = useState("");
    const [roomSearch, setRoomSearch] = useState("");
    const [deptFilter, setDeptFilter] = useState(initialFilters.dept || "");
    const [yearFilter, setYearFilter] = useState(initialFilters.year || "");
    const [blockFilter, setBlockFilter] = useState(initialFilters.block || "");
    const [floorFilter, setFloorFilter] = useState(initialFilters.floor || "");
    const [typeFilter, setTypeFilter] = useState(initialFilters.type || ""); // "" | "lab" | "theory"
    const [sortBy, setSortBy] = useState(initialFilters.sort || "room");
    const [onlySubstituted, setOnlySubstituted] = useState(Boolean(initialFilters.sub));
    const [viewMode, setViewMode] = useState("grid"); // grid | departments
    const [density, setDensity] = useState("comfortable");
    const [autoCycle, setAutoCycle] = useState(Boolean(initialKiosk));
    const [isKiosk, setIsKiosk] = useState(Boolean(initialKiosk));
    const [chimeEnabled, setChimeEnabled] = useState(() => {
        if (typeof window === "undefined") return false;
        return window.localStorage.getItem("live_pulse_chime") === "1";
    });
    const [facultyModalOpen, setFacultyModalOpen] = useState(false);
    const [facultySearch, setFacultySearch] = useState("");
    const [selectedRoomDrawer, setSelectedRoomDrawer] = useState(null);
    const [page, setPage] = useState(0);
    const [showUpNext, setShowUpNext] = useState(true);
    const [showSubStrip, setShowSubStrip] = useState(true);
    const [activeNotice, setActiveNotice] = useState(null);
    const [qrOpen, setQrOpen] = useState(false);
    const [qrDataUrl, setQrDataUrl] = useState("");
    const [qrTarget, setQrTarget] = useState("live"); // live | directory
    const [copied, setCopied] = useState(false);

    const [refreshInterval, setRefreshInterval] = useState(() => {
        if (typeof window === "undefined") return 60;
        const saved = Number(window.localStorage.getItem("live_pulse_refresh"));
        return REFRESH_OPTIONS.some((o) => o.value === saved) ? saved : 60;
    });
    const [countdown, setCountdown] = useState(refreshInterval);
    const [paused, setPaused] = useState(false);
    const [syncError, setSyncError] = useState(false);
    const [lastSynced, setLastSynced] = useState(syncedAt || currentTime);
    const [nowDate, setNowDate] = useState(() => (typeof window !== "undefined" ? new Date() : null));
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [theme, setTheme] = useState(() => {
        if (typeof window === "undefined") return "light";
        return window.localStorage.getItem("live_pulse_theme") === "dark" ? "dark" : "light";
    });
    const isDark = theme === "dark";
    const intervalRef = useRef(refreshInterval);
    intervalRef.current = refreshInterval;

    useEffect(() => {
        if (syncedAt) {
            setLastSynced(syncedAt);
            setSyncError(false);
        }
    }, [syncedAt]);

    // Sync local filter state into URL query string so department TV URLs can be bookmarked/shared.
    useEffect(() => {
        if (typeof window === "undefined") return;
        const params = new URLSearchParams();
        if (selectedPeriod) params.set("period", String(selectedPeriod));
        if (selectedDay) params.set("day", String(selectedDay));
        if (deptFilter) params.set("dept", deptFilter);
        if (yearFilter) params.set("year", yearFilter);
        if (blockFilter) params.set("block", blockFilter);
        if (floorFilter) params.set("floor", floorFilter);
        if (typeFilter) params.set("type", typeFilter);
        if (sortBy && sortBy !== "room") params.set("sort", sortBy);
        if (onlySubstituted) params.set("sub", "1");
        const qs = params.toString();
        const nextUrl = qs ? `${LIVE_PULSE_URL}?${qs}` : LIVE_PULSE_URL;
        if (window.location.pathname + window.location.search !== nextUrl) {
            window.history.replaceState(null, "", nextUrl);
        }
    }, [selectedPeriod, selectedDay, deptFilter, yearFilter, blockFilter, floorFilter, typeFilter, sortBy, onlySubstituted]);

    const toggleTheme = () => {
        setTheme((prev) => {
            const next = prev === "dark" ? "light" : "dark";
            try {
                window.localStorage.setItem("live_pulse_theme", next);
            } catch {}
            return next;
        });
    };

    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    const isInsideLivePulse = () =>
        mountedRef.current &&
        typeof window !== "undefined" &&
        window.location.pathname === LIVE_PULSE_URL &&
        !document.hidden;

    const doReload = () => {
        if (!isInsideLivePulse()) return;
        router.reload({
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                if (!mountedRef.current) return;
                setSyncError(false);
                setLastSynced(formatLiveClock(new Date()));
            },
            onError: () => {
                if (!mountedRef.current) return;
                setSyncError(true);
            },
        });
    };

    // Real-time ticking clock (with seconds) + configurable auto-refresh (only while actively inside /public/live-pulse).
    useEffect(() => {
        setNowDate(new Date());
        const tick = setInterval(() => {
            if (!mountedRef.current) return;
            setNowDate(new Date());
            if (paused || !isInsideLivePulse()) return;
            setCountdown((prev) => {
                if (prev <= 1) {
                    doReload();
                    return intervalRef.current;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(tick);
    }, [paused]);

    useEffect(() => {
        const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener("fullscreenchange", onFs);
        return () => document.removeEventListener("fullscreenchange", onFs);
    }, []);

    useEffect(() => {
        if (!qrOpen || typeof window === "undefined") return;
        const targetUrl =
            qrTarget === "directory"
                ? `${window.location.origin}/public/timetables`
                : window.location.href;
        QRCode.toDataURL(targetUrl, { width: 260, margin: 2 })
            .then(setQrDataUrl)
            .catch(() => setQrDataUrl(""));
    }, [qrOpen, qrTarget, deptFilter, yearFilter, blockFilter, floorFilter, selectedPeriod, selectedDay]);

    useEffect(() => {
        const onKey = (e) => {
            const tag = (e.target?.tagName || "").toLowerCase();
            if (tag === "input" || tag === "textarea" || tag === "select") return;
            if (e.key === "/") {
                e.preventDefault();
                searchInputRef.current?.focus();
            } else if (e.key === " ") {
                e.preventDefault();
                setPaused((p) => !p);
            } else if (e.key.toLowerCase() === "f") {
                toggleFullscreen();
            } else if (e.key.toLowerCase() === "k") {
                setIsKiosk((k) => !k);
            } else if (/^[1-9]$/.test(e.key)) {
                const pNum = Number(e.key);
                if (pNum <= periods.length) {
                    navigateParams({ period: pNum });
                }
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [periods.length, selectedDay, deptFilter, yearFilter, blockFilter, floorFilter, typeFilter, sortBy, onlySubstituted]);

    const filteredFaculty = useMemo(() => {
        const q = facultySearch.trim().toLowerCase();
        return facultyStatus.filter((f) => {
            if (!q) return true;
            return (
                f.name.toLowerCase().includes(q) ||
                (f.department || "").toLowerCase().includes(q) ||
                (f.room_no || "").toLowerCase().includes(q)
            );
        });
    }, [facultyStatus, facultySearch]);

    const toggleChime = () => {
        setChimeEnabled((prev) => {
            const next = !prev;
            try {
                window.localStorage.setItem("live_pulse_chime", next ? "1" : "0");
            } catch {}
            if (next) playPeriodChime();
            return next;
        });
    };

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
            document.exitFullscreen?.().catch(() => {});
        }
    };

    const copyShareLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        } catch {}
    };

    const navigateParams = (overrides = {}) => {
        const params = {};
        const nextPeriod = overrides.period !== undefined ? overrides.period : selectedPeriod;
        const nextDay = overrides.day !== undefined ? overrides.day : selectedDay;
        if (nextPeriod) params.period = nextPeriod;
        if (nextDay) params.day = nextDay;
        if (deptFilter) params.dept = deptFilter;
        if (yearFilter) params.year = yearFilter;
        if (blockFilter) params.block = blockFilter;
        if (floorFilter) params.floor = floorFilter;
        if (typeFilter) params.type = typeFilter;
        if (sortBy && sortBy !== "room") params.sort = sortBy;
        if (onlySubstituted) params.sub = "1";
        setCountdown(refreshInterval);
        setPage(0);
        router.get(LIVE_PULSE_URL, params, { preserveScroll: true, preserveState: true });
    };

    // Compute live period progress & next-period countdown from client clock.
    const timingStatus = useMemo(() => {
        if (!nowDate || periods.length === 0) return null;
        const nowSec = nowDate.getHours() * 3600 + nowDate.getMinutes() * 60 + nowDate.getSeconds();

        for (let i = 0; i < periods.length; i++) {
            const r = parseSlotRange(periods[i]);
            if (!r) continue;
            if (nowSec >= r.startSec && nowSec <= r.endSec) {
                const elapsed = nowSec - r.startSec;
                const total = r.endSec - r.startSec;
                return {
                    mode: "running",
                    period: i + 1,
                    label: periods[i],
                    percent: Math.min(100, Math.max(0, Math.round((elapsed / total) * 100))),
                    remainingSec: r.endSec - nowSec,
                };
            }
            if (nowSec < r.startSec) {
                return {
                    mode: "upcoming",
                    period: i + 1,
                    label: periods[i],
                    startsInSec: r.startSec - nowSec,
                };
            }
        }
        return { mode: "done" };
    }, [nowDate, periods]);

    useEffect(() => {
        if (!chimeEnabled || !timingStatus || timingStatus.mode !== "running") return;
        if (lastChimePeriodRef.current !== null && lastChimePeriodRef.current !== timingStatus.period) {
            playPeriodChime();
        }
        lastChimePeriodRef.current = timingStatus.period;
    }, [chimeEnabled, timingStatus?.mode, timingStatus?.period]);

    const substitutedCount = useMemo(
        () => liveClasses.filter((c) => c.is_substituted).length,
        [liveClasses],
    );

    const labCount = useMemo(() => liveClasses.filter((c) => c.is_lab).length, [liveClasses]);

    const utilizationPct = useMemo(() => {
        if (!totalRooms) return 0;
        return Math.min(100, Math.round((occupiedRoomsCount / totalRooms) * 100));
    }, [occupiedRoomsCount, totalRooms]);

    const filteredClasses = useMemo(() => {
        const q = search.trim().toLowerCase();
        const list = liveClasses.filter((c) => {
            if (onlySubstituted && !c.is_substituted) return false;
            if (deptFilter && c.department_name !== deptFilter && c.department_code !== deptFilter) return false;
            if (yearFilter && c.year !== yearFilter) return false;
            if (blockFilter && c.block !== blockFilter) return false;
            if (floorFilter && c.floor !== floorFilter) return false;
            if (typeFilter === "lab" && !c.is_lab) return false;
            if (typeFilter === "theory" && c.is_lab) return false;
            if (!q) return true;
            return [
                c.room_no,
                c.class_name,
                c.department_name,
                c.department_code,
                c.subject_name,
                c.subject_code,
                c.faculty_name,
                c.block,
                c.floor,
            ]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q));
        });

        const sorted = [...list];
        sorted.sort((a, b) => {
            if (sortBy === "substituted") {
                if (a.is_substituted !== b.is_substituted) return a.is_substituted ? -1 : 1;
            }
            if (sortBy === "class") return String(a.class_name).localeCompare(String(b.class_name));
            if (sortBy === "subject") return String(a.subject_name).localeCompare(String(b.subject_name));
            if (sortBy === "faculty") return String(a.faculty_name).localeCompare(String(b.faculty_name));
            return String(a.room_no).localeCompare(String(b.room_no), undefined, { numeric: true });
        });
        return sorted;
    }, [liveClasses, search, deptFilter, yearFilter, blockFilter, floorFilter, typeFilter, sortBy, onlySubstituted]);

    const exportCsv = () => {
        const headers = ["Room", "Block", "Floor", "Class", "Department", "Subject Code", "Subject", "Type", "Faculty", "Substituted"];
        const rows = filteredClasses.map((c) => [
            c.room_no,
            c.block,
            c.floor,
            c.class_name,
            c.department_code || c.department_name,
            c.subject_code,
            c.subject_name,
            c.is_lab ? "Lab" : "Theory",
            c.faculty_name,
            c.is_substituted ? "Yes" : "No",
        ]);
        const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `live-pulse-${today}-p${activePeriod || "all"}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const pageSize = density === "compact" ? PAGE_SIZE_COMPACT : PAGE_SIZE_COMFORTABLE;
    const totalPages = Math.max(1, Math.ceil(filteredClasses.length / pageSize));
    const currentPage = Math.min(page, totalPages - 1);

    useEffect(() => {
        if (!autoCycle || totalPages <= 1) return;
        const timer = setInterval(() => {
            setPage((p) => (p + 1) % totalPages);
        }, 12000);
        return () => clearInterval(timer);
    }, [autoCycle, totalPages]);

    const visibleClasses = useMemo(() => {
        if (!autoCycle && totalPages <= 1) return filteredClasses;
        const start = currentPage * pageSize;
        return filteredClasses.slice(start, start + pageSize);
    }, [filteredClasses, currentPage, pageSize, autoCycle, totalPages]);

    const groupedFreeRooms = useMemo(() => {
        const q = roomSearch.trim().toLowerCase();
        const filtered = freeRooms.filter((r) => {
            const label = typeof r === "string" ? r : r.room_no;
            const block = typeof r === "string" ? "" : r.block || "";
            if (blockFilter && block !== blockFilter) return false;
            if (!q) return true;
            return label.toLowerCase().includes(q) || block.toLowerCase().includes(q);
        });
        const map = {};
        for (const r of filtered) {
            const obj = typeof r === "string" ? { room_no: r, block: "", free_next_period: null } : r;
            const group = obj.block || "General";
            if (!map[group]) map[group] = [];
            map[group].push(obj);
        }
        return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
    }, [freeRooms, roomSearch, blockFilter]);

    const tickerNotices = useMemo(
        () => notices.filter((n) => n.is_pinned || n.priority === "urgent" || n.priority === "high"),
        [notices],
    );

    const hasActiveFilters = Boolean(search || deptFilter || yearFilter || blockFilter || floorFilter || typeFilter || onlySubstituted);

    const t = isDark
        ? {
              pageBg:
                  "radial-gradient(1200px 520px at 85% -10%, rgba(37,99,235,0.28) 0%, transparent 60%), radial-gradient(900px 480px at 0% 100%, rgba(20,184,166,0.18) 0%, transparent 55%), linear-gradient(180deg, #0b1220 0%, #0f172a 55%, #070b14 100%)",
              headerBg: "rgba(11, 18, 32, 0.88)",
              headerBorder: "rgba(148, 163, 184, 0.18)",
              text: "#f8fafc",
              muted: "rgba(226, 232, 240, 0.65)",
              accentLabel: "#2dd4bf",
              clockBg: "rgba(15, 23, 42, 0.72)",
              clockBorder: "rgba(148, 163, 184, 0.22)",
              cardBg: "rgba(30, 41, 59, 0.76)",
              cardBorder: "rgba(148, 163, 184, 0.18)",
              subCardBg: "linear-gradient(135deg, rgba(245,158,11,0.18) 0%, rgba(30,41,59,0.88) 100%)",
              subjectColor: "#7dd3fc",
              roomBadgeBg: "rgba(248, 250, 252, 0.95)",
              roomBadgeColor: "#0f172a",
              noticeItemBg: "rgba(15, 23, 42, 0.65)",
              freeRoomBg: "rgba(34, 197, 94, 0.18)",
              freeRoomBorder: "rgba(34, 197, 94, 0.4)",
              freeRoomColor: "#86efac",
              inputClass: "bg-dark text-white border-secondary",
              dividerClass: "border-secondary border-opacity-25",
              btnOutline: "outline-light",
          }
        : {
              pageBg:
                  "radial-gradient(1100px 460px at 90% -10%, rgba(37,99,235,0.10) 0%, transparent 60%), radial-gradient(800px 420px at 0% 100%, rgba(20,184,166,0.10) 0%, transparent 55%), linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)",
              headerBg: "rgba(255, 255, 255, 0.94)",
              headerBorder: "rgba(15, 23, 42, 0.10)",
              text: "#0f172a",
              muted: "#64748b",
              accentLabel: "#0d9488",
              clockBg: "#f8fafc",
              clockBorder: "rgba(15, 23, 42, 0.12)",
              cardBg: "rgba(255, 255, 255, 0.96)",
              cardBorder: "rgba(15, 23, 42, 0.09)",
              subCardBg: "linear-gradient(135deg, #fffbeb 0%, #ffffff 100%)",
              subjectColor: "#0369a1",
              roomBadgeBg: "#eff6ff",
              roomBadgeColor: "#1d4ed8",
              noticeItemBg: "#f8fafc",
              freeRoomBg: "#ecfdf5",
              freeRoomBorder: "#a7f3d0",
              freeRoomColor: "#047857",
              inputClass: "bg-white text-dark border-light-subtle",
              dividerClass: "border-dark border-opacity-10",
              btnOutline: "outline-secondary",
          };

    const glassCard = {
        background: t.cardBg,
        border: `1px solid ${t.cardBorder}`,
        boxShadow: isDark ? "0 8px 24px rgba(0,0,0,0.22)" : "0 4px 16px rgba(15,23,42,0.05)",
        backdropFilter: "blur(10px)",
    };

    const displayClock = nowDate ? formatLiveClock(nowDate) : currentTime;

    return (
        <div
            className="min-vh-100"
            style={{
                background: t.pageBg,
                color: t.text,
                paddingBottom: tickerNotices.length > 0 ? 48 : 0,
                transition: "background 0.25s ease, color 0.25s ease",
            }}
        >
            <Head title={`Live Campus Pulse — ${institution}`} />

            <style>{`
                @keyframes lpPulse {
                    0% { box-shadow: 0 0 0 0 rgba(34,197,94,0.65); }
                    70% { box-shadow: 0 0 0 9px rgba(34,197,94,0); }
                    100% { box-shadow: 0 0 0 0 rgba(34,197,94,0); }
                }
                @keyframes lpMarquee {
                    0% { transform: translateX(100%); }
                    100% { transform: translateX(-100%); }
                }
                .lp-live-dot {
                    width: 10px;
                    height: 10px;
                    border-radius: 50%;
                    background: #22c55e;
                    animation: lpPulse 1.8s infinite;
                }
                .lp-class-card {
                    transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
                }
                .lp-class-card:hover {
                    transform: translateY(-2px);
                    box-shadow: ${isDark ? "0 12px 28px rgba(0, 0, 0, 0.35)" : "0 10px 24px rgba(15, 23, 42, 0.10)"};
                }
                .lp-tabular { font-variant-numeric: tabular-nums; }
                .lp-card-link { text-decoration: none; color: inherit; display: block; height: 100%; }
                .lp-ticker-track {
                    display: inline-block;
                    white-space: nowrap;
                    animation: lpMarquee 28s linear infinite;
                }
                .lp-ticker-wrap:hover .lp-ticker-track { animation-play-state: paused; }
                @media print {
                    .lp-no-print { display: none !important; }
                    body { background: #fff !important; color: #000 !important; }
                }
            `}</style>

            {/* Floating Exit Kiosk Button */}
            {isKiosk && (
                <Button
                    size="sm"
                    variant="dark"
                    className="position-fixed rounded-pill px-3 lp-no-print opacity-75"
                    style={{ top: 12, right: 12, zIndex: 1050 }}
                    onClick={() => setIsKiosk(false)}
                >
                    <i className="bi bi-x-lg me-1"></i>Exit Kiosk
                </Button>
            )}

            {/* Top Glass Header */}
            {!isKiosk && (
            <header
                className="px-3 px-md-4 py-3 border-bottom d-flex flex-wrap justify-content-between align-items-center gap-3 sticky-top"
                style={{
                    background: t.headerBg,
                    borderColor: t.headerBorder,
                    backdropFilter: "blur(12px)",
                    zIndex: 1030,
                }}
            >
                <div className="d-flex flex-column">
                    <div
                        className="d-flex align-items-center gap-2 small text-uppercase fw-bold"
                        style={{ letterSpacing: "0.08em", color: t.accentLabel }}
                    >
                        <span
                            className="lp-live-dot"
                            style={{
                                background: syncError ? "#ef4444" : "#22c55e",
                                animationPlayState: paused || syncError ? "paused" : "running",
                            }}
                        ></span>
                        <span>Live Campus Pulse</span>
                        {(selectedPeriod || selectedDay) && (
                            <Badge bg="warning" text="dark" className="ms-1">
                                Preview {selectedDay ? `D${selectedDay}` : ""} {selectedPeriod ? `P${selectedPeriod}` : ""}
                            </Badge>
                        )}
                        {syncError && (
                            <Badge bg="danger" className="ms-1">Offline / Stale</Badge>
                        )}
                    </div>
                    <div className="d-flex flex-wrap align-items-baseline gap-2">
                        <h4 className="fw-bold mb-0" style={{ color: t.text }}>{institution}</h4>
                        <span className="small lp-tabular" style={{ color: t.muted, fontSize: "0.72rem" }}>
                            Synced {lastSynced}
                        </span>
                    </div>
                </div>

                <div className="d-flex flex-wrap align-items-center gap-2 lp-no-print">
                    <div
                        className="px-3 py-2 rounded-3 text-end"
                        style={{ background: t.clockBg, border: `1px solid ${t.clockBorder}` }}
                    >
                        <div className="fs-4 fw-bold lh-1 lp-tabular" style={{ color: t.text, letterSpacing: "0.03em" }}>
                            {displayClock}
                        </div>
                        <div className="small mt-1" style={{ fontSize: "0.74rem", color: t.muted }}>
                            {today} • {isWorkingDay && dayOrder ? `Day Order ${ROMAN[dayOrder - 1] || dayOrder}` : "Non-Working Day"}
                        </div>
                    </div>

                    {activePeriod && (
                        <div
                            className="px-3 py-2 rounded-3 text-center text-white"
                            style={{
                                background: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
                                boxShadow: "0 4px 16px rgba(37, 99, 235, 0.28)",
                                minWidth: 112,
                            }}
                        >
                            <div className="fw-bold lh-1" style={{ fontSize: "0.95rem" }}>Period {activePeriod}</div>
                            <div className="small text-white-50 mt-1" style={{ fontSize: "0.72rem" }}>{activeTimingLabel}</div>
                        </div>
                    )}

                    <Link
                        href={isAuthenticated ? "/" : "/public/timetables"}
                        className={`btn btn-sm btn-${t.btnOutline} rounded-pill px-3`}
                    >
                        <i className={`bi bi-${isAuthenticated ? "grid" : "calendar3"} me-1`}></i>
                        {isAuthenticated ? "Dashboard" : "Timetables"}
                    </Link>

                    <Button
                        size="sm"
                        variant={t.btnOutline}
                        className="rounded-pill px-3"
                        onClick={() => setFacultyModalOpen(true)}
                        title="Find where any faculty is teaching right now"
                    >
                        <i className="bi bi-person-badge me-1"></i>Find Faculty
                    </Button>

                    <Button
                        size="sm"
                        variant={chimeEnabled ? "info" : t.btnOutline}
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 34, height: 34 }}
                        onClick={toggleChime}
                        title={chimeEnabled ? "Period chime ON (click to mute)" : "Enable period-change chime"}
                    >
                        <i className={`bi bi-${chimeEnabled ? "bell-fill" : "bell-slash"}`}></i>
                    </Button>

                    <Button
                        size="sm"
                        variant={isKiosk ? "dark" : t.btnOutline}
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 34, height: 34 }}
                        onClick={() => {
                            setIsKiosk((k) => {
                                const next = !k;
                                if (next) setAutoCycle(true);
                                return next;
                            });
                        }}
                        title="Toggle Kiosk TV Mode (Shortcut: K)"
                    >
                        <i className="bi bi-tv"></i>
                    </Button>

                    <Form.Select
                        size="sm"
                        value={refreshInterval}
                        onChange={(e) => {
                            const val = Number(e.target.value);
                            setRefreshInterval(val);
                            setCountdown(val);
                            try {
                                window.localStorage.setItem("live_pulse_refresh", String(val));
                            } catch {}
                        }}
                        className={`${t.inputClass} rounded-pill`}
                        style={{ width: "auto" }}
                        title="Auto-refresh interval"
                    >
                        {REFRESH_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                    </Form.Select>

                    <Button
                        size="sm"
                        variant={paused ? "warning" : t.btnOutline}
                        className="rounded-pill px-3"
                        onClick={() => setPaused((p) => !p)}
                        title={paused ? "Resume auto-refresh" : "Pause auto-refresh"}
                    >
                        <i className={`bi bi-${paused ? "play-fill" : "pause-fill"} me-1`}></i>
                        {paused ? "Paused" : `${countdown}s`}
                    </Button>

                    <Button
                        size="sm"
                        variant={t.btnOutline}
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 34, height: 34 }}
                        onClick={() => {
                            setCountdown(refreshInterval);
                            doReload();
                        }}
                        title="Refresh now"
                    >
                        <i className="bi bi-arrow-clockwise"></i>
                    </Button>

                    <Button
                        size="sm"
                        variant={t.btnOutline}
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 34, height: 34 }}
                        onClick={() => setQrOpen(true)}
                        title="QR Code for mobile view"
                    >
                        <i className="bi bi-qr-code"></i>
                    </Button>

                    <Button
                        size="sm"
                        variant={t.btnOutline}
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 34, height: 34 }}
                        onClick={exportCsv}
                        title="Export filtered classes to CSV"
                    >
                        <i className="bi bi-download"></i>
                    </Button>

                    <Button
                        size="sm"
                        variant={t.btnOutline}
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 34, height: 34 }}
                        onClick={() => window.print()}
                        title="Print current board"
                    >
                        <i className="bi bi-printer"></i>
                    </Button>

                    <Button
                        size="sm"
                        variant={copied ? "success" : t.btnOutline}
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 34, height: 34 }}
                        onClick={copyShareLink}
                        title={copied ? "Link copied!" : "Copy shareable link"}
                    >
                        <i className={`bi bi-${copied ? "check2" : "share"}`}></i>
                    </Button>

                    <Button
                        size="sm"
                        variant={isDark ? "outline-warning" : "outline-dark"}
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 34, height: 34 }}
                        onClick={toggleTheme}
                        title={isDark ? "Switch to Light theme" : "Switch to Dark theme"}
                    >
                        <i className={`bi bi-${isDark ? "sun-fill" : "moon-stars-fill"}`}></i>
                    </Button>

                    <Button
                        size="sm"
                        variant={isDark ? "outline-info" : "outline-primary"}
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 34, height: 34 }}
                        onClick={toggleFullscreen}
                        title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                    >
                        <i className={`bi bi-${isFullscreen ? "fullscreen-exit" : "fullscreen"}`}></i>
                    </Button>
                </div>
            </header>
            )}

            <Container fluid className="p-3 p-md-4">
                {/* Today's Exam / Special Event Banner */}
                {(todayEvents.remarks || todayEvents.exams?.length > 0) && (
                    <div
                        className="rounded-4 p-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2"
                        style={{
                            ...glassCard,
                            borderLeft: "4px solid #7c3aed",
                        }}
                    >
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <Badge bg="primary" className="rounded-pill">
                                <i className="bi bi-calendar-event me-1"></i>Today
                            </Badge>
                            {todayEvents.remarks && (
                                <span className="small fw-semibold" style={{ color: t.text }}>
                                    {todayEvents.remarks}
                                </span>
                            )}
                            {todayEvents.exams?.length > 0 && (
                                <span className="small" style={{ color: t.muted }}>
                                    {todayEvents.exams.length} exam{todayEvents.exams.length > 1 ? "s" : ""} scheduled:{" "}
                                    {todayEvents.exams.slice(0, 3).map((ex) => `${ex.exam_name}${ex.room_no ? ` (${ex.room_no})` : ""}`).join(" • ")}
                                </span>
                            )}
                        </div>
                    </div>
                )}

                {/* Double-Booking Conflict Alert Banner */}
                {conflicts.total > 0 && (
                    <div
                        className="rounded-4 px-3 py-2 mb-3 d-flex flex-wrap align-items-center gap-2 text-danger fw-semibold small"
                        style={{
                            background: isDark ? "rgba(220,38,38,0.18)" : "#fef2f2",
                            border: "1px solid #fecaca",
                        }}
                    >
                        <i className="bi bi-exclamation-triangle-fill fs-6"></i>
                        <span>
                            Schedule Conflict Detected: {conflicts.rooms.length} room overlap(s), {conflicts.faculty.length} faculty overlap(s) this period.
                        </span>
                    </div>
                )}
                {/* Live Period Progress Bar */}
                {timingStatus && timingStatus.mode !== "done" && (
                    <div className="rounded-4 px-3 py-2 mb-3 d-flex flex-wrap align-items-center gap-3 lp-no-print" style={glassCard}>
                        {timingStatus.mode === "running" ? (
                            <>
                                <span className="small fw-semibold d-flex align-items-center gap-1" style={{ color: t.text }}>
                                    <i className="bi bi-clock-history text-primary"></i>
                                    Period {timingStatus.period} ({timingStatus.label})
                                </span>
                                <div className="flex-grow-1" style={{ minWidth: 160 }}>
                                    <ProgressBar now={timingStatus.percent} variant="primary" style={{ height: 8, borderRadius: 99 }} />
                                </div>
                                <span className="small fw-semibold lp-tabular text-primary">
                                    {formatDuration(timingStatus.remainingSec)} left ({timingStatus.percent}%)
                                </span>
                            </>
                        ) : (
                            <span className="small fw-semibold d-flex align-items-center gap-2 lp-tabular" style={{ color: t.text }}>
                                <i className="bi bi-hourglass-split text-warning"></i>
                                Next: Period {timingStatus.period} ({timingStatus.label}) starts in{" "}
                                <Badge bg="warning" text="dark">{formatDuration(timingStatus.startsInSec)}</Badge>
                            </span>
                        )}
                    </div>
                )}

                {/* KPI Strip */}
                <Row className="g-2 g-md-3 mb-3">
                    <Col xs={6} md={3}>
                        <Card className="rounded-4 h-100" style={{ ...glassCard, borderTop: "3px solid #0284c7", color: t.text }}>
                            <Card.Body className="py-3 px-3 d-flex align-items-center justify-content-between">
                                <div>
                                    <div className="small" style={{ color: t.muted }}>Running Classes</div>
                                    <div className="fs-2 fw-bold lp-tabular text-primary">
                                        {liveClasses.length}
                                        {labCount > 0 && (
                                            <span className="fs-6 fw-normal ms-2" style={{ color: t.muted }}>({labCount} lab)</span>
                                        )}
                                    </div>
                                </div>
                                <div className="rounded-3 p-2" style={{ background: isDark ? "rgba(56,189,248,0.14)" : "#e0f2fe" }}>
                                    <i className="bi bi-broadcast fs-4 text-primary"></i>
                                </div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="rounded-4 h-100" style={{ ...glassCard, borderTop: "3px solid #16a34a", color: t.text }}>
                            <Card.Body className="py-3 px-3">
                                <div className="d-flex align-items-center justify-content-between">
                                    <div>
                                        <div className="small" style={{ color: t.muted }}>Room Utilization</div>
                                        <div className="fs-4 fw-bold lp-tabular text-success">
                                            {occupiedRoomsCount}/{totalRooms || 0} <span className="fs-6">({utilizationPct}%)</span>
                                        </div>
                                    </div>
                                    <div className="rounded-3 p-2" style={{ background: isDark ? "rgba(34,197,94,0.14)" : "#dcfce7" }}>
                                        <i className="bi bi-door-open fs-4 text-success"></i>
                                    </div>
                                </div>
                                <ProgressBar now={utilizationPct} variant="success" className="mt-2" style={{ height: 5 }} />
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card
                            className="rounded-4 h-100"
                            style={{ ...glassCard, borderTop: "3px solid #d97706", color: t.text, cursor: "pointer" }}
                            onClick={() => {
                                setOnlySubstituted((v) => !v);
                                setPage(0);
                            }}
                            title="Click to filter substituted classes"
                        >
                            <Card.Body className="py-3 px-3 d-flex align-items-center justify-content-between">
                                <div>
                                    <div className="small" style={{ color: t.muted }}>Substitutions</div>
                                    <div className="fs-2 fw-bold lp-tabular text-warning">{substitutedCount}</div>
                                </div>
                                <div className="rounded-3 p-2" style={{ background: isDark ? "rgba(245,158,11,0.14)" : "#fef3c7" }}>
                                    <i className="bi bi-arrow-left-right fs-4 text-warning"></i>
                                </div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="rounded-4 h-100" style={{ ...glassCard, borderTop: "3px solid #7c3aed", color: t.text }}>
                            <Card.Body className="py-3 px-3 d-flex align-items-center justify-content-between">
                                <div>
                                    <div className="small" style={{ color: t.muted }}>Active Notices</div>
                                    <div className="fs-2 fw-bold lp-tabular" style={{ color: isDark ? "#c4b5fd" : "#6d28d9" }}>
                                        {notices.length}
                                    </div>
                                </div>
                                <div className="rounded-3 p-2" style={{ background: isDark ? "rgba(167,139,250,0.14)" : "#ede9fe" }}>
                                    <i className="bi bi-megaphone fs-4" style={{ color: isDark ? "#c4b5fd" : "#6d28d9" }}></i>
                                </div>
                            </Card.Body>
                        </Card>
                    </Col>
                </Row>

                {/* Controls: Day Order + Period Switcher (with counts) + Filters + Sort + Display Mode */}
                {!isKiosk && (
                <div className="rounded-4 p-2 p-md-3 mb-4 d-flex flex-column gap-2 lp-no-print" style={glassCard}>
                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                        <div className="d-flex flex-wrap align-items-center gap-1">
                            <Button
                                size="sm"
                                className="rounded-pill px-3 fw-semibold"
                                variant={!selectedPeriod ? "info" : isDark ? "outline-secondary" : "outline-primary"}
                                onClick={() => navigateParams({ period: null })}
                            >
                                <i className="bi bi-lightning-charge-fill me-1"></i>Live
                            </Button>
                            {periods.map((timing, idx) => {
                                const pNum = idx + 1;
                                const count = periodCounts[pNum] ?? periodCounts[String(pNum)] ?? 0;
                                return (
                                    <Button
                                        key={`${idx}-${timing}`}
                                        size="sm"
                                        className="rounded-pill px-2 px-md-3 fw-semibold lp-tabular"
                                        variant={activePeriod === pNum ? "primary" : "outline-secondary"}
                                        onClick={() => navigateParams({ period: pNum })}
                                        title={`${timing} (${count} classes)`}
                                    >
                                        P{pNum}
                                        {count > 0 && <span className="ms-1 opacity-75" style={{ fontSize: "0.72rem" }}>({count})</span>}
                                    </Button>
                                );
                            })}
                        </div>

                        <div className="d-flex flex-wrap align-items-center gap-1">
                            <span className="small me-1" style={{ color: t.muted }}>Day:</span>
                            <Button
                                size="sm"
                                className="rounded-pill px-2 py-1"
                                variant={!selectedDay ? "success" : "outline-secondary"}
                                onClick={() => navigateParams({ day: null })}
                            >
                                Today
                            </Button>
                            {[1, 2, 3, 4, 5, 6].map((d) => (
                                <Button
                                    key={d}
                                    size="sm"
                                    className="rounded-pill px-2 py-1"
                                    variant={selectedDay === d ? "success" : "outline-secondary"}
                                    onClick={() => navigateParams({ day: d })}
                                    title={`Preview Day Order ${ROMAN[d - 1]}`}
                                >
                                    D{d}
                                </Button>
                            ))}
                        </div>
                    </div>

                    <div className="d-flex flex-wrap align-items-center gap-2 pt-2 border-top" style={{ borderColor: t.cardBorder }}>
                        <div className="position-relative" style={{ minWidth: 190, flex: "1 1 210px" }}>
                            <i
                                className="bi bi-search position-absolute"
                                style={{ left: 12, top: "50%", transform: "translateY(-50%)", fontSize: "0.85rem", color: t.muted }}
                            ></i>
                            <Form.Control
                                ref={searchInputRef}
                                size="sm"
                                placeholder="Search room, class, subject, faculty... (/)"
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setPage(0);
                                }}
                                className={`${t.inputClass} rounded-pill ps-5 pe-4`}
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch("")}
                                    className="btn btn-sm p-0 border-0 position-absolute"
                                    style={{ right: 10, top: "50%", transform: "translateY(-50%)", color: t.muted }}
                                    aria-label="Clear search"
                                >
                                    <i className="bi bi-x-circle-fill"></i>
                                </button>
                            )}
                        </div>

                        {departments.length > 0 && (
                            <Form.Select
                                size="sm"
                                value={deptFilter}
                                onChange={(e) => {
                                    setDeptFilter(e.target.value);
                                    setPage(0);
                                }}
                                className={`${t.inputClass} rounded-pill`}
                                style={{ width: "auto", minWidth: 130 }}
                            >
                                <option value="">All Depts</option>
                                {departments.map((d) => (
                                    <option key={d.name} value={d.code || d.name}>{d.code || d.name}</option>
                                ))}
                            </Form.Select>
                        )}

                        {years.length > 0 && (
                            <Form.Select
                                size="sm"
                                value={yearFilter}
                                onChange={(e) => {
                                    setYearFilter(e.target.value);
                                    setPage(0);
                                }}
                                className={`${t.inputClass} rounded-pill`}
                                style={{ width: "auto", minWidth: 100 }}
                            >
                                <option value="">All Years</option>
                                {years.map((y) => (
                                    <option key={y} value={y}>Year {y}</option>
                                ))}
                            </Form.Select>
                        )}

                        {blocks.length > 0 && (
                            <Form.Select
                                size="sm"
                                value={blockFilter}
                                onChange={(e) => {
                                    setBlockFilter(e.target.value);
                                    setPage(0);
                                }}
                                className={`${t.inputClass} rounded-pill`}
                                style={{ width: "auto", minWidth: 110 }}
                            >
                                <option value="">All Blocks</option>
                                {blocks.map((b) => (
                                    <option key={b} value={b}>{b}</option>
                                ))}
                            </Form.Select>
                        )}

                        {floors.length > 0 && (
                            <Form.Select
                                size="sm"
                                value={floorFilter}
                                onChange={(e) => {
                                    setFloorFilter(e.target.value);
                                    setPage(0);
                                }}
                                className={`${t.inputClass} rounded-pill`}
                                style={{ width: "auto", minWidth: 105 }}
                            >
                                <option value="">All Floors</option>
                                {floors.map((f) => (
                                    <option key={f} value={f}>{f}</option>
                                ))}
                            </Form.Select>
                        )}

                        <Form.Select
                            size="sm"
                            value={typeFilter}
                            onChange={(e) => {
                                setTypeFilter(e.target.value);
                                setPage(0);
                            }}
                            className={`${t.inputClass} rounded-pill`}
                            style={{ width: "auto", minWidth: 105 }}
                        >
                            <option value="">All Types</option>
                            <option value="theory">Theory</option>
                            <option value="lab">Lab / Practical</option>
                        </Form.Select>

                        <Form.Select
                            size="sm"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            className={`${t.inputClass} rounded-pill`}
                            style={{ width: "auto", minWidth: 125 }}
                        >
                            <option value="room">Sort: Room</option>
                            <option value="class">Sort: Class</option>
                            <option value="subject">Sort: Subject</option>
                            <option value="faculty">Sort: Faculty</option>
                            <option value="substituted">Sort: Substitutes</option>
                        </Form.Select>

                        <Button
                            size="sm"
                            className="rounded-pill px-3"
                            variant={onlySubstituted ? "warning" : "outline-secondary"}
                            onClick={() => {
                                setOnlySubstituted((v) => !v);
                                setPage(0);
                            }}
                        >
                            <i className="bi bi-arrow-left-right me-1"></i>Subs
                        </Button>

                        <Button
                            size="sm"
                            className="rounded-pill px-3"
                            variant={viewMode === "departments" ? "primary" : "outline-secondary"}
                            onClick={() => setViewMode((v) => (v === "departments" ? "grid" : "departments"))}
                        >
                            <i className={`bi bi-${viewMode === "departments" ? "bar-chart-fill" : "bar-chart"} me-1`}></i>
                            {viewMode === "departments" ? "Dept View" : "Depts"}
                        </Button>

                        <Button
                            size="sm"
                            className="rounded-pill px-3"
                            variant={density === "compact" ? "primary" : "outline-secondary"}
                            onClick={() => {
                                setDensity((d) => (d === "compact" ? "comfortable" : "compact"));
                                setPage(0);
                            }}
                        >
                            <i className={`bi bi-${density === "compact" ? "grid-3x3-gap-fill" : "grid-fill"} me-1`}></i>
                            {density === "compact" ? "Compact" : "Standard"}
                        </Button>

                        {totalPages > 1 && (
                            <Button
                                size="sm"
                                className="rounded-pill px-3"
                                variant={autoCycle ? "success" : "outline-secondary"}
                                onClick={() => setAutoCycle((a) => !a)}
                            >
                                <i className={`bi bi-${autoCycle ? "collection-play-fill" : "collection-play"} me-1`}></i>
                                {autoCycle ? "Cycling" : "Cycle"}
                            </Button>
                        )}

                        {hasActiveFilters && (
                            <Button
                                size="sm"
                                variant="link"
                                className="text-danger p-0 ms-1 text-decoration-none"
                                onClick={() => {
                                    setSearch("");
                                    setDeptFilter("");
                                    setYearFilter("");
                                    setBlockFilter("");
                                    setFloorFilter("");
                                    setTypeFilter("");
                                    setOnlySubstituted(false);
                                    setPage(0);
                                }}
                            >
                                Clear filters
                            </Button>
                        )}
                    </div>
                </div>
                )}

                {/* Absent / Substituted Summary Strip */}
                {substitutionsSummary.length > 0 && (
                    <div
                        className="rounded-4 p-3 mb-4"
                        style={{
                            ...glassCard,
                            borderLeft: "4px solid #f59e0b",
                        }}
                    >
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <h6 className="fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: t.text }}>
                                <i className="bi bi-arrow-left-right text-warning"></i>
                                Today&apos;s Substitutions (Period {activePeriod})
                                <Badge bg="warning" text="dark" className="lp-tabular">{substitutionsSummary.length}</Badge>
                            </h6>
                            <Button
                                size="sm"
                                variant="link"
                                className="p-0 text-decoration-none lp-no-print"
                                onClick={() => setShowSubStrip((v) => !v)}
                            >
                                {showSubStrip ? "Hide" : "Show"}
                            </Button>
                        </div>
                        {showSubStrip && (
                            <Row className="g-2">
                                {substitutionsSummary.map((sub) => (
                                    <Col sm={6} lg={4} key={sub.id}>
                                        <div
                                            className="p-2 px-3 rounded-3 small h-100"
                                            style={{ background: t.noticeItemBg, border: `1px solid ${t.cardBorder}` }}
                                        >
                                            <div className="d-flex justify-content-between fw-semibold">
                                                <span className="text-truncate">{sub.class_name}</span>
                                                <span className="text-primary ms-2">{sub.room_no}</span>
                                            </div>
                                            <div className="text-truncate" style={{ color: t.muted }}>{sub.subject_name}</div>
                                            <div className="mt-1">
                                                <span className="text-danger text-decoration-line-through">{sub.original_faculty}</span>
                                                <i className="bi bi-arrow-right mx-1" style={{ color: t.muted }}></i>
                                                <span className="text-success fw-semibold">{sub.substitute_faculty}</span>
                                            </div>
                                        </div>
                                    </Col>
                                ))}
                            </Row>
                        )}
                    </div>
                )}

                <Row className="g-4">
                    <Col lg={9}>
                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                            <h5 className="fw-bold mb-0" style={{ color: t.text }}>
                                <i className="bi bi-grid-1x2-fill text-primary me-2"></i>
                                Running Classes
                                <Badge bg="secondary" className="ms-2 lp-tabular">{filteredClasses.length}</Badge>
                                {typeFilter && (
                                    <Badge bg="info" text="dark" className="ms-2 text-uppercase">{typeFilter}</Badge>
                                )}
                                {onlySubstituted && (
                                    <Badge bg="warning" text="dark" className="ms-2">Substitutes Only</Badge>
                                )}
                            </h5>

                            <div className="d-flex align-items-center gap-2 lp-no-print">
                                {totalPages > 1 && (
                                    <div className="d-flex align-items-center gap-1">
                                        <Button
                                            size="sm"
                                            variant={t.btnOutline}
                                            className="rounded-circle py-0 px-2"
                                            disabled={currentPage === 0}
                                            onClick={() => setPage((p) => Math.max(0, p - 1))}
                                        >
                                            ‹
                                        </Button>
                                        <span className="small lp-tabular" style={{ color: t.muted }}>
                                            {currentPage + 1}/{totalPages}
                                        </span>
                                        <Button
                                            size="sm"
                                            variant={t.btnOutline}
                                            className="rounded-circle py-0 px-2"
                                            disabled={currentPage >= totalPages - 1}
                                            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                                        >
                                            ›
                                        </Button>
                                    </div>
                                )}
                                {activeTimingLabel && (
                                    <span className="small" style={{ color: t.muted }}>{activeTimingLabel}</span>
                                )}
                            </div>
                        </div>

                        {!isWorkingDay ? (
                            <Card className="rounded-4 text-center py-5" style={{ ...glassCard, color: t.text }}>
                                <Card.Body>
                                    <i className="bi bi-moon-stars fs-1 text-primary d-block mb-2"></i>
                                    <h4 className="fw-bold">Campus Closed / Non-Working Day</h4>
                                    <div style={{ color: t.muted }}>No regular classes scheduled today.</div>
                                </Card.Body>
                            </Card>
                        ) : visibleClasses.length === 0 ? (
                            <Card className="rounded-4 text-center py-5" style={{ ...glassCard, color: t.text }}>
                                <Card.Body>
                                    <i className="bi bi-cup-hot fs-1 text-warning d-block mb-2"></i>
                                    <h4 className="fw-bold">
                                        {hasActiveFilters
                                            ? "No matching classes found"
                                            : activePeriod
                                            ? "No Scheduled Classes This Period"
                                            : "Between Periods / Outside College Hours"}
                                    </h4>
                                    <div style={{ color: t.muted }}>Display auto-updates every {refreshInterval} seconds.</div>
                                </Card.Body>
                            </Card>
                        ) : viewMode === "departments" ? (
                            <Card className="rounded-4" style={{ ...glassCard, color: t.text }}>
                                <Card.Body className="p-3 p-md-4">
                                    <h6 className="fw-bold mb-3">Department Activity Breakdown (Period {activePeriod || "—"})</h6>
                                    {departmentStats.length === 0 ? (
                                        <div className="small" style={{ color: t.muted }}>No active department classes this period.</div>
                                    ) : (
                                        departmentStats.map((d) => {
                                            const maxTotal = Math.max(...departmentStats.map((x) => x.total), 1);
                                            const pct = Math.round((d.total / maxTotal) * 100);
                                            return (
                                                <div
                                                    key={d.name}
                                                    className="mb-3"
                                                    style={{ cursor: "pointer" }}
                                                    onClick={() => {
                                                        setDeptFilter(d.code || d.name);
                                                        setViewMode("grid");
                                                    }}
                                                    title="Click to filter classes in this department"
                                                >
                                                    <div className="d-flex justify-content-between align-items-center small mb-1">
                                                        <span className="fw-bold">{d.name} <span style={{ color: t.muted }}>({d.code})</span></span>
                                                        <span className="lp-tabular d-flex align-items-center gap-2">
                                                            <Badge bg="primary">{d.total} classes</Badge>
                                                            {d.labs > 0 && <Badge bg="info" text="dark">{d.labs} lab</Badge>}
                                                            {d.substituted > 0 && <Badge bg="warning" text="dark">{d.substituted} sub</Badge>}
                                                        </span>
                                                    </div>
                                                    <ProgressBar now={pct} variant="primary" style={{ height: 8, borderRadius: 99 }} />
                                                </div>
                                            );
                                        })
                                    )}
                                </Card.Body>
                            </Card>
                        ) : (
                            <Row className={density === "compact" ? "g-2" : "g-3"}>
                                {visibleClasses.map((c) => {
                                    const cardContent = (
                                        <Card
                                            className="lp-class-card h-100 rounded-4"
                                            style={{
                                                background: c.is_substituted ? t.subCardBg : t.cardBg,
                                                border: `1px solid ${t.cardBorder}`,
                                                borderLeft: `4px solid ${c.is_substituted ? "#f59e0b" : c.is_lab ? "#0d9488" : "#2563eb"}`,
                                                color: t.text,
                                                boxShadow: isDark ? "none" : "0 2px 10px rgba(15,23,42,0.04)",
                                            }}
                                        >
                                            <Card.Body className={density === "compact" ? "p-2 px-3" : "p-3"}>
                                                <div className="d-flex justify-content-between align-items-center gap-1 mb-2">
                                                    <span
                                                        className="badge rounded-pill px-2 py-1 fw-bold text-truncate"
                                                        style={{ background: t.roomBadgeBg, color: t.roomBadgeColor, maxWidth: "60%" }}
                                                        title={c.is_fallback_room ? "Derived from class block/floor/name" : `Room ${c.room_no}`}
                                                    >
                                                        <i className={`bi bi-${c.is_fallback_room ? "building" : "geo-alt-fill"} me-1 text-primary`}></i>
                                                        {c.is_fallback_room ? c.room_no : `Room ${c.room_no}`}
                                                    </span>
                                                    <div className="d-flex align-items-center gap-1">
                                                        {(c.has_room_conflict || c.has_faculty_conflict) && (
                                                            <Badge bg="danger" className="rounded-pill" title="Double-booking conflict detected">
                                                                <i className="bi bi-exclamation-triangle-fill"></i>
                                                            </Badge>
                                                        )}
                                                        {c.is_lab && (
                                                            <Badge bg="info" text="dark" className="rounded-pill">Lab</Badge>
                                                        )}
                                                        {c.is_substituted ? (
                                                            <Badge bg="warning" text="dark" className="rounded-pill">Sub</Badge>
                                                        ) : c.subject_code ? (
                                                            <Badge bg="primary" className="rounded-pill">{c.subject_code}</Badge>
                                                        ) : null}
                                                    </div>
                                                </div>

                                                <div className="d-flex align-items-center justify-content-between gap-2">
                                                    <div className={`fw-bold text-truncate ${density === "compact" ? "small" : "fs-6"}`} style={{ color: t.text }}>
                                                        {c.class_name}
                                                    </div>
                                                    {c.department_code && (
                                                        <span className="small fw-semibold" style={{ color: t.muted, fontSize: "0.7rem" }}>
                                                            {c.department_code}
                                                        </span>
                                                    )}
                                                </div>

                                                <div
                                                    className="small mt-0.5 fw-medium text-truncate"
                                                    style={{ color: t.subjectColor }}
                                                    title={c.subject_name}
                                                >
                                                    {c.subject_name}
                                                </div>

                                                <div
                                                    className={`small mt-2 pt-2 border-top ${t.dividerClass} d-flex align-items-center justify-content-between gap-1`}
                                                    style={{ color: t.muted }}
                                                >
                                                    <span className="d-flex align-items-center gap-1 text-truncate">
                                                        <i className="bi bi-person-circle"></i>
                                                        <span className="text-truncate">{c.faculty_name}</span>
                                                    </span>
                                                    {c.class_id && (
                                                        <i className="bi bi-box-arrow-up-right lp-no-print" style={{ fontSize: "0.7rem" }}></i>
                                                    )}
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    );

                                    return (
                                        <Col sm={6} xl={density === "compact" ? 3 : 4} key={c.id}>
                                            {c.class_id ? (
                                                <Link
                                                    href={`/public/timetable/${c.class_id}`}
                                                    className="lp-card-link"
                                                    title={`Open full timetable for ${c.class_name}`}
                                                >
                                                    {cardContent}
                                                </Link>
                                            ) : (
                                                cardContent
                                            )}
                                        </Col>
                                    );
                                })}
                            </Row>
                        )}

                        {/* Up Next Preview */}
                        {upNext && upNext.classes?.length > 0 && (
                            <div className="rounded-4 p-3 mt-4 lp-no-print" style={glassCard}>
                                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                                    <h6 className="fw-bold mb-0" style={{ color: t.text }}>
                                        <i className="bi bi-skip-forward-circle-fill text-primary me-2"></i>
                                        Up Next: Period {upNext.period}
                                        <span className="small fw-normal ms-2" style={{ color: t.muted }}>
                                            ({upNext.timing_label} • {upNext.total_count} classes)
                                        </span>
                                    </h6>
                                    <div className="d-flex align-items-center gap-2">
                                        <Button
                                            size="sm"
                                            variant="outline-primary"
                                            className="rounded-pill px-3"
                                            onClick={() => navigateParams({ period: upNext.period })}
                                        >
                                            Switch to P{upNext.period}
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="link"
                                            className="p-0 text-decoration-none"
                                            onClick={() => setShowUpNext((v) => !v)}
                                        >
                                            {showUpNext ? "Hide" : "Show"}
                                        </Button>
                                    </div>
                                </div>
                                {showUpNext && (
                                    <Row className="g-2 mt-1">
                                        {upNext.classes.slice(0, 6).map((u) => (
                                            <Col sm={6} md={4} key={u.id}>
                                                <div
                                                    className="p-2 px-3 rounded-3 h-100"
                                                    style={{ background: t.noticeItemBg, border: `1px solid ${t.cardBorder}` }}
                                                >
                                                    <div className="d-flex justify-content-between align-items-center small fw-semibold">
                                                        <span className="text-truncate">{u.class_name}</span>
                                                        <span className="text-primary ms-2">{u.room_no}</span>
                                                    </div>
                                                    <div className="small text-truncate" style={{ color: t.muted }}>
                                                        {u.subject_name} • {u.faculty_name}
                                                    </div>
                                                </div>
                                            </Col>
                                        ))}
                                    </Row>
                                )}
                            </div>
                        )}
                    </Col>

                    <Col lg={3}>
                        {/* Free Rooms with Free-Next-Period badge */}
                        <div className="rounded-4 p-3 mb-4" style={glassCard}>
                            <h6 className="fw-bold mb-2 d-flex align-items-center justify-content-between" style={{ color: t.text }}>
                                <span>
                                    <i className="bi bi-door-open-fill text-success me-2"></i>
                                    Free Rooms
                                </span>
                                <Badge bg="success" className="lp-tabular">{freeRooms.length}</Badge>
                            </h6>
                            {totalRooms > 0 && (
                                <div className="mb-2">
                                    <div className="d-flex justify-content-between small mb-1" style={{ color: t.muted, fontSize: "0.75rem" }}>
                                        <span>Occupied {occupiedRoomsCount}/{totalRooms}</span>
                                        <span className="lp-tabular">{utilizationPct}%</span>
                                    </div>
                                    <ProgressBar now={utilizationPct} variant="success" style={{ height: 5 }} />
                                </div>
                            )}
                            <div className="small mb-2" style={{ color: t.muted, fontSize: "0.7rem" }}>
                                <span className="fw-bold text-success">★</span> Also free next period
                            </div>
                            {freeRooms.length > 0 && (
                                <Form.Control
                                    size="sm"
                                    placeholder="Filter free rooms..."
                                    value={roomSearch}
                                    onChange={(e) => setRoomSearch(e.target.value)}
                                    className={`${t.inputClass} rounded-pill mb-2 px-3 lp-no-print`}
                                />
                            )}
                            {groupedFreeRooms.length === 0 ? (
                                <span className="small" style={{ color: t.muted }}>
                                    {freeRooms.length === 0 ? "All rooms occupied / N/A" : "No matching free rooms"}
                                </span>
                            ) : (
                                groupedFreeRooms.map(([group, rooms]) => (
                                    <div key={group} className="mb-2">
                                        {groupedFreeRooms.length > 1 && (
                                            <div className="small fw-semibold mb-1" style={{ color: t.muted, fontSize: "0.72rem" }}>
                                                {group}
                                            </div>
                                        )}
                                        <div className="d-flex flex-wrap gap-1">
                                            {rooms.map((r) => (
                                                <button
                                                    type="button"
                                                    key={`${group}-${r.room_no}`}
                                                    className="badge rounded-pill py-1 px-2 fw-semibold border-0"
                                                    style={{
                                                        background: t.freeRoomBg,
                                                        outline: `1px solid ${t.freeRoomBorder}`,
                                                        color: t.freeRoomColor,
                                                        fontSize: "0.78rem",
                                                        cursor: "pointer",
                                                    }}
                                                    onClick={() => setSelectedRoomDrawer(r.room_no)}
                                                    title={r.free_next_period ? "Free now & next period — click for full schedule" : "Click for full day schedule"}
                                                >
                                                    {r.free_next_period ? "★ " : ""}
                                                    {r.room_no}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Campus Notices */}
                        <div className="rounded-4 p-3" style={glassCard}>
                            <h6 className="fw-bold mb-3 d-flex align-items-center justify-content-between" style={{ color: t.text }}>
                                <span>
                                    <i className="bi bi-megaphone-fill text-warning me-2"></i>
                                    Campus Notices
                                </span>
                                <Badge bg="secondary" className="lp-tabular">{notices.length}</Badge>
                            </h6>
                            {notices.length === 0 ? (
                                <div className="small" style={{ color: t.muted }}>No active public notices.</div>
                            ) : (
                                notices.map((n) => (
                                    <div
                                        key={n.id}
                                        className="p-2 px-3 mb-2 rounded-3"
                                        style={{
                                            background: t.noticeItemBg,
                                            border: isDark ? "none" : `1px solid ${t.cardBorder}`,
                                            borderLeft: `3px solid ${n.priority === "urgent" ? "#ef4444" : n.priority === "high" ? "#f59e0b" : "#2563eb"}`,
                                            color: t.text,
                                            cursor: "pointer",
                                        }}
                                        onClick={() => setActiveNotice(n)}
                                    >
                                        <div className="d-flex align-items-center justify-content-between gap-1 mb-1">
                                            <div className="d-flex align-items-center gap-1">
                                                {n.is_pinned && <i className="bi bi-pin-angle-fill text-danger" style={{ fontSize: "0.72rem" }}></i>}
                                                <Badge
                                                    bg={n.priority === "urgent" ? "danger" : n.priority === "high" ? "warning" : "primary"}
                                                    text={n.priority === "high" ? "dark" : undefined}
                                                    style={{ fontSize: "0.62rem" }}
                                                >
                                                    {n.priority}
                                                </Badge>
                                            </div>
                                            <span className="small" style={{ color: t.muted, fontSize: "0.68rem" }}>{n.category}</span>
                                        </div>
                                        <div className="small fw-semibold">{n.title}</div>
                                        {n.excerpt && (
                                            <div className="small mt-1" style={{ color: t.muted, fontSize: "0.74rem" }}>
                                                {n.excerpt}
                                            </div>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    </Col>
                </Row>
            </Container>

            {/* Bottom Scrolling Urgent / Pinned Notice Ticker */}
            {tickerNotices.length > 0 && (
                <div
                    className="fixed-bottom px-3 py-2 d-flex align-items-center gap-3 lp-ticker-wrap lp-no-print"
                    style={{
                        background: isDark ? "rgba(15, 23, 42, 0.96)" : "rgba(20, 43, 74, 0.96)",
                        color: "#f8fafc",
                        borderTop: "2px solid #f59e0b",
                        zIndex: 1020,
                    }}
                >
                    <Badge bg="warning" text="dark" className="text-uppercase flex-shrink-0">
                        <i className="bi bi-megaphone-fill me-1"></i>Alert
                    </Badge>
                    <div className="overflow-hidden flex-grow-1">
                        <div className="lp-ticker-track small fw-semibold">
                            {tickerNotices.map((n, i) => (
                                <span
                                    key={n.id}
                                    className="me-5"
                                    style={{ cursor: "pointer" }}
                                    onClick={() => setActiveNotice(n)}
                                >
                                    [{String(n.priority || "notice").toUpperCase()}] {n.title}
                                    {n.excerpt ? ` — ${n.excerpt}` : ""}
                                    {i < tickerNotices.length - 1 ? "   •" : ""}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* QR Code Modal */}
            <Modal show={qrOpen} onHide={() => setQrOpen(false)} centered size="sm">
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">Scan on Mobile</Modal.Title>
                </Modal.Header>
                <Modal.Body className="text-center">
                    <div className="btn-group btn-group-sm mb-3 w-100">
                        <Button
                            variant={qrTarget === "live" ? "primary" : "outline-primary"}
                            onClick={() => setQrTarget("live")}
                        >
                            This Live View
                        </Button>
                        <Button
                            variant={qrTarget === "directory" ? "primary" : "outline-primary"}
                            onClick={() => setQrTarget("directory")}
                        >
                            All Timetables
                        </Button>
                    </div>
                    {qrDataUrl ? (
                        <img src={qrDataUrl} alt="Live Pulse QR Code" className="img-fluid rounded border p-1 bg-white" />
                    ) : (
                        <div className="text-muted small py-4">Generating QR code...</div>
                    )}
                    <div className="small text-muted mt-2">
                        Point any phone camera to open {qrTarget === "live" ? "this exact filtered board" : "the public timetable directory"}.
                    </div>
                </Modal.Body>
            </Modal>

            {/* Faculty Locator Modal */}
            <Modal show={facultyModalOpen} onHide={() => setFacultyModalOpen(false)} centered size="lg">
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">
                        <i className="bi bi-person-badge text-primary me-2"></i>
                        Find a Faculty Now (Period {activePeriod || "—"})
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <Form.Control
                        size="sm"
                        placeholder="Search faculty name, department, or room..."
                        value={facultySearch}
                        onChange={(e) => setFacultySearch(e.target.value)}
                        className="mb-3 rounded-pill px-3"
                        autoFocus
                    />
                    <div style={{ maxHeight: 380, overflowY: "auto" }}>
                        {filteredFaculty.length === 0 ? (
                            <div className="text-muted small text-center py-4">No matching faculty found.</div>
                        ) : (
                            filteredFaculty.map((f) => (
                                <div
                                    key={f.name}
                                    className="d-flex justify-content-between align-items-center p-2 border-bottom"
                                >
                                    <div>
                                        <div className="fw-semibold small">{f.name}</div>
                                        <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                                            {f.department || "General"}
                                            {!f.is_free && ` • ${f.class_name} (${f.subject_name})`}
                                        </div>
                                    </div>
                                    {f.is_free ? (
                                        <Badge bg="success" className="rounded-pill">Free Now</Badge>
                                    ) : (
                                        <Badge bg="primary" className="rounded-pill">Room {f.room_no}</Badge>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </Modal.Body>
            </Modal>

            {/* Full-day Room Schedule Modal */}
            <Modal show={Boolean(selectedRoomDrawer)} onHide={() => setSelectedRoomDrawer(null)} centered>
                {selectedRoomDrawer && (
                    <>
                        <Modal.Header closeButton>
                            <Modal.Title className="fs-6 fw-bold">
                                <i className="bi bi-door-open text-success me-2"></i>
                                Room {selectedRoomDrawer} — Day Order {dayOrder ? ROMAN[dayOrder - 1] || dayOrder : "—"} Schedule
                            </Modal.Title>
                        </Modal.Header>
                        <Modal.Body>
                            {(() => {
                                const entries = roomSchedules[selectedRoomDrawer.toLowerCase()] || [];
                                return periods.map((timing, idx) => {
                                    const pNum = idx + 1;
                                    const slot = entries.find((e) => e.period_no === pNum);
                                    return (
                                        <div
                                            key={pNum}
                                            className={`d-flex justify-content-between align-items-center p-2 px-3 mb-2 rounded-3 ${
                                                activePeriod === pNum ? "border border-primary bg-primary bg-opacity-10" : "border"
                                            }`}
                                        >
                                            <div>
                                                <div className="fw-bold small">
                                                    Period {pNum} <span className="text-muted fw-normal">({timing})</span>
                                                </div>
                                                <div className="small text-muted">
                                                    {slot ? `${slot.class_name} • ${slot.subject_name} • ${slot.faculty_name}` : "Free / Unassigned"}
                                                </div>
                                            </div>
                                            <Badge bg={slot ? "secondary" : "success"} className="rounded-pill">
                                                {slot ? "Busy" : "Free"}
                                            </Badge>
                                        </div>
                                    );
                                });
                            })()}
                        </Modal.Body>
                    </>
                )}
            </Modal>

            {/* Notice Detail Modal */}
            <Modal show={Boolean(activeNotice)} onHide={() => setActiveNotice(null)} centered>
                {activeNotice && (
                    <>
                        <Modal.Header closeButton>
                            <Modal.Title className="fs-6 fw-bold d-flex align-items-center gap-2">
                                {activeNotice.is_pinned && <i className="bi bi-pin-angle-fill text-danger"></i>}
                                {activeNotice.title}
                            </Modal.Title>
                        </Modal.Header>
                        <Modal.Body>
                            <div className="d-flex flex-wrap gap-2 mb-3">
                                <Badge bg={activeNotice.priority === "urgent" ? "danger" : activeNotice.priority === "high" ? "warning" : "primary"}>
                                    {activeNotice.priority}
                                </Badge>
                                <Badge bg="secondary">{activeNotice.category}</Badge>
                                {activeNotice.expires_at && (
                                    <Badge bg="light" text="dark" className="border">
                                        Valid till {activeNotice.expires_at}
                                    </Badge>
                                )}
                            </div>
                            <div style={{ whiteSpace: "pre-line", fontSize: "0.95rem" }}>
                                {activeNotice.body || activeNotice.excerpt || "No additional details."}
                            </div>
                        </Modal.Body>
                        <Modal.Footer>
                            <Button variant="secondary" size="sm" onClick={() => setActiveNotice(null)}>
                                Close
                            </Button>
                        </Modal.Footer>
                    </>
                )}
            </Modal>
        </div>
    );
}
