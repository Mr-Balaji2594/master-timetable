import { Head, router, useForm, usePage } from "@inertiajs/react";
import { Fragment, useState } from "react";
import { Badge, Button, Card, Col, Form, Nav, Row, Spinner, Table } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const ROMAN_PERIODS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

function addMinutesToTime(hhmm, minutesToAdd) {
    const [h, m] = (hhmm || "09:00").split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return "09:00";
    const total = Math.max(0, Math.min(23 * 60 + 59, h * 60 + m + minutesToAdd));
    const nh = String(Math.floor(total / 60)).padStart(2, "0");
    const nm = String(total % 60).padStart(2, "0");
    return `${nh}:${nm}`;
}

function diffMinutes(start, end) {
    if (!start || !end) return null;
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    if ([sh, sm, eh, em].some(Number.isNaN)) return null;
    return (eh * 60 + em) - (sh * 60 + sm);
}

function formatTime12(hhmm) {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || "";
    const [h, m] = hhmm.split(":").map(Number);
    const suffix = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 || 12;
    return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function parsePeriodTimings(rawValue, count, defaultStart, defaultDuration) {
    const parsed = String(rawValue || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((slot) => {
            const match = slot.match(/^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/);
            return match ? { start: match[1], end: match[2] } : null;
        })
        .filter(Boolean);

    const rows = [];
    let cursor = /^\d{2}:\d{2}$/.test(defaultStart || "") ? defaultStart : "09:00";
    const duration = Math.max(15, Math.min(180, Number(defaultDuration) || 60));

    for (let i = 0; i < count; i++) {
        if (parsed[i]) {
            rows.push(parsed[i]);
            cursor = parsed[i].end;
        } else {
            const start = cursor;
            const end = addMinutesToTime(start, duration);
            rows.push({ start, end });
            cursor = end;
        }
    }

    return rows;
}

function serializePeriodTimings(rows) {
    return rows.map((r) => `${r.start}-${r.end}`).join(", ");
}

function PeriodTimingsField({ field, value, error, periodsPerDay, startTime, durationMinutes, onChange }) {
    const count = Math.max(1, Math.min(12, Number(periodsPerDay) || 6));
    const rows = parsePeriodTimings(value, count, startTime, durationMinutes);

    const updateRow = (index, key, val) => {
        const next = rows.map((r, i) => (i === index ? { ...r, [key]: val } : r));
        onChange(serializePeriodTimings(next));
    };

    const autoFill = () => {
        const next = parsePeriodTimings("", count, startTime, durationMinutes);
        onChange(serializePeriodTimings(next));
    };

    const insertBreakAfter = (index, breakMinutes = 20) => {
        const next = rows.map((r) => ({ ...r }));
        for (let i = index + 1; i < next.length; i++) {
            next[i] = {
                start: addMinutesToTime(next[i].start, breakMinutes),
                end: addMinutesToTime(next[i].end, breakMinutes),
            };
        }
        onChange(serializePeriodTimings(next));
    };

    return (
        <Form.Group className="mb-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <Form.Label className="fw-semibold mb-0">{field.label}</Form.Label>
                <Button type="button" size="sm" variant="outline-secondary" onClick={autoFill}>
                    <i className="bi bi-magic me-1"></i>
                    Auto-fill from Start &amp; Length
                </Button>
            </div>

            <div className="border rounded overflow-hidden">
                <Table size="sm" responsive className="mb-0 align-middle">
                    <thead className="table-light">
                        <tr>
                            <th style={{ width: "140px" }}>Period</th>
                            <th>Start Time</th>
                            <th style={{ width: "40px" }} className="text-center"></th>
                            <th>End Time</th>
                            <th style={{ width: "140px" }} className="text-end">Duration</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, idx) => {
                            const mins = diffMinutes(row.start, row.end);
                            const invalid = mins === null || mins <= 0;
                            const nextRow = rows[idx + 1];
                            const breakMins = nextRow ? diffMinutes(row.end, nextRow.start) : 0;

                            return (
                                <Fragment key={`row-${idx}`}>
                                    <tr>
                                        <td className="fw-semibold text-primary">
                                            <div>{ROMAN_PERIODS[idx] || idx + 1} Period</div>
                                            {!invalid && (
                                                <div className="fw-normal text-muted" style={{ fontSize: "0.75rem" }}>
                                                    {formatTime12(row.start)} - {formatTime12(row.end)}
                                                </div>
                                            )}
                                        </td>
                                        <td>
                                            <Form.Control
                                                type="time"
                                                size="sm"
                                                value={row.start}
                                                onChange={(e) => updateRow(idx, "start", e.target.value)}
                                            />
                                        </td>
                                        <td className="text-center text-muted small">to</td>
                                        <td>
                                            <Form.Control
                                                type="time"
                                                size="sm"
                                                value={row.end}
                                                onChange={(e) => updateRow(idx, "end", e.target.value)}
                                            />
                                        </td>
                                        <td className="text-end">
                                            <div className="d-inline-flex align-items-center gap-1">
                                                {invalid ? (
                                                    <Badge bg="danger-subtle" text="danger">Invalid</Badge>
                                                ) : (
                                                    <Badge bg="secondary-subtle" text="secondary">{mins} mins</Badge>
                                                )}
                                                {nextRow && breakMins === 0 && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline-warning"
                                                        className="py-0 px-1"
                                                        title="Insert a 20-minute break after this period"
                                                        onClick={() => insertBreakAfter(idx, 20)}
                                                    >
                                                        +Break
                                                    </Button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                    {nextRow && breakMins > 0 && (
                                        <tr className="table-warning">
                                            <td className="fw-semibold text-warning-emphasis">
                                                <i className="bi bi-cup-hot me-1"></i>Break
                                            </td>
                                            <td className="small text-muted">{formatTime12(row.end)}</td>
                                            <td className="text-center text-muted small">to</td>
                                            <td className="small text-muted">{formatTime12(nextRow.start)}</td>
                                            <td className="text-end">
                                                <Badge bg="warning-subtle" text="warning-emphasis">{breakMins} mins</Badge>
                                            </td>
                                        </tr>
                                    )}
                                </Fragment>
                            );
                        })}
                    </tbody>
                </Table>
            </div>

            {field.help && <Form.Text className="text-muted d-block mt-1">{field.help}</Form.Text>}
            {error && <div className="text-danger small mt-1">{error}</div>}
        </Form.Group>
    );
}

