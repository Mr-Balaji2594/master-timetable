import { Head, router, usePage } from "@inertiajs/react";
import { Badge, Button, Col, Form, InputGroup, Modal, Row, Spinner } from "react-bootstrap";
import { useEffect, useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import { ShadcnBadge } from "../../Components/ui/badge";
import { ShadcnButton } from "../../Components/ui/button";
import { ShadcnCard, CardContent } from "../../Components/ui/card";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const MONTH_NAMES = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

const WEEKDAYS = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
];

const isMobile = () =>
    typeof window !== "undefined" && window.innerWidth <= 768;

const formatDisplayDate = (dateStr) => {
    if (!dateStr) return "-";
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y} (${WEEKDAYS[dt.getDay()]})`;
};

export default function Index({ years, academicYear, session, calendar, canEdit = false }) {
    const { flash } = usePage().props;
    const calRef = useRef(null);
    const [typeFilter, setTypeFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [selectedDay, setSelectedDay] = useState(null);
    const [showEditModal, setShowEditModal] = useState(false);
    const [showBulkModal, setShowBulkModal] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editForm, setEditForm] = useState({
        calendar_date: "",
        academic_year: academicYear || "2026-27",
        session: session || "June-November",
        is_working_day: true,
        day_order: "I",
        remarks: "",
    });
    const [bulkForm, setBulkForm] = useState({
        from_date: "",
        to_date: "",
        academic_year: academicYear || "2026-27",
        session: session || "June-November",
        is_working_day: false,
        weekdays: [],
        auto_day_order: false,
        start_day_order: 1,
        remarks: "",
    });

    const openEditDay = (day = null) => {
        setEditForm({
            calendar_date: day?.calendar_date || new Date().toISOString().slice(0, 10),
            academic_year: day?.academic_year || academicYear || "2026-27",
            session: day?.session || session || "June-November",
            is_working_day: day ? Boolean(day.is_working_day) : true,
            day_order: day?.day_order || "I",
            remarks: day?.remarks && day.remarks !== "No calendar entry for this date" ? day.remarks : "",
        });
        setSelectedDay(null);
        setShowEditModal(true);
    };

    const submitEditDay = (e) => {
        e.preventDefault();
        setSaving(true);
        router.post("/academic-calendar", editForm, {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => setShowEditModal(false),
        });
    };

    const submitBulk = (e) => {
        e.preventDefault();
        setSaving(true);
        router.post("/academic-calendar/bulk", bulkForm, {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => setShowBulkModal(false),
        });
    };

    const toggleWeekday = (wd) => {
        setBulkForm((f) => ({
            ...f,
            weekdays: f.weekdays.includes(wd)
                ? f.weekdays.filter((w) => w !== wd)
                : [...f.weekdays, wd],
        }));
    };

    const handleDeleteDay = async (day) => {
        if (!day?.calendar_date) return;
        const res = await showConfirmCustom({
            title: `Remove ${day.calendar_date}?`,
            text: "This calendar entry will be deleted.",
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (!res.isConfirmed) return;
        router.delete(`/academic-calendar/${day.calendar_date}`, {
            preserveScroll: true,
            onSuccess: () => setSelectedDay(null),
        });
    };

    const calendarByDate = useMemo(() => {
        const map = {};
        (calendar || []).forEach((d) => {
            map[d.calendar_date] = d;
        });
        return map;
    }, [calendar]);

    const firstDate = calendar?.[0]?.calendar_date;
    const lastDate = calendar?.[calendar.length - 1]?.calendar_date;

    const firstMonth = firstDate ? Number(firstDate.slice(5, 7)) : 1;
    const firstYear = firstDate
        ? Number(firstDate.slice(0, 4))
        : new Date().getFullYear();
    const lastMonth = lastDate ? Number(lastDate.slice(5, 7)) : 12;
    const lastYear = lastDate
        ? Number(lastDate.slice(0, 4))
        : new Date().getFullYear();

    const monthOptions = useMemo(() => {
        const options = [];
        let y = firstYear;
        let m = firstMonth;
        while (y < lastYear || (y === lastYear && m <= lastMonth)) {
            options.push({
                value: `${y}-${String(m).padStart(2, "0")}`,
                label: `${MONTH_NAMES[m - 1]} ${y}`,
            });
            m++;
            if (m > 12) {
                m = 1;
                y++;
            }
        }
        return options;
    }, [firstYear, firstMonth, lastYear, lastMonth]);

    const today = new Date();
    const todayYm = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    const inRange = monthOptions.some((o) => o.value === todayYm);
    const openYm = inRange
        ? todayYm
        : `${String(firstYear).padStart(4, "0")}-${String(firstMonth).padStart(2, "0")}`;

    const [currentYm, setCurrentYm] = useState(openYm);

    useEffect(() => {
        setCurrentYm(openYm);
        const api = calRef.current?.getApi();
        if (api && openYm) {
            api.gotoDate(`${openYm}-01`);
        }
    }, [academicYear, session, openYm]);

    const events = useMemo(() => {
        const q = search.trim().toLowerCase();

        return (calendar || []).flatMap((d) => {
            const hasRemark =
                d.remarks && !/^(sunday|saturday)$/i.test(d.remarks);
            const out = [];

            if (d.is_working_day) {
                out.push({
                    start: d.calendar_date,
                    allDay: true,
                    title: d.day_order
                        ? `Working Day ${d.day_order}`
                        : "Working Day",
                    color: "#16a34a",
                    textColor: "#fff",
                    extendedProps: { ...d, label: "working" },
                });
            }
            if (hasRemark) {
                out.push({
                    start: d.calendar_date,
                    allDay: true,
                    title: d.remarks,
                    color: "#f59e0b",
                    textColor: "#431407",
                    extendedProps: { ...d, label: "holiday" },
                });
            }
            if (!d.is_working_day && !hasRemark) {
                out.push({
                    start: d.calendar_date,
                    allDay: true,
                    title: "Non-working",
                    color: "#fca5a5",
                    textColor: "#7f1d1d",
                    extendedProps: { ...d, label: "nonworking" },
                });
            }

            return out.filter((ev) => {
                if (typeFilter !== "all" && ev.extendedProps.label !== typeFilter) {
                    return false;
                }
                if (q) {
                    const hay = `${ev.title} ${d.day_order || ""} ${d.remarks || ""} ${d.calendar_date}`.toLowerCase();
                    return hay.includes(q);
                }
                return true;
            });
        });
    }, [calendar, typeFilter, search]);

    const applyFilters = (key, value) => {
        const data = { academic_year: academicYear, session };
        if (key) data[key] = value || "";
        router.get("/academic-calendar", data, {
            preserveState: true,
            replace: true,
        });
    };

    const goToMonth = (ym) => {
        if (!ym) return;
        setCurrentYm(ym);
        const [y, m] = String(ym).split("-").map(Number);
        const api = calRef.current?.getApi();
        if (api) api.gotoDate(new Date(y, m - 1, 1));
    };

    const summary = useMemo(() => {
        let working = 0,
            nonWorking = 0,
            holidays = 0;
        const total = (calendar || []).length;
        (calendar || []).forEach((d) => {
            if (d.is_working_day) working++;
            else {
                nonWorking++;
                if (d.remarks && !/sunday/i.test(d.remarks || "")) holidays++;
            }
        });
        return { total, working, nonWorking, holidays };
    }, [calendar]);

    const yearOptions = useMemo(
        () =>
            [...new Set((years || []).map((y) => y.academic_year))].map((y) => ({
                value: y,
                label: y,
            })),
        [years],
    );

    const sessionOptions = useMemo(
        () =>
            [...new Set((years || []).map((y) => y.session))].map((s) => ({
                value: s,
                label: s,
            })),
        [years],
    );

    const toggleTypeFilter = (type) => {
        setTypeFilter((prev) => (prev === type ? "all" : type));
    };

    const hasActiveFilters = typeFilter !== "all" || search.trim() !== "";
    const clearAllFilters = () => {
        setTypeFilter("all");
        setSearch("");
    };
    const jumpToToday = () => {
        const api = calRef.current?.getApi();
        if (api) api.today();
    };

    return (
        <AuthenticatedLayout>
            <Head title="Academic Calendar - Master Timetable" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <ShadcnCard id="print-area">
                <CardContent className="pt-4">
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                        <div>
                            <h4 className="mb-1 fw-bold">
                                <i className="bi bi-calendar2-week me-2 text-primary"></i>
                                Academic Calendar
                            </h4>
                            <p className="text-muted small mb-0">
                                {academicYear
                                    ? `Working days, day orders, and scheduled holidays for ${academicYear} — ${session}.`
                                    : "Browse working days, day orders, and scheduled holidays."}
                            </p>
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-2 no-print">
                            {canEdit && (
                                <>
                                    <Button size="sm" variant="primary" onClick={() => openEditDay(null)}>
                                        <i className="bi bi-plus-lg me-1"></i>
                                        Add / Edit Date
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline-primary"
                                        onClick={() => {
                                            setBulkForm((f) => ({
                                                ...f,
                                                academic_year: academicYear || "2026-27",
                                                session: session || "June-November",
                                            }));
                                            setShowBulkModal(true);
                                        }}
                                    >
                                        <i className="bi bi-calendar-range me-1"></i>
                                        Bulk Update
                                    </Button>
                                </>
                            )}
                            <ShadcnButton
                                size="sm"
                                variant="outline"
                                onClick={jumpToToday}
                            >
                                <i className="bi bi-calendar-check me-1"></i>
                                Today
                            </ShadcnButton>
                            {hasActiveFilters && (
                                <ShadcnButton
                                    size="sm"
                                    variant="outline"
                                    onClick={clearAllFilters}
                                >
                                    <i className="bi bi-x-circle me-1"></i>
                                    Clear Filters
                                </ShadcnButton>
                            )}
                            <ShadcnButton
                                size="sm"
                                variant="outline"
                                onClick={() => window.print()}
                            >
                                <i className="bi bi-printer me-1"></i>
                                Print
                            </ShadcnButton>
                        </div>
                    </div>

                    <Row className="mb-3 g-2 no-print">
                        <Col md={3}>
                            <Select2
                                value={academicYear || ""}
                                onChange={(v) =>
                                    applyFilters("academic_year", v)
                                }
                                options={yearOptions}
                                placeholder="Academic Year"
                            />
                        </Col>
                        <Col md={3}>
                            <Select2
                                value={session || ""}
                                onChange={(v) => applyFilters("session", v)}
                                options={sessionOptions}
                                placeholder="Session"
                            />
                        </Col>
                        <Col md={3}>
                            <Select2
                                value={currentYm}
                                onChange={(v) => goToMonth(v)}
                                options={monthOptions}
                                placeholder="Jump to Month"
                            />
                        </Col>
                        <Col md={3}>
                            <InputGroup>
                                <InputGroup.Text className="bg-white">
                                    <i className="bi bi-search text-muted"></i>
                                </InputGroup.Text>
                                <Form.Control
                                    type="text"
                                    placeholder="Search holiday or day order..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                                {search && (
                                    <Button
                                        variant="outline-secondary"
                                        onClick={() => setSearch("")}
                                    >
                                        <i className="bi bi-x"></i>
                                    </Button>
                                )}
                            </InputGroup>
                        </Col>
                    </Row>

                    <Row className="mb-3 g-3">
                        <Col xs={6} md={3}>
                            <ShadcnCard
                                className={`ac-summary-card ${typeFilter === "all" ? "ac-card-active" : ""}`}
                                onClick={() => setTypeFilter("all")}
                                role="button"
                                title="Show all calendar entries"
                            >
                                <CardContent className="d-flex align-items-center gap-3 py-3 pt-3">
                                    <div className="ac-summary-icon ac-total">
                                        <i className="bi bi-calendar3"></i>
                                    </div>
                                    <div>
                                        <div className="text-muted small">
                                            Total Entries
                                        </div>
                                        <div className="ac-summary-value">
                                            {summary.total}
                                        </div>
                                    </div>
                                </CardContent>
                            </ShadcnCard>
                        </Col>
                        <Col xs={6} md={3}>
                            <ShadcnCard
                                className={`ac-summary-card ${typeFilter === "working" ? "ac-card-active" : ""}`}
                                onClick={() => toggleTypeFilter("working")}
                                role="button"
                                title="Click to filter working days"
                            >
                                <CardContent className="d-flex align-items-center gap-3 py-3 pt-3">
                                    <div className="ac-summary-icon ac-working">
                                        <i className="bi bi-check2-circle"></i>
                                    </div>
                                    <div>
                                        <div className="text-muted small">
                                            Working Days
                                        </div>
                                        <div className="ac-summary-value">
                                            {summary.working}
                                        </div>
                                    </div>
                                </CardContent>
                            </ShadcnCard>
                        </Col>
                        <Col xs={6} md={3}>
                            <ShadcnCard
                                className={`ac-summary-card ${typeFilter === "nonworking" ? "ac-card-active" : ""}`}
                                onClick={() => toggleTypeFilter("nonworking")}
                                role="button"
                                title="Click to filter non-working days"
                            >
                                <CardContent className="d-flex align-items-center gap-3 py-3 pt-3">
                                    <div className="ac-summary-icon ac-nonworking">
                                        <i className="bi bi-slash-circle"></i>
                                    </div>
                                    <div>
                                        <div className="text-muted small">
                                            Non-Working Days
                                        </div>
                                        <div className="ac-summary-value">
                                            {summary.nonWorking}
                                        </div>
                                    </div>
                                </CardContent>
                            </ShadcnCard>
                        </Col>
                        <Col xs={6} md={3}>
                            <ShadcnCard
                                className={`ac-summary-card ${typeFilter === "holiday" ? "ac-card-active" : ""}`}
                                onClick={() => toggleTypeFilter("holiday")}
                                role="button"
                                title="Click to filter holidays & events"
                            >
                                <CardContent className="d-flex align-items-center gap-3 py-3 pt-3">
                                    <div className="ac-summary-icon ac-holiday">
                                        <i className="bi bi-stars"></i>
                                    </div>
                                    <div>
                                        <div className="text-muted small">
                                            Holidays / Events
                                        </div>
                                        <div className="ac-summary-value">
                                            {summary.holidays}
                                        </div>
                                    </div>
                                </CardContent>
                            </ShadcnCard>
                        </Col>
                    </Row>

                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 no-print">
                        <div className="d-flex flex-wrap align-items-center gap-1">
                            {[
                                { key: "all", label: "All", count: summary.total },
                                { key: "working", label: "Working", count: summary.working },
                                { key: "nonworking", label: "Non-Working", count: summary.nonWorking },
                                { key: "holiday", label: "Holidays / Events", count: summary.holidays },
                            ].map((pill) => (
                                <Button
                                    key={pill.key}
                                    size="sm"
                                    variant={typeFilter === pill.key ? "primary" : "outline-secondary"}
                                    className="rounded-pill"
                                    onClick={() => setTypeFilter(pill.key)}
                                >
                                    {pill.label}{" "}
                                    <Badge
                                        bg={typeFilter === pill.key ? "light" : "secondary"}
                                        text={typeFilter === pill.key ? "dark" : undefined}
                                        pill
                                        className="ms-1"
                                    >
                                        {pill.count}
                                    </Badge>
                                </Button>
                            ))}
                        </div>
                        <div className="d-flex align-items-center gap-2 small text-muted">
                            <Badge bg="light" text="dark" className="border">
                                {events.length} visible {events.length === 1 ? "event" : "events"}
                            </Badge>
                        </div>
                    </div>

                    <div
                        className="d-flex flex-wrap gap-3 align-items-center mb-3"
                        style={{ fontSize: "12.5px" }}
                    >
                        <span>
                            <span className="ac-cal-dot ac-working"></span>{" "}
                            Working day
                        </span>
                        <span>
                            <span className="ac-cal-dot ac-nonworking"></span>{" "}
                            Non-working
                        </span>
                        <span>
                            <span className="ac-cal-dot ac-holiday"></span>{" "}
                            Holiday / event
                        </span>
                        <span className="text-muted ms-auto d-none d-md-inline">
                            Click any date or event to view details
                        </span>
                    </div>

                    <div className="ac-fullcalendar">
                        <FullCalendar
                            ref={calRef}
                            plugins={[
                                dayGridPlugin,
                                listPlugin,
                                interactionPlugin,
                            ]}
                            initialView={
                                isMobile() ? "listMonth" : "dayGridMonth"
                            }
                            initialDate={`${openYm}-01`}
                            events={events}
                            height="auto"
                            headerToolbar={{
                                left: "prev,next today",
                                center: "title",
                                right: "dayGridMonth,listMonth",
                            }}
                            buttonText={{
                                today: "Today",
                                month: "Month",
                                list: "List",
                            }}
                            dayMaxEvents={2}
                            eventDisplay="block"
                            datesSet={(arg) => {
                                const mid = new Date(
                                    (arg.start.getTime() + arg.end.getTime()) / 2,
                                );
                                const ym = `${mid.getFullYear()}-${String(mid.getMonth() + 1).padStart(2, "0")}`;
                                setCurrentYm(ym);
                            }}
                            dateClick={(info) => {
                                const row = calendarByDate[info.dateStr];
                                setSelectedDay(
                                    row || {
                                        calendar_date: info.dateStr,
                                        is_working_day: false,
                                        day_order: null,
                                        remarks: "No calendar entry for this date",
                                    },
                                );
                            }}
                            eventClick={(info) => {
                                const ep = info.event.extendedProps;
                                if (ep?.calendar_date) {
                                    setSelectedDay(ep);
                                }
                            }}
                            eventDidMount={(info) => {
                                const r = info.event.extendedProps?.remarks;
                                if (r) info.el.title = r;
                            }}
                        />
                    </div>
                </CardContent>
            </ShadcnCard>

            <Modal
                show={Boolean(selectedDay)}
                onHide={() => setSelectedDay(null)}
                centered
            >
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-calendar-event me-2"></i>
                        Calendar Day Details
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {selectedDay && (
                        <div className="d-flex flex-column gap-2">
                            <div className="d-flex justify-content-between align-items-center">
                                <strong>
                                    {formatDisplayDate(selectedDay.calendar_date)}
                                </strong>
                                <ShadcnBadge
                                    variant={
                                        selectedDay.is_working_day
                                            ? "success"
                                            : "destructive"
                                    }
                                >
                                    {selectedDay.is_working_day
                                        ? "Working Day"
                                        : "Non-Working"}
                                </ShadcnBadge>
                            </div>
                            <hr className="my-1" />
                            <div>
                                <span className="text-muted small">
                                    Academic Year / Session:
                                </span>{" "}
                                <span className="fw-semibold">
                                    {academicYear || "-"} — {session || "-"}
                                </span>
                            </div>
                            <div>
                                <span className="text-muted small">
                                    Day Order:
                                </span>{" "}
                                {selectedDay.day_order ? (
                                    <Badge bg="primary" pill>
                                        Day {selectedDay.day_order}
                                    </Badge>
                                ) : (
                                    <span className="fw-semibold text-muted">-</span>
                                )}
                            </div>
                            <div>
                                <span className="text-muted small">
                                    Remarks:
                                </span>{" "}
                                {selectedDay.remarks ? (
                                    <Badge
                                        bg={/^(sunday|saturday)$/i.test(selectedDay.remarks) ? "secondary" : "warning"}
                                        text={/^(sunday|saturday)$/i.test(selectedDay.remarks) ? undefined : "dark"}
                                    >
                                        {selectedDay.remarks}
                                    </Badge>
                                ) : (
                                    <span className="text-muted">None</span>
                                )}
                            </div>
                        </div>
                    )}
                </Modal.Body>
                <Modal.Footer className="d-flex justify-content-between">
                    <div className="d-flex gap-2">
                        {canEdit && selectedDay && (
                            <>
                                <Button
                                    size="sm"
                                    variant="outline-primary"
                                    onClick={() => openEditDay(selectedDay)}
                                >
                                    <i className="bi bi-pencil me-1"></i>Edit
                                </Button>
                                {calendarByDate[selectedDay.calendar_date] && (
                                    <Button
                                        size="sm"
                                        variant="outline-danger"
                                        onClick={() => handleDeleteDay(selectedDay)}
                                    >
                                        <i className="bi bi-trash me-1"></i>Delete
                                    </Button>
                                )}
                            </>
                        )}
                    </div>
                    <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setSelectedDay(null)}
                    >
                        Close
                    </Button>
                </Modal.Footer>
            </Modal>

            <Modal show={showEditModal} onHide={() => setShowEditModal(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-calendar-plus text-primary me-2"></i>
                        Add / Edit Calendar Date
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitEditDay}>
                    <Modal.Body>
                        <Row className="g-2 mb-3">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Date *</Form.Label>
                                <Form.Control
                                    type="date"
                                    required
                                    value={editForm.calendar_date}
                                    onChange={(e) => setEditForm((f) => ({ ...f, calendar_date: e.target.value }))}
                                />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Academic Year *</Form.Label>
                                <Form.Control
                                    type="text"
                                    required
                                    placeholder="2026-27"
                                    value={editForm.academic_year}
                                    onChange={(e) => setEditForm((f) => ({ ...f, academic_year: e.target.value }))}
                                />
                            </Col>
                        </Row>
                        <Row className="g-2 mb-3">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Session *</Form.Label>
                                <Form.Select
                                    value={editForm.session}
                                    onChange={(e) => setEditForm((f) => ({ ...f, session: e.target.value }))}
                                >
                                    <option value="June-November">June-November</option>
                                    <option value="December-April">December-April</option>
                                </Form.Select>
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Day Order</Form.Label>
                                <Form.Select
                                    disabled={!editForm.is_working_day}
                                    value={editForm.day_order}
                                    onChange={(e) => setEditForm((f) => ({ ...f, day_order: e.target.value }))}
                                >
                                    <option value="">None</option>
                                    {["I", "II", "III", "IV", "V", "VI"].map((r) => (
                                        <option key={r} value={r}>Day {r}</option>
                                    ))}
                                </Form.Select>
                            </Col>
                        </Row>
                        <Form.Check
                            type="switch"
                            id="ac-edit-working"
                            className="mb-3 fw-medium"
                            label={editForm.is_working_day ? "Working Day" : "Holiday / Non-Working Day"}
                            checked={Boolean(editForm.is_working_day)}
                            onChange={(e) => setEditForm((f) => ({ ...f, is_working_day: e.target.checked }))}
                        />
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Remarks / Holiday Name</Form.Label>
                            <Form.Control
                                type="text"
                                maxLength={255}
                                placeholder="e.g. Pongal Holiday, College Day..."
                                value={editForm.remarks}
                                onChange={(e) => setEditForm((f) => ({ ...f, remarks: e.target.value }))}
                            />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowEditModal(false)}>
                            Cancel
                        </Button>
                        <Button size="sm" type="submit" variant="primary" disabled={saving}>
                            {saving && <Spinner size="sm" className="me-1" />}
                            Save Date
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal show={showBulkModal} onHide={() => setShowBulkModal(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6">
                        <i className="bi bi-calendar-range text-primary me-2"></i>
                        Bulk Holiday / Calendar Update
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitBulk}>
                    <Modal.Body>
                        <Row className="g-2 mb-3">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">From Date *</Form.Label>
                                <Form.Control
                                    type="date"
                                    required
                                    value={bulkForm.from_date}
                                    onChange={(e) => setBulkForm((f) => ({ ...f, from_date: e.target.value }))}
                                />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">To Date *</Form.Label>
                                <Form.Control
                                    type="date"
                                    required
                                    value={bulkForm.to_date}
                                    onChange={(e) => setBulkForm((f) => ({ ...f, to_date: e.target.value }))}
                                />
                            </Col>
                        </Row>
                        <Row className="g-2 mb-3">
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Academic Year *</Form.Label>
                                <Form.Control
                                    type="text"
                                    required
                                    value={bulkForm.academic_year}
                                    onChange={(e) => setBulkForm((f) => ({ ...f, academic_year: e.target.value }))}
                                />
                            </Col>
                            <Col sm={6}>
                                <Form.Label className="small fw-semibold">Session *</Form.Label>
                                <Form.Select
                                    value={bulkForm.session}
                                    onChange={(e) => setBulkForm((f) => ({ ...f, session: e.target.value }))}
                                >
                                    <option value="June-November">June-November</option>
                                    <option value="December-April">December-April</option>
                                </Form.Select>
                            </Col>
                        </Row>
                        <Form.Check
                            type="switch"
                            id="ac-bulk-working"
                            className="mb-3 fw-medium"
                            label={bulkForm.is_working_day ? "Mark as Working Days" : "Mark as Holiday / Non-Working"}
                            checked={Boolean(bulkForm.is_working_day)}
                            onChange={(e) => setBulkForm((f) => ({ ...f, is_working_day: e.target.checked }))}
                        />
                        {bulkForm.is_working_day && (
                            <Row className="g-2 mb-3 align-items-center">
                                <Col sm={7}>
                                    <Form.Check
                                        type="checkbox"
                                        id="ac-bulk-auto-order"
                                        label="Auto-assign Day Order (I–VI)"
                                        checked={Boolean(bulkForm.auto_day_order)}
                                        onChange={(e) => setBulkForm((f) => ({ ...f, auto_day_order: e.target.checked }))}
                                    />
                                </Col>
                                <Col sm={5}>
                                    <Form.Select
                                        size="sm"
                                        disabled={!bulkForm.auto_day_order}
                                        value={bulkForm.start_day_order}
                                        onChange={(e) => setBulkForm((f) => ({ ...f, start_day_order: Number(e.target.value) }))}
                                    >
                                        {["I", "II", "III", "IV", "V", "VI"].map((r, i) => (
                                            <option key={r} value={i + 1}>Start at Day {r}</option>
                                        ))}
                                    </Form.Select>
                                </Col>
                            </Row>
                        )}
                        <Form.Group className="mb-3">
                            <Form.Label className="small fw-semibold">Filter Weekdays (optional — leave unchecked for all days)</Form.Label>
                            <div className="d-flex flex-wrap gap-2">
                                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, idx) => (
                                    <Form.Check
                                        key={label}
                                        inline
                                        type="checkbox"
                                        id={`ac-wd-${idx}`}
                                        label={label}
                                        checked={bulkForm.weekdays.includes(idx)}
                                        onChange={() => toggleWeekday(idx)}
                                    />
                                ))}
                            </div>
                        </Form.Group>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Remarks / Holiday Name</Form.Label>
                            <Form.Control
                                type="text"
                                maxLength={255}
                                placeholder="e.g. Summer Vacation, Sunday, Exam Leave..."
                                value={bulkForm.remarks}
                                onChange={(e) => setBulkForm((f) => ({ ...f, remarks: e.target.value }))}
                            />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowBulkModal(false)}>
                            Cancel
                        </Button>
                        <Button size="sm" type="submit" variant="primary" disabled={saving}>
                            {saving && <Spinner size="sm" className="me-1" />}
                            Apply Bulk Update
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <style>{`
                .ac-fullcalendar .fc { font-size: 13px; }
                .ac-fullcalendar .fc .fc-toolbar-title { font-size: 17px; font-weight: 700; color: #1e293b; }
                .ac-fullcalendar .fc .fc-button-primary { background: #4f46e5; border-color: #4f46e5; }
                .ac-fullcalendar .fc .fc-button-primary:not(:disabled):hover { background: #4338ca; border-color: #4338ca; }
                .ac-fullcalendar .fc .fc-button-primary.fc-button-active { background: #4338ca; border-color: #4338ca; }
                .ac-fullcalendar .fc .fc-daygrid-day.fc-day-today { background: #eef2ff; }
                .ac-fullcalendar .fc .fc-daygrid-event { border-radius: 4px; padding: 1px 4px; font-size: 11px; cursor: pointer; }
                .ac-fullcalendar .fc .fc-event-title { font-weight: 600; }
                .ac-summary-card { background: #fff; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.06); transition: transform 150ms ease, box-shadow 150ms ease; }
                .ac-summary-card:hover { transform: translateY(-1px); box-shadow: 0 4px 10px rgba(79, 70, 229, 0.1); }
                .ac-summary-card.ac-card-active { outline: 2px solid #4f46e5; background: #eef2ff; }
                .ac-summary-icon { width: 44px; height: 44px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 20px; color: #fff; flex-shrink: 0; }
                .ac-summary-icon.ac-total { background: #4f46e5; }
                .ac-summary-icon.ac-working { background: #16a34a; }
                .ac-summary-icon.ac-nonworking { background: #dc2626; }
                .ac-summary-icon.ac-holiday { background: #f59e0b; }
                .ac-summary-value { font-size: 22px; font-weight: 800; color: #1e293b; }
                .ac-cal-dot { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 4px; vertical-align: middle; }
                .ac-cal-dot.ac-working { background: #16a34a; }
                .ac-cal-dot.ac-nonworking { background: #fca5a5; }
                .ac-cal-dot.ac-holiday { background: #f59e0b; }
                .ac-fullcalendar { overflow-x: auto; }
                .ac-fullcalendar .fc { min-width: 560px; }
                @media (max-width: 768px) {
                    .ac-summary-icon { width: 36px; height: 36px; font-size: 16px; border-radius: 8px; }
                    .ac-summary-value { font-size: 18px; }
                    .ac-summary-card .text-muted { font-size: 11.5px; }
                    .ac-fullcalendar { overflow-x: auto; -webkit-overflow-scrolling: touch; }
                    .ac-fullcalendar .fc { min-width: 520px; font-size: 12px; }
                    .ac-fullcalendar .fc .fc-toolbar { flex-wrap: wrap; gap: 6px; }
                    .ac-fullcalendar .fc .fc-toolbar-title { font-size: 14px; }
                    .ac-fullcalendar .fc .fc-button { font-size: 11px; padding: 4px 8px; }
                    .ac-fullcalendar .fc .fc-daygrid-day-frame { min-height: 70px; }
                    .ac-fullcalendar .fc .fc-daygrid-event { font-size: 10px; padding: 0 3px; }
                }
                @media print {
                    .no-print { display: none !important; }
                    #print-area { position: static !important; width: 100% !important; box-shadow: none !important; }
                    #print-area .ac-summary-card { display: flex !important; border: 1px solid #e2e8f0 !important; }
                    #print-area .fc-header-toolbar .fc-button-group { display: none !important; }
                    #print-area * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </AuthenticatedLayout>
    );
}
