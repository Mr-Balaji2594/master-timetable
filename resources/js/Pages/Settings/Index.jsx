import { Head, router, useForm, usePage } from "@inertiajs/react";
import { useState } from "react";
import { Badge, Button, Card, Col, Form, Nav, Row, Spinner } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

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
                                                <Col md={field.type === "textarea" ? 12 : 6} key={field.key}>
                                                    <Field
                                                        field={field}
                                                        value={data[field.key]}
                                                        error={errors[field.key]}
                                                        secretSet={secretSet[field.key]}
                                                        disabled={field.key === "lesson_plan_entry_window_days" && !data.lesson_plan_entry_window_enabled}
                                                        onChange={(value) => setData(field.key, value)}
                                                    />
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