function Field({ field, value, error, secretSet, disabled = false, onChange }) {
    const common = {
        value: value ?? "",
        onChange: (e) => onChange(e.target.value),
        isInvalid: Boolean(error),
        disabled,
        autoComplete: field.secret ? "new-password" : "off",
    };

    return (
        <Form.Group className="mb-3">
            <Form.Label className="fw-semibold">{field.label}</Form.Label>

            {field.type === "textarea" && <Form.Control as="textarea" rows={2} {...common} />}

            {field.type === "select" && (
                <Form.Select {...common}>
                    {Object.entries(field.options || {}).map(([optionValue, label]) => (
                        <option key={optionValue} value={optionValue}>
                            {label}
                        </option>
                    ))}
                </Form.Select>
            )}

            {field.type === "boolean" && (
                <Form.Check
                    type="switch"
                    id={`setting-${field.key}`}
                    checked={Boolean(value)}
                    onChange={(e) => onChange(e.target.checked)}
                    label={value ? "Enabled" : "Disabled"}
                />
            )}

            {field.type === "password" && (
                <>
                    <Form.Control
                        type="password"
                        placeholder={secretSet ? "•••••••• saved — leave blank to keep" : "Not configured"}
                        {...common}
                    />
                    {secretSet && (
                        <Badge bg="success-subtle" text="success" className="mt-2">
                            <i className="bi bi-shield-lock me-1"></i>Stored securely
                        </Badge>
                    )}
                </>
            )}

            {!["textarea", "select", "boolean", "password"].includes(field.type) && (
                <Form.Control
                    type={field.type === "number" ? "number" : field.type === "time" ? "time" : "text"}
                    {...common}
                />
            )}

            {field.help && <Form.Text className="text-muted">{field.help}</Form.Text>}
            {error && <div className="text-danger small mt-1">{error}</div>}
        </Form.Group>
    );
}

