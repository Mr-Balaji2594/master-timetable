import { Head, router } from "@inertiajs/react";
import { Button, Col, Form, InputGroup, Modal, Row } from "react-bootstrap";
import { useEffect, useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import Select2 from "../../Components/Select2";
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

export default function Index({ years, academicYear, session, calendar }) {
    const calRef = useRef(null);
    const [typeFilter, setTypeFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [selectedDay, setSelectedDay] = useState(null);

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
        (calendar || []).forEach((d) => {
            if (d.is_working_day) working++;
            else {
                nonWorking++;
                if (d.remarks && !/sunday/i.test(d.remarks || "")) holidays++;
            }
        });
        return { working, nonWorking, holidays };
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

    return (
        <AuthenticatedLayout>
            <Head title="Academic Calendar - Master Timetable" />

            <ShadcnCard id="print-area">
                <CardContent className="pt-4">
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                        <div>
                            <h5 className="mb-1">
                                <i className="bi bi-calendar2-week me-2"></i>
                                Academic Calendar
                            </h5>
                            <span className="text-muted small">
                                {academicYear
                                    ? `${academicYear} — ${session}`
                                    : "No calendar data available"}
                            </span>
                        </div>
                        <div className="d-flex align-items-center gap-2 no-print">
                            {typeFilter !== "all" && (
                                <ShadcnButton
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setTypeFilter("all")}
                                >
                                    <i className="bi bi-x-circle me-1"></i>
                                    Clear Filter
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
                        <Col md={4}>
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
                        <Col xs={6} md={4}>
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
                        <Col xs={6} md={4}>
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
                                <span className="fw-semibold">
                                    {selectedDay.day_order || "-"}
                                </span>
                            </div>
                            <div>
                                <span className="text-muted small">
                                    Remarks:
                                </span>{" "}
                                <span>{selectedDay.remarks || "None"}</span>
                            </div>
                        </div>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setSelectedDay(null)}
                    >
                        Close
                    </Button>
                </Modal.Footer>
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
