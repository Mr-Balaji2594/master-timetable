import { Head, router, useForm, usePage } from "@inertiajs/react";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, Col, Form, Row, Spinner, Table } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import { Time12Input } from "../../Components/Time12Input";
import { formatTime12 } from "../../Helpers/timeFormat";
import { toast } from "../../Helpers/sweetAlert";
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

    const firstStart = rows[0]?.start;
    const lastEnd = rows[rows.length - 1]?.end;

    return (
        <Form.Group className="mb-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <div>
                    <Form.Label className="fw-semibold mb-0">{field.label}</Form.Label>
                    {firstStart && lastEnd && (
                        <div className="text-muted small">
                            {count} periods • {formatTime12(firstStart)} – {formatTime12(lastEnd)}
                        </div>
                    )}
                </div>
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
                                            <Time12Input
                                                size="sm"
                                                value={row.start}
                                                ariaLabelPrefix={`Period ${idx + 1} start`}
                                                onChange={(val) => updateRow(idx, "start", val)}
                                            />
                                        </td>
                                        <td className="text-center text-muted small">to</td>
                                        <td>
                                            <Time12Input
                                                size="sm"
                                                value={row.end}
                                                ariaLabelPrefix={`Period ${idx + 1} end`}
                                                onChange={(val) => updateRow(idx, "end", val)}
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

const CORE_ROLE_KEYS = ["staff", "office_admin", "hod", "vice_principal", "principal", "admin"];

const CORE_MODULE_KEYS = new Set([
    "module_timetable_enabled",
    "module_academic_calendar_enabled",
    "module_departments_enabled",
    "module_employees_enabled",
    "module_classes_enabled",
    "module_subjects_enabled",
    "module_staff_subjects_enabled",
    "module_leave_enabled",
    "module_lesson_plans_enabled",
    "module_lesson_reports_enabled",
    "module_substitution_enabled",
    "module_workload_enabled",
]);

const MODULE_GROUPS = [
    {
        label: "Overview & Live Boards",
        icon: "radar",
        keys: [
            "module_command_center_enabled",
            "module_ask_campus_enabled",
            "module_notices_enabled",
            "module_live_pulse_enabled",
            "module_public_timetable_enabled",
        ],
    },
    {
        label: "Timetable & Teaching",
        icon: "calendar-week",
        keys: [
            "module_timetable_enabled",
            "module_academic_calendar_enabled",
            "module_substitution_enabled",
            "module_exams_enabled",
            "module_lesson_plans_enabled",
            "module_lesson_reports_enabled",
            "module_syllabus_progress_enabled",
            "module_simulator_enabled",
        ],
    },
    {
        label: "Academic Setup",
        icon: "building",
        keys: [
            "module_departments_enabled",
            "module_employees_enabled",
            "module_classes_enabled",
            "module_subjects_enabled",
            "module_staff_subjects_enabled",
            "module_common_papers_enabled",
            "module_workload_enabled",
        ],
    },
    {
        label: "Leave & Attendance",
        icon: "calendar-check",
        keys: [
            "module_attendance_enabled",
            "module_leave_enabled",
            "module_leave_calendar_enabled",
            "module_leave_balance_enabled",
            "module_earned_leave_enabled",
            "module_monthly_report_enabled",
        ],
    },
    {
        label: "Appraisal & Feedback",
        icon: "award",
        keys: [
            "module_appraisal_enabled",
            "module_research_fdp_enabled",
            "module_feedback_enabled",
        ],
    },
    {
        label: "IQAC & Analytics",
        icon: "shield-check",
        keys: [
            "module_obe_enabled",
            "module_iqac_reports_enabled",
            "module_meetings_enabled",
            "module_intelligence_enabled",
        ],
    },
    {
        label: "Campus & Resources",
        icon: "grid-3x2-gap",
        keys: [
            "module_room_heatmap_enabled",
            "module_resource_booking_enabled",
            "module_directory_enabled",
            "module_helpdesk_enabled",
        ],
    },
    {
        label: "Digital Tools",
        icon: "cpu",
        keys: [
            "module_ai_copilot_enabled",
            "module_documents_enabled",
        ],
    },
    {
        label: "Administration & Governance",
        icon: "sliders2",
        keys: [
            "module_delegations_enabled",
            "module_bulk_upload_enabled",
            "module_semester_rollover_enabled",
            "module_system_health_enabled",
            "module_audit_log_enabled",
            "module_login_attempts_enabled",
        ],
    },
    {
        label: "Integrations & Daily Digest",
        icon: "plug",
        keys: [
            "ai_copilot_enabled",
            "ai_copilot_endpoint",
            "ai_copilot_model",
            "ai_copilot_api_key",
            "daily_digest_enabled",
            "daily_digest_email",
        ],
    },
];

const FORM_FIELD_GROUPS = [
    {
        label: "Lesson Plan Form",
        icon: "journal-text",
        keys: [
            "field_lp_unit_enabled",
            "field_lp_co_code_enabled",
            "field_lp_bloom_level_enabled",
            "field_lp_description_enabled",
            "field_lp_resource_url_enabled",
            "field_lp_attachment_enabled",
        ],
    },
    {
        label: "Leave Request Form",
        icon: "file-text",
        keys: ["field_leave_attachment_enabled"],
    },
    {
        label: "Circulars & Notices Form",
        icon: "megaphone",
        keys: ["field_notice_attachment_enabled"],
    },
    {
        label: "FDP & Research Forms",
        icon: "journal-bookmark",
        keys: [
            "field_fdp_financial_support_enabled",
            "field_fdp_certificate_enabled",
            "field_research_doi_volume_enabled",
            "field_research_grant_amount_enabled",
            "field_research_url_enabled",
            "field_research_document_enabled",
        ],
    },
    {
        label: "Timetable Form",
        icon: "calendar-week",
        keys: ["field_timetable_room_no_enabled"],
    },
];

const TAB_SECTIONS = [
    {
        id: "core",
        label: "Core & Academic",
        icon: "building",
        keys: ["general", "timetable", "leave", "form_fields"],
    },
    {
        id: "access",
        label: "Access & Security",
        icon: "shield-lock",
        keys: ["security", "roles", "rbac", "abac"],
    },
    {
        id: "campus",
        label: "Campus & Payroll",
        icon: "wallet2",
        keys: ["payroll", "modules"],
    },
    {
        id: "alerts",
        label: "Alerts & Email",
        icon: "bell",
        keys: ["notifications", "email"],
    },
];

function EmployeeRolesField({ field, value, error, onChange }) {
    const [newKey, setNewKey] = useState("");
    const [newLabel, setNewLabel] = useState("");
    const [newLevel, setNewLevel] = useState("2");
    const [addError, setAddError] = useState("");

    const roles = useMemo(() => {
        try {
            const parsed = typeof value === "string" ? JSON.parse(value || "[]") : value;
            return Array.isArray(parsed)
                ? parsed.filter((r) => r && r.key !== "super_admin")
                : [];
        } catch {
            return [];
        }
    }, [value]);

    const updateRoles = (next) => {
        onChange(JSON.stringify(next));
    };

    const handleToggle = (idx) => {
        const next = roles.map((r, i) =>
            i === idx ? { ...r, enabled: !r.enabled } : r,
        );
        updateRoles(next);
    };

    const handleLabelChange = (idx, label) => {
        const next = roles.map((r, i) => (i === idx ? { ...r, label } : r));
        updateRoles(next);
    };

    const handleLevelChange = (idx, level) => {
        const next = roles.map((r, i) =>
            i === idx ? { ...r, level: Number(level) } : r,
        );
        updateRoles(next);
    };

    const handleRemove = (idx) => {
        const next = roles.filter((_, i) => i !== idx);
        updateRoles(next);
    };

    const handleAdd = () => {
        const normalizedKey = newKey
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, "_")
            .replace(/^_+|_+$/g, "");
        const label = newLabel.trim();

        if (!normalizedKey || !/^[a-z][a-z0-9_]{0,19}$/.test(normalizedKey)) {
            setAddError("Role key must start with a letter, use a-z / 0-9 / _, and be at most 20 characters.");
            return;
        }
        if (roles.some((r) => r.key === normalizedKey)) {
            setAddError(`Role "${normalizedKey}" already exists.`);
            return;
        }
        if (!label) {
            setAddError("Display label is required.");
            return;
        }

        setAddError("");
        updateRoles([
            ...roles,
            {
                key: normalizedKey,
                label,
                level: Math.max(1, Math.min(5, Number(newLevel) || 1)),
                enabled: true,
            },
        ]);
        setNewKey("");
        setNewLabel("");
        setNewLevel("2");
    };

    return (
        <Form.Group className="mb-3">
            <Form.Label className="fw-semibold">{field.label}</Form.Label>
            <div className="border rounded overflow-hidden mb-3">
                <Table size="sm" responsive className="mb-0 align-middle">
                    <thead className="table-light">
                        <tr>
                            <th>Role Key</th>
                            <th>Display Label</th>
                            <th style={{ width: "130px" }}>Level</th>
                            <th style={{ width: "110px" }} className="text-center">In Dropdown</th>
                            <th style={{ width: "70px" }} className="text-end">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        {roles.map((role, idx) => {
                            const isProtected = role.key === "admin";
                            const isCore = CORE_ROLE_KEYS.includes(role.key);
                            return (
                                <tr key={role.key}>
                                    <td className="font-monospace small">{role.key}</td>
                                    <td>
                                        <Form.Control
                                            size="sm"
                                            type="text"
                                            value={role.label || ""}
                                            onChange={(e) => handleLabelChange(idx, e.target.value)}
                                        />
                                    </td>
                                    <td>
                                        <Form.Select
                                            size="sm"
                                            value={String(role.level ?? 1)}
                                            disabled={isCore}
                                            onChange={(e) => handleLevelChange(idx, e.target.value)}
                                        >
                                            <option value="1">1 (Staff)</option>
                                            <option value="2">2 (HOD / Office)</option>
                                            <option value="3">3 (Vice Principal)</option>
                                            <option value="4">4 (Principal)</option>
                                            <option value="5">5 (Admin)</option>
                                        </Form.Select>
                                    </td>
                                    <td className="text-center">
                                        <Form.Check
                                            type="switch"
                                            id={`role-toggle-${role.key}`}
                                            checked={role.enabled !== false}
                                            disabled={isProtected}
                                            onChange={() => handleToggle(idx)}
                                        />
                                    </td>
                                    <td className="text-end">
                                        {!isCore && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline-danger"
                                                onClick={() => handleRemove(idx)}
                                                title="Remove custom role"
                                            >
                                                <i className="bi bi-trash"></i>
                                            </Button>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </Table>
            </div>

            <div className="border rounded p-3 bg-light">
                <div className="small fw-semibold mb-2">Add Custom Role</div>
                <Row className="g-2 align-items-end">
                    <Col md={4}>
                        <Form.Label className="small mb-1">Role Key (max 20 chars)</Form.Label>
                        <Form.Control
                            size="sm"
                            type="text"
                            placeholder="e.g. lab_assistant"
                            value={newKey}
                            onChange={(e) => setNewKey(e.target.value)}
                        />
                    </Col>
                    <Col md={4}>
                        <Form.Label className="small mb-1">Display Label</Form.Label>
                        <Form.Control
                            size="sm"
                            type="text"
                            placeholder="e.g. Lab Assistant"
                            value={newLabel}
                            onChange={(e) => setNewLabel(e.target.value)}
                        />
                    </Col>
                    <Col md={2}>
                        <Form.Label className="small mb-1">Level</Form.Label>
                        <Form.Select
                            size="sm"
                            value={newLevel}
                            onChange={(e) => setNewLevel(e.target.value)}
                        >
                            <option value="1">1</option>
                            <option value="2">2</option>
                            <option value="3">3</option>
                            <option value="4">4</option>
                            <option value="5">5</option>
                        </Form.Select>
                    </Col>
                    <Col md={2}>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline-primary"
                            className="w-100"
                            onClick={handleAdd}
                        >
                            <i className="bi bi-plus-lg me-1"></i>Add
                        </Button>
                    </Col>
                </Row>
                {addError && <div className="text-danger small mt-2">{addError}</div>}
            </div>

            {error && <div className="text-danger small mt-1">{error}</div>}
        </Form.Group>
    );
}

function EmployeeDesignationsField({ field, value, error, onChange }) {
    const [newName, setNewName] = useState("");
    const [addError, setAddError] = useState("");

    const items = useMemo(() => {
        try {
            const parsed = typeof value === "string" ? JSON.parse(value || "[]") : value;
            return Array.isArray(parsed)
                ? parsed.filter((r) => r && r.key !== "super_admin")
                : [];
        } catch {
            return [];
        }
    }, [value]);

    const updateItems = (next) => {
        onChange(JSON.stringify(next));
    };

    const handleNameChange = (idx, name) => {
        updateItems(items.map((item, i) => (i === idx ? { ...item, name } : item)));
    };

    const handleToggle = (idx) => {
        updateItems(
            items.map((item, i) =>
                i === idx ? { ...item, enabled: !item.enabled } : item,
            ),
        );
    };

    const handleRemove = (idx) => {
        updateItems(items.filter((_, i) => i !== idx));
    };

    const handleAdd = () => {
        const name = newName.trim();
        if (!name) {
            setAddError("Designation name is required.");
            return;
        }
        if (name.length > 50) {
            setAddError("Designation name must be at most 50 characters.");
            return;
        }
        if (items.some((item) => String(item.name || "").toLowerCase() === name.toLowerCase())) {
            setAddError(`Designation "${name}" already exists.`);
            return;
        }
        setAddError("");
        updateItems([...items, { name, enabled: true }]);
        setNewName("");
    };

    return (
        <Form.Group className="mb-3">
            <Form.Label className="fw-semibold">{field.label}</Form.Label>
            <div className="border rounded overflow-hidden mb-3">
                <Table size="sm" responsive className="mb-0 align-middle">
                    <thead className="table-light">
                        <tr>
                            <th>Designation</th>
                            <th style={{ width: "110px" }} className="text-center">In Dropdown</th>
                            <th style={{ width: "70px" }} className="text-end">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((item, idx) => (
                            <tr key={`${item.name}-${idx}`}>
                                <td>
                                    <Form.Control
                                        size="sm"
                                        type="text"
                                        maxLength={50}
                                        value={item.name || ""}
                                        onChange={(e) => handleNameChange(idx, e.target.value)}
                                    />
                                </td>
                                <td className="text-center">
                                    <Form.Check
                                        type="switch"
                                        id={`designation-toggle-${idx}`}
                                        checked={item.enabled !== false}
                                        onChange={() => handleToggle(idx)}
                                    />
                                </td>
                                <td className="text-end">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline-danger"
                                        onClick={() => handleRemove(idx)}
                                        title="Remove designation"
                                    >
                                        <i className="bi bi-trash"></i>
                                    </Button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </Table>
            </div>

            <div className="border rounded p-3 bg-light">
                <div className="small fw-semibold mb-2">Add Designation</div>
                <Row className="g-2 align-items-end">
                    <Col md={10}>
                        <Form.Control
                            size="sm"
                            type="text"
                            maxLength={50}
                            placeholder="e.g. Senior Lecturer"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                        />
                    </Col>
                    <Col md={2}>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline-primary"
                            className="w-100"
                            onClick={handleAdd}
                        >
                            <i className="bi bi-plus-lg me-1"></i>Add
                        </Button>
                    </Col>
                </Row>
                {addError && <div className="text-danger small mt-2">{addError}</div>}
            </div>

            {error && <div className="text-danger small mt-1">{error}</div>}
        </Form.Group>
    );
}

function Field({ field, value, error, secretSet, disabled = false, disabledReason = "", onChange }) {
    const common = {
        value: value ?? "",
        onChange: (e) => onChange(e.target.value),
        isInvalid: Boolean(error),
        disabled,
        autoComplete: field.secret ? "new-password" : "off",
    };

    return (
        <Form.Group className="mb-3">
            <Form.Label className="fw-semibold d-flex align-items-center gap-2">
                <span>{field.label}</span>
                {field.type === "password" && secretSet && (
                    <Badge bg="success-subtle" text="success" className="fw-normal">
                        <i className="bi bi-shield-lock me-1"></i>Configured
                    </Badge>
                )}
            </Form.Label>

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
                <div className="border rounded px-3 py-2 bg-light d-flex align-items-center justify-content-between">
                    <Form.Check
                        type="switch"
                        id={`setting-${field.key}`}
                        checked={Boolean(value)}
                        disabled={disabled}
                        onChange={(e) => onChange(e.target.checked)}
                        label={value ? "Enabled" : "Disabled"}
                        className="mb-0 fw-medium"
                    />
                    <Badge bg={value ? "success-subtle" : "secondary-subtle"} text={value ? "success" : "secondary"}>
                        {value ? "Active" : "Off"}
                    </Badge>
                </div>
            )}

            {field.type === "password" && (
                <Form.Control
                    type="password"
                    placeholder={secretSet ? "•••••••• saved — leave blank to keep" : "Not configured"}
                    {...common}
                />
            )}

            {field.type === "time" && (
                <Time12Input
                    value={value ?? ""}
                    onChange={onChange}
                    isInvalid={!!error}
                    disabled={disabled}
                    ariaLabelPrefix={field.label}
                />
            )}

            {!["textarea", "select", "boolean", "password", "time"].includes(field.type) && (
                <Form.Control
                    type={field.type === "number" ? "number" : "text"}
                    {...common}
                />
            )}

            {field.help && (
                <Form.Text className="text-muted d-block mt-1">
                    <i className="bi bi-info-circle me-1"></i>
                    {field.help}
                </Form.Text>
            )}
            {disabled && disabledReason && (
                <Form.Text className="text-warning-emphasis d-block mt-1">
                    <i className="bi bi-exclamation-circle me-1"></i>
                    {disabledReason}
                </Form.Text>
            )}
            {error && <div className="text-danger small mt-1">{error}</div>}
        </Form.Group>
    );
}

function RbacPermissionsField({ field, value, rolesJson, rbacModules = {}, error, onChange }) {
    const roles = useMemo(() => {
        try {
            const parsed = JSON.parse(rolesJson || "[]");
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed.filter((r) => r && r.key && r.key !== "super_admin" && r.enabled !== false);
            }
        } catch {
            // fallback
        }
        return [
            { key: "staff", label: "Staff" },
            { key: "office_admin", label: "Office Admin" },
            { key: "hod", label: "HOD" },
            { key: "vice_principal", label: "Vice Principal" },
            { key: "principal", label: "Principal" },
            { key: "admin", label: "Admin" },
        ];
    }, [rolesJson]);

    const matrix = useMemo(() => {
        const out = {};
        let parsed = {};
        try {
            parsed = typeof value === "string" ? JSON.parse(value || "{}") : (value || {});
        } catch {
            parsed = {};
        }
        Object.entries(rbacModules).forEach(([modKey, def]) => {
            const list = Array.isArray(parsed[modKey]) ? parsed[modKey] : (def.roles || []);
            out[modKey] = [...new Set(list.map(String))];
            if (def.lock_admin && !out[modKey].includes("admin")) {
                out[modKey].push("admin");
            }
        });
        return out;
    }, [value, rbacModules]);

    const toggle = (modKey, roleKey) => {
        const def = rbacModules[modKey];
        if (def?.lock_admin && roleKey === "admin") return;
        const current = matrix[modKey] || [];
        const next = current.includes(roleKey)
            ? current.filter((r) => r !== roleKey)
            : [...current, roleKey];
        onChange(JSON.stringify({ ...matrix, [modKey]: next }));
    };

    const resetDefaults = () => {
        const defMatrix = {};
        Object.entries(rbacModules).forEach(([modKey, def]) => {
            defMatrix[modKey] = [...(def.roles || [])];
        });
        onChange(JSON.stringify(defMatrix));
    };

    return (
        <Form.Group className="mb-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <div>
                    <Form.Label className="fw-semibold mb-0">{field.label}</Form.Label>
                    <div className="text-muted small">
                        Toggle which roles can access each module. Admin access to Settings is always locked on.
                    </div>
                </div>
                <Button type="button" size="sm" variant="outline-secondary" onClick={resetDefaults}>
                    <i className="bi bi-arrow-counterclockwise me-1"></i>Reset Defaults
                </Button>
            </div>
            <div className="border rounded overflow-hidden">
                <Table size="sm" responsive hover className="mb-0 align-middle">
                    <thead className="table-light">
                        <tr>
                            <th style={{ minWidth: "180px" }}>Module</th>
                            {roles.map((r) => (
                                <th key={r.key} className="text-center" style={{ minWidth: "100px" }}>
                                    {r.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {Object.entries(rbacModules).map(([modKey, def]) => (
                            <tr key={modKey}>
                                <td className="fw-medium">{def.label}</td>
                                {roles.map((r) => {
                                    const checked = (matrix[modKey] || []).includes(r.key);
                                    const locked = Boolean(def.lock_admin && r.key === "admin");
                                    return (
                                        <td key={r.key} className="text-center">
                                            <Form.Check
                                                type="switch"
                                                className="d-inline-block"
                                                checked={checked}
                                                disabled={locked}
                                                aria-label={`${def.label} for ${r.label}`}
                                                onChange={() => toggle(modKey, r.key)}
                                            />
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </Table>
            </div>
            {error && <div className="text-danger small mt-1">{error}</div>}
        </Form.Group>
    );
}

function AbacPoliciesField({ field, value, rolesJson, rbacModules = {}, abacMeta = {}, error, onChange }) {
    const roles = useMemo(() => {
        try {
            const parsed = JSON.parse(rolesJson || "[]");
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed.filter((r) => r && r.key && r.key !== "super_admin" && r.enabled !== false);
            }
        } catch {
            // fallback
        }
        return [
            { key: "staff", label: "Staff" },
            { key: "office_admin", label: "Office Admin" },
            { key: "hod", label: "HOD" },
            { key: "vice_principal", label: "Vice Principal" },
            { key: "principal", label: "Principal" },
            { key: "admin", label: "Admin" },
        ];
    }, [rolesJson]);

    const policies = useMemo(() => {
        try {
            const parsed = typeof value === "string" ? JSON.parse(value || "[]") : (value || []);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }, [value]);

    const [draft, setDraft] = useState({
        name: "",
        effect: "deny",
        modules: [],
        roles: [],
        departments: [],
        modes: [],
        designations: [],
        require_totp: false,
        time_start: "",
        time_end: "",
    });
    const [draftErr, setDraftErr] = useState("");

    const savePolicies = (next) => onChange(JSON.stringify(next));

    const toggleArrayVal = (arr, val) =>
        arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val];

    const addPolicy = () => {
        const name = draft.name.trim();
        if (!name) {
            setDraftErr("Policy name is required.");
            return;
        }
        if (draft.modules.length === 0) {
            setDraftErr("Select at least one module (or All Modules).");
            return;
        }
        setDraftErr("");
        const next = [
            ...policies,
            {
                id: `abac_${Date.now()}`,
                name,
                enabled: true,
                effect: draft.effect,
                modules: draft.modules,
                roles: draft.roles,
                departments: draft.departments.map(Number),
                modes: draft.modes,
                designations: draft.designations,
                require_totp: Boolean(draft.require_totp),
                time_start: draft.time_start || "",
                time_end: draft.time_end || "",
            },
        ];
        savePolicies(next);
        setDraft({
            name: "",
            effect: "deny",
            modules: [],
            roles: [],
            departments: [],
            modes: [],
            designations: [],
            require_totp: false,
            time_start: "",
            time_end: "",
        });
    };

    const toggleEnabled = (idx) => {
        savePolicies(policies.map((p, i) => (i === idx ? { ...p, enabled: !p.enabled } : p)));
    };

    const removePolicy = (idx) => {
        savePolicies(policies.filter((_, i) => i !== idx));
    };

    const departments = abacMeta.departments || [];
    const designations = abacMeta.designations || [];
    const modes = abacMeta.modes || ["permanent", "temporary", "contract"];

    return (
        <Form.Group className="mb-3">
            <Form.Label className="fw-semibold">{field.label}</Form.Label>
            <Card className="border bg-light shadow-none mb-3">
                <Card.Body className="py-3">
                    <div className="fw-semibold small mb-2">
                        <i className="bi bi-plus-circle me-1 text-primary"></i>Add ABAC Policy Rule
                    </div>
                    <Row className="g-2 mb-2">
                        <Col md={6}>
                            <Form.Label className="small mb-1">Policy Name *</Form.Label>
                            <Form.Control
                                size="sm"
                                placeholder="e.g. Block Contract Staff from Leave Balance"
                                value={draft.name}
                                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                            />
                        </Col>
                        <Col md={3}>
                            <Form.Label className="small mb-1">Effect</Form.Label>
                            <Form.Select
                                size="sm"
                                value={draft.effect}
                                onChange={(e) => setDraft((d) => ({ ...d, effect: e.target.value }))}
                            >
                                <option value="deny">Deny Access</option>
                                <option value="allow">Allow Access</option>
                            </Form.Select>
                        </Col>
                        <Col md={3} className="d-flex align-items-end">
                            <Form.Check
                                type="switch"
                                id="abac-require-totp"
                                label="Require 2FA (TOTP)"
                                checked={draft.require_totp}
                                onChange={(e) => setDraft((d) => ({ ...d, require_totp: e.target.checked }))}
                            />
                        </Col>
                    </Row>

                    <div className="mb-2">
                        <Form.Label className="small mb-1">Target Modules *</Form.Label>
                        <div className="d-flex flex-wrap gap-1">
                            <Button
                                type="button"
                                size="sm"
                                variant={draft.modules.includes("*") ? "primary" : "outline-secondary"}
                                onClick={() =>
                                    setDraft((d) => ({
                                        ...d,
                                        modules: d.modules.includes("*") ? [] : ["*"],
                                    }))
                                }
                            >
                                All Modules (*)
                            </Button>
                            {Object.entries(rbacModules).map(([modKey, def]) => {
                                const active = draft.modules.includes(modKey);
                                return (
                                    <Button
                                        key={modKey}
                                        type="button"
                                        size="sm"
                                        disabled={draft.modules.includes("*")}
                                        variant={active ? "primary" : "outline-secondary"}
                                        onClick={() =>
                                            setDraft((d) => ({
                                                ...d,
                                                modules: toggleArrayVal(d.modules, modKey),
                                            }))
                                        }
                                    >
                                        {def.label}
                                    </Button>
                                );
                            })}
                        </div>
                    </div>

                    <Row className="g-2 mb-2">
                        <Col md={6}>
                            <Form.Label className="small mb-1">Roles (leave empty for any)</Form.Label>
                            <div className="d-flex flex-wrap gap-1">
                                {roles.map((r) => (
                                    <Button
                                        key={r.key}
                                        type="button"
                                        size="sm"
                                        variant={draft.roles.includes(r.key) ? "dark" : "outline-secondary"}
                                        onClick={() =>
                                            setDraft((d) => ({ ...d, roles: toggleArrayVal(d.roles, r.key) }))
                                        }
                                    >
                                        {r.label}
                                    </Button>
                                ))}
                            </div>
                        </Col>
                        <Col md={6}>
                            <Form.Label className="small mb-1">Employment Mode (empty = any)</Form.Label>
                            <div className="d-flex flex-wrap gap-1">
                                {modes.map((m) => (
                                    <Button
                                        key={m}
                                        type="button"
                                        size="sm"
                                        variant={draft.modes.includes(m) ? "dark" : "outline-secondary"}
                                        onClick={() =>
                                            setDraft((d) => ({ ...d, modes: toggleArrayVal(d.modes, m) }))
                                        }
                                    >
                                        {m.charAt(0).toUpperCase() + m.slice(1)}
                                    </Button>
                                ))}
                            </div>
                        </Col>
                    </Row>

                    <Row className="g-2 mb-2">
                        {departments.length > 0 && (
                            <Col md={6}>
                                <Form.Label className="small mb-1">Departments (empty = any)</Form.Label>
                                <div className="d-flex flex-wrap gap-1">
                                    {departments.map((dept) => {
                                        const idStr = String(dept.id);
                                        return (
                                            <Button
                                                key={dept.id}
                                                type="button"
                                                size="sm"
                                                variant={draft.departments.includes(idStr) ? "dark" : "outline-secondary"}
                                                onClick={() =>
                                                    setDraft((d) => ({
                                                        ...d,
                                                        departments: toggleArrayVal(d.departments, idStr),
                                                    }))
                                                }
                                            >
                                                {dept.name}
                                            </Button>
                                        );
                                    })}
                                </div>
                            </Col>
                        )}
                        {designations.length > 0 && (
                            <Col md={6}>
                                <Form.Label className="small mb-1">Designations (empty = any)</Form.Label>
                                <div className="d-flex flex-wrap gap-1">
                                    {designations.map((des) => (
                                        <Button
                                            key={des}
                                            type="button"
                                            size="sm"
                                            variant={draft.designations.includes(des) ? "dark" : "outline-secondary"}
                                            onClick={() =>
                                                setDraft((d) => ({
                                                    ...d,
                                                    designations: toggleArrayVal(d.designations, des),
                                                }))
                                            }
                                        >
                                            {des}
                                        </Button>
                                    ))}
                                </div>
                            </Col>
                        )}
                    </Row>

                    <Row className="g-2 align-items-end">
                        <Col md={4}>
                            <Form.Label className="small mb-1">Time Window Start (optional)</Form.Label>
                            <Time12Input
                                size="sm"
                                value={draft.time_start}
                                ariaLabelPrefix="ABAC start time"
                                onChange={(val) => setDraft((d) => ({ ...d, time_start: val }))}
                            />
                        </Col>
                        <Col md={4}>
                            <Form.Label className="small mb-1">Time Window End (optional)</Form.Label>
                            <Time12Input
                                size="sm"
                                value={draft.time_end}
                                ariaLabelPrefix="ABAC end time"
                                onChange={(val) => setDraft((d) => ({ ...d, time_end: val }))}
                            />
                        </Col>
                        <Col md={4} className="text-end">
                            <Button type="button" size="sm" variant="primary" onClick={addPolicy}>
                                <i className="bi bi-plus-lg me-1"></i>Add Policy
                            </Button>
                        </Col>
                    </Row>
                    {draftErr && <div className="text-danger small mt-2">{draftErr}</div>}
                </Card.Body>
            </Card>

            <div className="border rounded overflow-hidden">
                <Table size="sm" responsive hover className="mb-0 align-middle">
                    <thead className="table-light">
                        <tr>
                            <th>Policy</th>
                            <th>Effect</th>
                            <th>Modules</th>
                            <th>Attributes</th>
                            <th className="text-center">Active</th>
                            <th className="text-end">Remove</th>
                        </tr>
                    </thead>
                    <tbody>
                        {policies.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="text-center text-muted py-3 small">
                                    No ABAC policies configured yet.
                                </td>
                            </tr>
                        ) : (
                            policies.map((p, idx) => {
                                const attrs = [];
                                if (p.roles?.length) attrs.push(`Roles: ${p.roles.join(", ")}`);
                                if (p.modes?.length) attrs.push(`Modes: ${p.modes.join(", ")}`);
                                if (p.departments?.length) attrs.push(`Depts: ${p.departments.length}`);
                                if (p.designations?.length) attrs.push(`Desig: ${p.designations.join(", ")}`);
                                if (p.require_totp) attrs.push("2FA required");
                                if (p.time_start && p.time_end) {
                                    attrs.push(`${formatTime12(p.time_start)} - ${formatTime12(p.time_end)}`);
                                }
                                return (
                                    <tr key={p.id || idx}>
                                        <td className="fw-medium">{p.name}</td>
                                        <td>
                                            <Badge bg={p.effect === "allow" ? "success" : "danger"}>
                                                {p.effect === "allow" ? "Allow" : "Deny"}
                                            </Badge>
                                        </td>
                                        <td className="small">
                                            {(p.modules || [])
                                                .map((m) => (m === "*" ? "All" : (rbacModules[m]?.label || m)))
                                                .join(", ")}
                                        </td>
                                        <td className="small text-muted">
                                            {attrs.length > 0 ? attrs.join(" • ") : "All users"}
                                        </td>
                                        <td className="text-center">
                                            <Form.Check
                                                type="switch"
                                                className="d-inline-block"
                                                checked={Boolean(p.enabled)}
                                                onChange={() => toggleEnabled(idx)}
                                            />
                                        </td>
                                        <td className="text-end">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline-danger"
                                                onClick={() => removePolicy(idx)}
                                            >
                                                <i className="bi bi-trash"></i>
                                            </Button>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </Table>
            </div>
            {error && <div className="text-danger small mt-1">{error}</div>}
        </Form.Group>
    );
}

export default function Index({ groups = [], values = {}, secretSet = {}, rbacModules = {}, abacMeta = {} }) {
    const { settings, flash } = usePage().props;
    const initialGroup = useMemo(() => {
        if (typeof window !== "undefined" && window.location.hash) {
            const hashKey = window.location.hash.replace(/^#/, "");
            if (groups.some((g) => g.key === hashKey)) return hashKey;
        }
        return groups[0]?.key ?? "general";
    }, [groups]);
    const [activeGroup, setActiveGroup] = useState(initialGroup);
    const [searchQuery, setSearchQuery] = useState("");
    const [testing, setTesting] = useState(false);
    const [testingEmail, setTestingEmail] = useState(false);
    const [testEmailAddress, setTestEmailAddress] = useState(() => values?.mail_from_address || "");

    const selectGroup = (key) => {
        setActiveGroup(key);
        setSearchQuery("");
        if (typeof window !== "undefined") {
            window.history.replaceState(null, "", `#${key}`);
        }
    };

    const { data, setData, put, processing, errors, isDirty, reset } = useForm({ ...values });

    const totalDirty = useMemo(() => {
        return groups.reduce(
            (sum, g) =>
                sum +
                (g.fields || []).filter((f) => String(data[f.key] ?? "") !== String(values[f.key] ?? "")).length,
            0,
        );
    }, [groups, data, values]);

    const allModuleToggleKeys = useMemo(() => {
        const modGroup = groups.find((g) => g.key === "modules");
        return (modGroup?.fields || [])
            .map((f) => f.key)
            .filter((k) => k.startsWith("module_") && k.endsWith("_enabled"));
    }, [groups]);

    const statusOverview = useMemo(() => {
        const moduleKeys = [...allModuleToggleKeys, "payroll_enabled", "my_payslips_enabled"];
        const enabledModules = moduleKeys.filter((k) => Boolean(data[k])).length;
        return {
            maintenance: Boolean(data.maintenance_mode_enabled),
            enabledModules,
            totalModules: moduleKeys.length,
            abac: Boolean(data.abac_enabled),
            totp: Boolean(data.totp_enabled),
            telegram: Boolean(data.telegram_enabled),
            digest: Boolean(data.daily_digest_enabled),
            smtp: Boolean(data.mail_host),
        };
    }, [data, allModuleToggleKeys]);

    const setAllOptionalModules = (enabled) => {
        const keys = enabled
            ? allModuleToggleKeys
            : allModuleToggleKeys.filter((k) => !CORE_MODULE_KEYS.has(k));
        setData((prev) => {
            const next = { ...prev };
            keys.forEach((k) => {
                next[k] = enabled;
            });
            return next;
        });
    };

    useEffect(() => {
        const onKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                e.preventDefault();
                if (processing) return;
                if (isDirty) {
                    put("/settings", { preserveScroll: true });
                } else {
                    toast.fire({ icon: "info", title: "All settings are already saved." });
                }
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [processing, isDirty, put]);

    const current = useMemo(
        () => groups.find((group) => group.key === activeGroup) ?? groups[0],
        [groups, activeGroup],
    );

    const sections = useMemo(() => {
        const byKey = new Map(groups.map((g) => [g.key, g]));
        const assigned = new Set();
        const out = TAB_SECTIONS.map((sec) => {
            const secGroups = sec.keys.map((k) => byKey.get(k)).filter(Boolean);
            secGroups.forEach((g) => assigned.add(g.key));
            return { ...sec, groups: secGroups };
        }).filter((sec) => sec.groups.length > 0);
        const leftovers = groups.filter((g) => !assigned.has(g.key));
        if (leftovers.length > 0) {
            out.push({ id: "other", label: "Other", icon: "grid", groups: leftovers });
        }
        return out;
    }, [groups]);

    const activeSection = useMemo(
        () => sections.find((s) => s.groups.some((g) => g.key === activeGroup)) ?? sections[0],
        [sections, activeGroup],
    );

    const selectSection = (section) => {
        if (!section?.groups?.length) return;
        selectGroup(section.groups[0].key);
    };
    const totalFields = useMemo(
        () => groups.reduce((sum, group) => sum + (group.fields?.length || 0), 0),
        [groups],
    );
    const errorCountByGroup = useMemo(() => {
        const counts = {};
        for (const group of groups) {
            counts[group.key] = (group.fields || []).filter((f) => Boolean(errors[f.key])).length;
        }
        return counts;
    }, [groups, errors]);
    const dirtyCountByGroup = useMemo(() => {
        const counts = {};
        for (const group of groups) {
            counts[group.key] = (group.fields || []).filter(
                (f) => String(data[f.key] ?? "") !== String(values[f.key] ?? ""),
            ).length;
        }
        return counts;
    }, [groups, data, values]);

    const searchMatches = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return [];
        const results = [];
        for (const group of groups) {
            const groupMatches = (group.fields || []).filter(
                (f) =>
                    String(f.label || "").toLowerCase().includes(q) ||
                    String(f.key || "").toLowerCase().includes(q) ||
                    String(f.help || "").toLowerCase().includes(q) ||
                    String(group.label || "").toLowerCase().includes(q),
            );
            if (groupMatches.length > 0) {
                results.push({ group, fields: groupMatches });
            }
        }
        return results;
    }, [groups, searchQuery]);

    const renderSettingCol = (field) => {
        let disabledReason = "";
        let isFieldDisabled = false;
        if (field.key === "lesson_plan_entry_window_days" && !data.lesson_plan_entry_window_enabled) {
            isFieldDisabled = true;
            disabledReason = "Enable the lesson-plan entry window toggle to customize days.";
        } else if (field.key === "leave_entry_window_days" && !data.leave_entry_window_enabled) {
            isFieldDisabled = true;
            disabledReason = "Enable the leave entry window toggle to customize days.";
        } else if (field.key === "timetable_entry_window_days" && !data.timetable_entry_window_enabled) {
            isFieldDisabled = true;
            disabledReason = "Enable the timetable edit/delete window toggle to customize days.";
        } else if (field.key === "hod_forward_window_days" && !data.hod_forward_window_enabled) {
            isFieldDisabled = true;
            disabledReason = "Enable the HOD forward/approval window toggle to customize days.";
        } else if (field.key === "daily_digest_email" && !data.daily_digest_enabled) {
            isFieldDisabled = true;
            disabledReason = "Enable the daily operational digest toggle to set an email recipient.";
        } else if (
            ["ai_copilot_endpoint", "ai_copilot_model", "ai_copilot_api_key"].includes(field.key) &&
            !data.ai_copilot_enabled
        ) {
            isFieldDisabled = true;
            disabledReason = "Enable the BYOL AI Copilot API toggle to configure endpoint and key.";
        } else if (
            [
                "payroll_default_working_days",
                "payroll_default_pf_percent",
                "payroll_default_esi_percent",
                "payroll_default_sub_bonus",
                "payroll_auto_notify_paid",
            ].includes(field.key) &&
            !data.payroll_enabled
        ) {
            isFieldDisabled = true;
            disabledReason = "Enable the Payroll Management module toggle to configure these defaults.";
        }

        return (
            <Col
                md={
                    field.type === "textarea" ||
                    field.type === "period_timings" ||
                    field.type === "employee_roles" ||
                    field.type === "employee_designations" ||
                    field.type === "rbac_permissions" ||
                    field.type === "abac_policies"
                        ? 12
                        : 6
                }
                key={field.key}
            >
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
                ) : field.type === "employee_roles" ? (
                    <EmployeeRolesField
                        field={field}
                        value={data[field.key]}
                        error={errors[field.key]}
                        onChange={(value) => setData(field.key, value)}
                    />
                ) : field.type === "employee_designations" ? (
                    <EmployeeDesignationsField
                        field={field}
                        value={data[field.key]}
                        error={errors[field.key]}
                        onChange={(value) => setData(field.key, value)}
                    />
                ) : field.type === "rbac_permissions" ? (
                    <RbacPermissionsField
                        field={field}
                        value={data[field.key]}
                        rolesJson={data.employee_roles}
                        rbacModules={rbacModules}
                        error={errors[field.key]}
                        onChange={(value) => setData(field.key, value)}
                    />
                ) : field.type === "abac_policies" ? (
                    <>
                        {!data.abac_enabled && (
                            <div className="alert alert-warning py-2 small mb-2">
                                <i className="bi bi-info-circle me-1"></i>
                                ABAC policy evaluation is currently <strong>OFF</strong>. Enable{" "}
                                <strong>Enable ABAC policy evaluation</strong> above and save to enforce these rules.
                            </div>
                        )}
                        <AbacPoliciesField
                            field={field}
                            value={data[field.key]}
                            rolesJson={data.employee_roles}
                            rbacModules={rbacModules}
                            abacMeta={abacMeta}
                            error={errors[field.key]}
                            onChange={(value) => setData(field.key, value)}
                        />
                    </>
                ) : (
                    <Field
                        field={field}
                        value={data[field.key]}
                        error={errors[field.key]}
                        secretSet={secretSet[field.key]}
                        disabled={isFieldDisabled}
                        disabledReason={disabledReason}
                        onChange={(value) => setData(field.key, value)}
                    />
                )}
            </Col>
        );
    };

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

    const testEmail = () => {
        const address = String(testEmailAddress || "").trim();
        if (!address) return;
        setTestingEmail(true);
        router.post("/settings/test-email", { test_email: address }, {
            preserveScroll: true,
            onFinish: () => setTestingEmail(false),
        });
    };

    return (
        <AuthenticatedLayout>
            <Head title={`Settings - ${institution}`} />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Card className="mb-3 border-0 shadow-sm">
                <Card.Body className="p-3 p-md-4">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 pb-3 mb-3 border-bottom">
                        <div className="d-flex align-items-start gap-3">
                            <div
                                className="rounded-3 bg-primary text-white d-flex align-items-center justify-content-center flex-shrink-0 shadow-sm"
                                style={{ width: 46, height: 46 }}
                            >
                                <i className="bi bi-sliders fs-5"></i>
                            </div>
                            <div>
                                <div className="d-flex flex-wrap align-items-center gap-2">
                                    <h5 className="mb-0 fw-bold">System Settings &amp; Control Center</h5>
                                    <Badge bg="secondary-subtle" text="secondary">
                                        {groups.length} categories • {totalFields} options
                                    </Badge>
                                    {isDirty && (
                                        <Badge bg="warning" text="dark">
                                            {totalDirty} unsaved
                                        </Badge>
                                    )}
                                </div>
                                <small className="text-muted">
                                    Configure institution rules, access control, module switches, payroll defaults, and alerts. Press <kbd className="bg-light border text-dark">Ctrl+S</kbd> to save.
                                </small>
                            </div>
                        </div>

                        <div className="d-flex flex-wrap align-items-center gap-2 w-100 w-lg-auto" style={{ flex: "1 1 auto", justifyContent: "flex-end" }}>
                            <div className="input-group input-group-sm flex-grow-1" style={{ maxWidth: "300px", minWidth: "180px" }}>
                                <span className="input-group-text bg-white">
                                    <i className="bi bi-search text-muted"></i>
                                </span>
                                <Form.Control
                                    type="search"
                                    placeholder="Search any setting..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                                {searchQuery && (
                                    <Button type="button" variant="outline-secondary" onClick={() => setSearchQuery("")}>
                                        <i className="bi bi-x"></i>
                                    </Button>
                                )}
                            </div>
                            {isDirty && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline-secondary"
                                    onClick={() => reset()}
                                    disabled={processing}
                                >
                                    <i className="bi bi-arrow-counterclockwise me-1"></i>
                                    Reset
                                </Button>
                            )}
                            <Button type="submit" size="sm" form="settings-form" disabled={processing}>
                                {processing ? (
                                    <Spinner animation="border" size="sm" className="me-1" />
                                ) : (
                                    <i className="bi bi-check2-circle me-1"></i>
                                )}
                                Save Changes
                            </Button>
                        </div>
                    </div>

                    <Row className="g-2 mb-3">
                        <Col xs={6} lg={3}>
                            <div
                                role="button"
                                onClick={() => selectGroup("general")}
                                className={`border rounded-3 p-2.5 px-3 h-100 d-flex align-items-center justify-content-between ${statusOverview.maintenance ? "bg-danger-subtle border-danger" : "bg-light"}`}
                            >
                                <div>
                                    <div className="text-muted" style={{ fontSize: "0.72rem" }}>Login Status</div>
                                    <div className={`fw-bold small ${statusOverview.maintenance ? "text-danger" : "text-success"}`}>
                                        {statusOverview.maintenance ? "Maintenance Mode" : "Open & Live"}
                                    </div>
                                </div>
                                <i className={`bi bi-${statusOverview.maintenance ? "lock-fill text-danger" : "check-circle-fill text-success"} fs-5`}></i>
                            </div>
                        </Col>
                        <Col xs={6} lg={3}>
                            <div
                                role="button"
                                onClick={() => selectGroup("modules")}
                                className="border rounded-3 p-2.5 px-3 h-100 d-flex align-items-center justify-content-between bg-light"
                            >
                                <div>
                                    <div className="text-muted" style={{ fontSize: "0.72rem" }}>Modules Enabled</div>
                                    <div className="fw-bold small text-primary">
                                        {statusOverview.enabledModules} / {statusOverview.totalModules} Active
                                    </div>
                                </div>
                                <i className="bi bi-toggles text-primary fs-5"></i>
                            </div>
                        </Col>
                        <Col xs={6} lg={3}>
                            <div
                                role="button"
                                onClick={() => selectGroup("security")}
                                className="border rounded-3 p-2.5 px-3 h-100 d-flex align-items-center justify-content-between bg-light"
                            >
                                <div>
                                    <div className="text-muted" style={{ fontSize: "0.72rem" }}>Security Layers</div>
                                    <div className="fw-bold small">
                                        2FA: {statusOverview.totp ? <span className="text-success">On</span> : <span className="text-muted">Off</span>}
                                        {" · "}
                                        ABAC: {statusOverview.abac ? <span className="text-success">On</span> : <span className="text-muted">Off</span>}
                                    </div>
                                </div>
                                <i className="bi bi-shield-check text-info fs-5"></i>
                            </div>
                        </Col>
                        <Col xs={6} lg={3}>
                            <div
                                role="button"
                                onClick={() => selectGroup("notifications")}
                                className="border rounded-3 p-2.5 px-3 h-100 d-flex align-items-center justify-content-between bg-light"
                            >
                                <div>
                                    <div className="text-muted" style={{ fontSize: "0.72rem" }}>Channels</div>
                                    <div className="fw-bold small">
                                        TG: {statusOverview.telegram ? <span className="text-success">On</span> : <span className="text-muted">Off</span>}
                                        {" · "}
                                        Digest: {statusOverview.digest ? <span className="text-success">On</span> : <span className="text-muted">Off</span>}
                                    </div>
                                </div>
                                <i className="bi bi-bell-fill text-warning fs-5"></i>
                            </div>
                        </Col>
                    </Row>

                    <div className="border rounded-3 p-1 bg-light mb-2 overflow-auto settings-tabs-scroll">
                        <div className="d-flex flex-nowrap gap-1">
                            {sections.map((sec) => {
                                const isActiveSec = !searchQuery.trim() && activeSection?.id === sec.id;
                                const secDirty = sec.groups.reduce((s, g) => s + (dirtyCountByGroup[g.key] || 0), 0);
                                const secErr = sec.groups.reduce((s, g) => s + (errorCountByGroup[g.key] || 0), 0);
                                return (
                                    <button
                                        key={sec.id}
                                        type="button"
                                        onClick={() => selectSection(sec)}
                                        className={`btn btn-sm flex-fill text-nowrap d-inline-flex align-items-center justify-content-center gap-2 px-3 py-2 rounded-2 border-0 ${
                                            isActiveSec
                                                ? "bg-white text-primary fw-semibold shadow-sm"
                                                : "bg-transparent text-secondary"
                                        }`}
                                    >
                                        <i className={`bi bi-${sec.icon}`}></i>
                                        <span>{sec.label}</span>
                                        {secErr > 0 && <Badge bg="danger" pill>{secErr}</Badge>}
                                        {secDirty > 0 && (
                                            <Badge bg="warning" text="dark" pill title={`${secDirty} unsaved change(s)`}>
                                                {secDirty}
                                            </Badge>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {!searchQuery.trim() && activeSection && (
                        <div className="d-flex flex-nowrap align-items-center gap-2 overflow-auto pb-2 mb-3 border-bottom settings-tabs-scroll">
                            {activeSection.groups.map((group) => {
                                const errCount = errorCountByGroup[group.key] || 0;
                                const dirtyCount = dirtyCountByGroup[group.key] || 0;
                                const isActive = group.key === activeGroup;
                                return (
                                    <button
                                        key={group.key}
                                        type="button"
                                        onClick={() => selectGroup(group.key)}
                                        className={`btn btn-sm rounded-pill d-inline-flex align-items-center gap-2 px-3 py-1.5 text-nowrap flex-shrink-0 ${
                                            isActive
                                                ? "btn-primary shadow-sm"
                                                : "btn-outline-secondary bg-white border-light-subtle text-dark"
                                        }`}
                                    >
                                        <i className={`bi bi-${group.icon || "gear"}`}></i>
                                        <span className="fw-medium">{group.label}</span>
                                        {errCount > 0 && <Badge bg="danger" pill>{errCount}</Badge>}
                                        {dirtyCount > 0 && (
                                            <Badge bg="warning" text="dark" pill title={`${dirtyCount} unsaved change(s)`}>
                                                {dirtyCount}
                                            </Badge>
                                        )}
                                        <Badge
                                            bg={isActive ? "light" : "secondary-subtle"}
                                            text={isActive ? "primary" : "secondary"}
                                            pill
                                        >
                                            {group.fields?.length || 0}
                                        </Badge>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <Form id="settings-form" onSubmit={submit}>
                        {searchQuery.trim() ? (
                            <div className="d-flex flex-column gap-3">
                                <div className="d-flex justify-content-between align-items-center">
                                    <span className="text-muted small">
                                        Showing results for <strong>"{searchQuery.trim()}"</strong> across all categories
                                    </span>
                                    <Button type="button" size="sm" variant="outline-secondary" onClick={() => setSearchQuery("")}>
                                        Clear Search
                                    </Button>
                                </div>
                                {searchMatches.length === 0 ? (
                                    <Card className="border shadow-none">
                                        <Card.Body className="text-center text-muted py-4">
                                            No settings matched "{searchQuery.trim()}".
                                        </Card.Body>
                                    </Card>
                                ) : (
                                    searchMatches.map(({ group, fields }) => (
                                        <Card key={group.key} className="border shadow-none">
                                            <Card.Header className="bg-light d-flex justify-content-between align-items-center py-2">
                                                <span className="fw-semibold small">
                                                    <i className={`bi bi-${group.icon} text-primary me-2`}></i>
                                                    {group.label}
                                                </span>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="link"
                                                    className="p-0 text-decoration-none small"
                                                    onClick={() => selectGroup(group.key)}
                                                >
                                                    Open tab <i className="bi bi-arrow-right"></i>
                                                </Button>
                                            </Card.Header>
                                            <Card.Body>
                                                <Row>{fields.map(renderSettingCol)}</Row>
                                            </Card.Body>
                                        </Card>
                                    ))
                                )}
                            </div>
                        ) : current && (
                                    <Card className="border shadow-none">
                                        <Card.Header className="bg-light d-flex flex-wrap justify-content-between align-items-center gap-2 py-3">
                                            <div className="d-flex align-items-center gap-2">
                                                <i className={`bi bi-${current.icon || "gear"} text-primary fs-5`}></i>
                                                <div>
                                                    <h6 className="mb-0 fw-semibold">{current.label}</h6>
                                                    {current.description && (
                                                        <div className="text-muted small">{current.description}</div>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="d-flex align-items-center gap-2">
                                                {(current.key === "modules" || current.key === "form_fields") && (
                                                    <>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline-success"
                                                            onClick={() =>
                                                                current.key === "modules"
                                                                    ? setAllOptionalModules(true)
                                                                    : setData((prev) => {
                                                                          const next = { ...prev };
                                                                          current.fields.forEach((f) => {
                                                                              if (f.type === "boolean") next[f.key] = true;
                                                                          });
                                                                          return next;
                                                                      })
                                                            }
                                                        >
                                                            Enable All
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline-secondary"
                                                            onClick={() =>
                                                                current.key === "modules"
                                                                    ? setAllOptionalModules(false)
                                                                    : setData((prev) => {
                                                                          const next = { ...prev };
                                                                          current.fields.forEach((f) => {
                                                                              if (f.type === "boolean") next[f.key] = false;
                                                                          });
                                                                          return next;
                                                                      })
                                                            }
                                                        >
                                                            {current.key === "modules" ? "Disable Optional" : "Hide All"}
                                                        </Button>
                                                    </>
                                                )}
                                                <Badge bg="white" text="secondary" className="border">
                                                    {current.fields?.length || 0} {current.fields?.length === 1 ? "setting" : "settings"}
                                                </Badge>
                                            </div>
                                        </Card.Header>

                                        <Card.Body>
                                            {current.key === "form_fields" ? (
                                                <div className="d-flex flex-column gap-3">
                                                    {(() => {
                                                        const byKey = new Map(current.fields.map((f) => [f.key, f]));
                                                        const placed = new Set();
                                                        const grouped = FORM_FIELD_GROUPS.map((fg) => {
                                                            const fields = fg.keys.map((k) => byKey.get(k)).filter(Boolean);
                                                            fields.forEach((f) => placed.add(f.key));
                                                            return { ...fg, fields };
                                                        }).filter((fg) => fg.fields.length > 0);
                                                        const leftovers = current.fields.filter((f) => !placed.has(f.key));
                                                        if (leftovers.length > 0) {
                                                            grouped.push({ label: "Other Form Fields", icon: "grid", fields: leftovers });
                                                        }
                                                        return grouped.map((fg) => {
                                                            const onCount = fg.fields.filter((f) => Boolean(data[f.key])).length;
                                                            return (
                                                                <div key={fg.label} className="border rounded-3 p-3 bg-white">
                                                                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-2 mb-3 border-bottom">
                                                                        <span className="fw-semibold small d-inline-flex align-items-center gap-2">
                                                                            <i className={`bi bi-${fg.icon} text-primary`}></i>
                                                                            {fg.label}
                                                                            <Badge
                                                                                bg={onCount === fg.fields.length ? "success-subtle" : onCount === 0 ? "secondary-subtle" : "primary-subtle"}
                                                                                text={onCount === fg.fields.length ? "success" : onCount === 0 ? "secondary" : "primary"}
                                                                                pill
                                                                            >
                                                                                {onCount}/{fg.fields.length} on
                                                                            </Badge>
                                                                        </span>
                                                                        {fg.fields.length > 1 && (
                                                                            <div className="d-flex gap-1">
                                                                                <Button
                                                                                    type="button"
                                                                                    size="sm"
                                                                                    variant="link"
                                                                                    className="p-0 px-1 text-decoration-none small text-success"
                                                                                    onClick={() =>
                                                                                        setData((prev) => {
                                                                                            const next = { ...prev };
                                                                                            fg.fields.forEach((f) => {
                                                                                                next[f.key] = true;
                                                                                            });
                                                                                            return next;
                                                                                        })
                                                                                    }
                                                                                >
                                                                                    All on
                                                                                </Button>
                                                                                <span className="text-muted small">·</span>
                                                                                <Button
                                                                                    type="button"
                                                                                    size="sm"
                                                                                    variant="link"
                                                                                    className="p-0 px-1 text-decoration-none small text-secondary"
                                                                                    onClick={() =>
                                                                                        setData((prev) => {
                                                                                            const next = { ...prev };
                                                                                            fg.fields.forEach((f) => {
                                                                                                next[f.key] = false;
                                                                                            });
                                                                                            return next;
                                                                                        })
                                                                                    }
                                                                                >
                                                                                    All off
                                                                                </Button>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                    <Row>{fg.fields.map(renderSettingCol)}</Row>
                                                                </div>
                                                            );
                                                        });
                                                    })()}
                                                </div>
                                            ) : current.key === "modules" ? (
                                                <div className="d-flex flex-column gap-3">
                                                    <div className="alert alert-light border d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3 mb-0 small">
                                                        <span>
                                                            <i className="bi bi-wallet2 text-primary me-1"></i>
                                                            <strong>Payroll Management</strong> &amp; <strong>My Payslips</strong> toggles are managed in the <strong>Payroll &amp; Payslips</strong> tab.
                                                        </span>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline-primary"
                                                            className="py-0 px-2"
                                                            onClick={() => selectGroup("payroll")}
                                                        >
                                                            Open Payroll Tab
                                                        </Button>
                                                    </div>
                                                    {(() => {
                                                        const byKey = new Map(current.fields.map((f) => [f.key, f]));
                                                        const placed = new Set();
                                                        const grouped = MODULE_GROUPS.map((mg) => {
                                                            const fields = mg.keys.map((k) => byKey.get(k)).filter(Boolean);
                                                            fields.forEach((f) => placed.add(f.key));
                                                            return { ...mg, fields };
                                                        }).filter((mg) => mg.fields.length > 0);
                                                        const leftovers = current.fields.filter((f) => !placed.has(f.key));
                                                        if (leftovers.length > 0) {
                                                            grouped.push({ label: "Other Modules", icon: "grid", fields: leftovers });
                                                        }
                                                        return grouped.map((mg) => {
                                                            const toggleFields = mg.fields.filter((f) => f.key.startsWith("module_") && f.key.endsWith("_enabled"));
                                                            const onCount = toggleFields.filter((f) => Boolean(data[f.key])).length;
                                                            return (
                                                                <div key={mg.label} className="border rounded-3 p-3 bg-white">
                                                                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-2 mb-3 border-bottom">
                                                                        <span className="fw-semibold small d-inline-flex align-items-center gap-2">
                                                                            <i className={`bi bi-${mg.icon} text-primary`}></i>
                                                                            {mg.label}
                                                                            {toggleFields.length > 0 && (
                                                                                <Badge bg={onCount === toggleFields.length ? "success-subtle" : onCount === 0 ? "secondary-subtle" : "primary-subtle"} text={onCount === toggleFields.length ? "success" : onCount === 0 ? "secondary" : "primary"} pill>
                                                                                    {onCount}/{toggleFields.length} on
                                                                                </Badge>
                                                                            )}
                                                                        </span>
                                                                        {toggleFields.length > 1 && (
                                                                            <div className="d-flex gap-1">
                                                                                <Button
                                                                                    type="button"
                                                                                    size="sm"
                                                                                    variant="link"
                                                                                    className="p-0 px-1 text-decoration-none small text-success"
                                                                                    onClick={() =>
                                                                                        setData((prev) => {
                                                                                            const next = { ...prev };
                                                                                            toggleFields.forEach((f) => {
                                                                                                next[f.key] = true;
                                                                                            });
                                                                                            return next;
                                                                                        })
                                                                                    }
                                                                                >
                                                                                    All on
                                                                                </Button>
                                                                                <span className="text-muted small">·</span>
                                                                                <Button
                                                                                    type="button"
                                                                                    size="sm"
                                                                                    variant="link"
                                                                                    className="p-0 px-1 text-decoration-none small text-secondary"
                                                                                    onClick={() =>
                                                                                        setData((prev) => {
                                                                                            const next = { ...prev };
                                                                                            toggleFields.forEach((f) => {
                                                                                                next[f.key] = false;
                                                                                            });
                                                                                            return next;
                                                                                        })
                                                                                    }
                                                                                >
                                                                                    All off
                                                                                </Button>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                    <Row>{mg.fields.map(renderSettingCol)}</Row>
                                                                </div>
                                                            );
                                                        });
                                                    })()}
                                                </div>
                                            ) : (
                                                <Row>
                                                    {current.fields.map(renderSettingCol)}
                                                </Row>
                                            )}

                                            {current.key === "email" && (
                                                <Card className="border bg-light shadow-none mt-2">
                                                    <Card.Body className="d-flex flex-wrap align-items-end justify-content-between gap-3 py-3">
                                                        <div className="flex-grow-1" style={{ minWidth: 240 }}>
                                                            <div className="fw-semibold small mb-1">
                                                                <i className="bi bi-envelope-check me-1 text-primary"></i>
                                                                SMTP Connectivity Test
                                                            </div>
                                                            <div className="text-muted small mb-2">
                                                                Save your SMTP settings first, then send a test email to verify delivery.
                                                            </div>
                                                            <Form.Control
                                                                type="email"
                                                                size="sm"
                                                                placeholder="recipient@example.com"
                                                                value={testEmailAddress}
                                                                onChange={(e) => setTestEmailAddress(e.target.value)}
                                                                style={{ maxWidth: 320 }}
                                                            />
                                                        </div>
                                                        <Button
                                                            type="button"
                                                            variant="outline-primary"
                                                            onClick={testEmail}
                                                            disabled={testingEmail || processing || !testEmailAddress.trim()}
                                                        >
                                                            {testingEmail ? (
                                                                <Spinner animation="border" size="sm" className="me-1" />
                                                            ) : (
                                                                <i className="bi bi-send me-1"></i>
                                                            )}
                                                            Send test email
                                                        </Button>
                                                    </Card.Body>
                                                </Card>
                                            )}

                                            {current.key === "notifications" && (
                                                <Card className="border bg-light shadow-none mt-2">
                                                    <Card.Body className="d-flex flex-wrap align-items-center justify-content-between gap-3 py-3">
                                                        <div>
                                                            <div className="fw-semibold small">
                                                                <i className="bi bi-telegram me-1 text-primary"></i>
                                                                Telegram Connectivity Test
                                                            </div>
                                                            <div className="text-muted small">
                                                                Save the bot token and chat ID first, then send a test alert to verify delivery.
                                                            </div>
                                                        </div>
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
                                                    </Card.Body>
                                                </Card>
                                            )}
                                        </Card.Body>

                                        <Card.Footer className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2 py-2">
                                            <span className="text-muted small">
                                                {isDirty ? (
                                                    <span className="text-warning-emphasis fw-medium">
                                                        <i className="bi bi-exclamation-circle me-1"></i>
                                                        You have unsaved changes.
                                                    </span>
                                                ) : (
                                                    <span>
                                                        <i className="bi bi-check-circle text-success me-1"></i>
                                                        All settings are up to date.
                                                    </span>
                                                )}
                                            </span>
                                            <Button type="submit" size="sm" disabled={processing}>
                                                {processing ? (
                                                    <Spinner animation="border" size="sm" className="me-1" />
                                                ) : (
                                                    <i className="bi bi-check2-circle me-1"></i>
                                                )}
                                                Save Changes
                                            </Button>
                                        </Card.Footer>
                                    </Card>
                                )}
                    </Form>
                </Card.Body>
            </Card>

            {isDirty && (
                <div
                    className="position-fixed bottom-0 start-50 translate-middle-x mb-3 px-3 py-2 bg-dark text-white rounded-pill shadow-lg d-flex align-items-center gap-3"
                    style={{ zIndex: 1050 }}
                >
                    <span className="small fw-medium">
                        <i className="bi bi-dot text-warning fs-5 align-middle"></i>
                        {totalDirty} unsaved change{totalDirty === 1 ? "" : "s"}
                    </span>
                    <div className="d-flex gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline-light"
                            className="rounded-pill py-0 px-3"
                            disabled={processing}
                            onClick={() => reset()}
                        >
                            Discard
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            form="settings-form"
                            variant="primary"
                            className="rounded-pill py-0 px-3"
                            disabled={processing}
                        >
                            {processing ? <Spinner size="sm" className="me-1" /> : <i className="bi bi-check2 me-1"></i>}
                            Save
                        </Button>
                    </div>
                </div>
            )}
        </AuthenticatedLayout>
    );
}