export default function Index({ groups = [], values = {}, secretSet = {} }) {
    const { settings, flash } = usePage().props;
    const [activeGroup, setActiveGroup] = useState(groups[0]?.key ?? "general");
    const [testing, setTesting] = useState(false);

    const { data, setData, put, processing, errors } = useForm({ ...values });

    const current = groups.find((group) => group.key === activeGroup) ?? groups[0];
    const institution = settings?.institution_name || "Master Timetable";

    const submit = (event) => {
        event.preventDefault();
        put("/settings", { preserveScroll: true });
    };

    const testTelegram = () => {
        setTesting(true);
        router.post("/settings/test-telegram", {}, {
            preserveScroll: true,
            onFinish: () => setTesting(false),
        });
    };

    return (
        <AuthenticatedLayout>
            <Head title={`Settings - ${institution}`} />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 pb-3 border-bottom">
                        <div>
                            <h5 className="mb-0">Settings</h5>
                            <small className="text-muted">
                                Changes apply immediately. Secret values are encrypted and never shown in full.
                            </small>
                        </div>
                        <Button type="submit" form="settings-form" disabled={processing}>
                            {processing ? <Spinner animation="border" size="sm" className="me-1" /> : <i className="bi bi-check2-circle me-1"></i>}
                            Save Changes
                        </Button>
                    </div>

                    <Row className="g-4">
                        <Col lg={3} className="border-end-lg">
                            <Nav variant="pills" className="flex-column settings-nav">
                                {groups.map((group) => (
                                    <Nav.Item key={group.key}>
                                        <Nav.Link
                                            eventKey={group.key}
                                            active={group.key === activeGroup}
                                            onClick={() => setActiveGroup(group.key)}
                                            className="text-start"
                                        >
                                            <i className={`bi bi-${group.icon} me-2`}></i>
                                            {group.label}
                                        </Nav.Link>
                                    </Nav.Item>
                                ))}
                            </Nav>
                        </Col>

                        <Col lg={9}>
                            <Form id="settings-form" onSubmit={submit}>
                                {current && (
                                    <>
                                        <div className="mb-3">
                                            <h6 className="mb-1 fw-semibold">{current.label}</h6>
                                            {current.description && (
                                                <div className="text-muted small">{current.description}</div>
                                            )}
                                        </div>

                                        <Row>
                                            {current.fields.map((field) => (
                                                <Col md={field.type === "textarea" || field.type === "period_timings" ? 12 : 6} key={field.key}>
                                                    {field.type === "period_timings" ? (
                                                        <PeriodTimingsField
                                                            field={field}
                                                            value={data[field.key]}
                                                            error={errors[field.key]}
                                                            periodsPerDay={data.periods_per_day}
                                                            startTime={data.period_start_time}
                                                            durationMinutes={data.period_duration_minutes}
                                                            onChange={(value) => setData(field.key, value)}
                                                        />
                                                    ) : (
                                                        <Field
                                                            field={field}
                                                            value={data[field.key]}
                                                            error={errors[field.key]}
                                                            secretSet={secretSet[field.key]}
                                                            disabled={field.key === "lesson_plan_entry_window_days" && !data.lesson_plan_entry_window_enabled}
                                                            onChange={(value) => setData(field.key, value)}
                                                        />
                                                    )}
                                                </Col>
                                            ))}
                                        </Row>

                                        {current.key === "notifications" && (
                                            <div className="d-flex flex-wrap align-items-center gap-2 border rounded p-3 bg-light">
                                                <Button
                                                    type="button"
                                                    variant="outline-primary"
                                                    onClick={testTelegram}
                                                    disabled={testing || processing}
                                                >
                                                    {testing ? (
                                                        <Spinner animation="border" size="sm" className="me-1" />
                                                    ) : (
                                                        <i className="bi bi-send me-1"></i>
                                                    )}
                                                    Send test alert
                                                </Button>
                                                <span className="text-muted small">
                                                    Save the token and chat ID first, then send a test.
                                                </span>
                                            </div>
                                        )}
                                    </>
                                )}
                            </Form>
                        </Col>
                    </Row>
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
