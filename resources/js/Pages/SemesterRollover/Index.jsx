import { Head, router, usePage } from "@inertiajs/react";
import { useState } from "react";
import { Alert, Badge, Button, Card, Col, Form, Row, Spinner } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Index({ activeSemester = "Odd", summary = {} }) {
    const { flash } = usePage().props;
    const [source, setSource] = useState(activeSemester === "Odd" ? "Odd" : "Even");
    const [target, setTarget] = useState(activeSemester === "Odd" ? "Even" : "Odd");
    const [copySubjects, setCopySubjects] = useState(true);
    const [copyTimetable, setCopyTimetable] = useState(true);
    const [slotStatus, setSlotStatus] = useState("pending_hod");
    const [preview, setPreview] = useState(null);
    const [loadingPreview, setLoadingPreview] = useState(false);
    const [running, setRunning] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");

    const getCsrfToken = () =>
        document.querySelector('meta[name="csrf-token"]')?.getAttribute("content") || "";

    const handleSourceChange = (val) => {
        setSource(val);
        setTarget(val === "Odd" ? "Even" : "Odd");
        setPreview(null);
    };

    const runPreview = async () => {
        if (!copySubjects && !copyTimetable) {
            setErrorMsg("Select at least one dataset to preview.");
            return;
        }
        setErrorMsg("");
        setLoadingPreview(true);
        try {
            const res = await fetch("/semester-rollover/preview", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "X-CSRF-TOKEN": getCsrfToken(),
                },
                body: JSON.stringify({
                    source_semester: source,
                    target_semester: target,
                    copy_staff_subjects: copySubjects,
                    copy_timetable: copyTimetable,
                }),
            });
            if (!res.ok) throw new Error("Failed to generate rollover preview.");
            const json = await res.json();
            setPreview(json);
        } catch (err) {
            setErrorMsg(err.message || "Preview failed.");
        } finally {
            setLoadingPreview(false);
        }
    };

    const executeRollover = async () => {
        const confirm = await showConfirmCustom({
            title: `Clone ${source} → ${target}?`,
            text: "Existing records in the target semester will be preserved and duplicates will be skipped.",
            confirmText: "Run Rollover",
            confirmColor: "#0d6efd",
        });
        if (!confirm.isConfirmed) return;

        setRunning(true);
        router.post(
            "/semester-rollover/execute",
            {
                source_semester: source,
                target_semester: target,
                copy_staff_subjects: copySubjects,
                copy_timetable: copyTimetable,
                slot_status: slotStatus,
            },
            {
                preserveScroll: true,
                onFinish: () => {
                    setRunning(false);
                    setPreview(null);
                },
            },
        );
    };

    return (
        <AuthenticatedLayout>
            <Head title="Semester Rollover Wizard" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="mb-3">
                <h4 className="mb-0 fw-bold">
                    <i className="bi bi-arrow-left-right text-primary me-2"></i>
                    Semester Rollover Wizard
                </h4>
                <div className="text-muted small">
                    Safely clone Staff Subjects and Timetable templates from one semester to another without overwriting existing records. Active semester:{" "}
                    <Badge bg="primary">{activeSemester}</Badge>
                </div>
            </div>

            <Row className="g-3 mb-3">
                {["Odd", "Even"].map((sem) => (
                    <Col md={6} key={sem}>
                        <Card className="h-100 border border-light-subtle">
                            <Card.Body className="d-flex justify-content-between align-items-center py-3">
                                <div>
                                    <div className="fw-bold">
                                        {sem} Semester{" "}
                                        {activeSemester === sem && (
                                            <Badge bg="success" className="ms-1">Active</Badge>
                                        )}
                                    </div>
                                    <div className="text-muted small mt-1">
                                        Staff Subjects: <strong>{summary[sem]?.staff_subjects ?? 0}</strong> • Timetable Slots:{" "}
                                        <strong>{summary[sem]?.timetable_slots ?? 0}</strong>
                                    </div>
                                </div>
                                <i className="bi bi-calendar3 fs-3 text-primary opacity-50"></i>
                            </Card.Body>
                        </Card>
                    </Col>
                ))}
            </Row>

            <Card>
                <Card.Body>
                    {errorMsg && <Alert variant="danger" className="py-2 small">{errorMsg}</Alert>}

                    <Row className="g-3 mb-3">
                        <Col md={4}>
                            <Form.Label className="fw-semibold small">Source Semester</Form.Label>
                            <Form.Select value={source} onChange={(e) => handleSourceChange(e.target.value)}>
                                <option value="Odd">Odd Semester</option>
                                <option value="Even">Even Semester</option>
                            </Form.Select>
                        </Col>
                        <Col md={4}>
                            <Form.Label className="fw-semibold small">Target Semester</Form.Label>
                            <Form.Select value={target} disabled>
                                <option value={target}>{target} Semester</option>
                            </Form.Select>
                        </Col>
                        <Col md={4}>
                            <Form.Label className="fw-semibold small">Copied Slot Status</Form.Label>
                            <Form.Select value={slotStatus} onChange={(e) => setSlotStatus(e.target.value)}>
                                <option value="pending_hod">Pending HOD (Recommended)</option>
                                <option value="pending_principal">Pending Principal</option>
                                <option value="approved">Approved</option>
                            </Form.Select>
                        </Col>
                    </Row>

                    <div className="d-flex flex-wrap gap-4 mb-4">
                        <Form.Check
                            type="checkbox"
                            id="copy-subjects"
                            label="Copy Staff Subject assignments"
                            checked={copySubjects}
                            onChange={(e) => {
                                setCopySubjects(e.target.checked);
                                setPreview(null);
                            }}
                        />
                        <Form.Check
                            type="checkbox"
                            id="copy-timetable"
                            label="Copy Timetable slots (preserving combined groups)"
                            checked={copyTimetable}
                            onChange={(e) => {
                                setCopyTimetable(e.target.checked);
                                setPreview(null);
                            }}
                        />
                    </div>

                    <div className="d-flex flex-wrap gap-2">
                        <Button variant="outline-primary" onClick={runPreview} disabled={loadingPreview || running}>
                            {loadingPreview ? <Spinner size="sm" className="me-1" /> : <i className="bi bi-eye me-1"></i>}
                            Preview Changes
                        </Button>
                        <Button
                            variant="primary"
                            onClick={executeRollover}
                            disabled={running || !preview}
                        >
                            {running ? <Spinner size="sm" className="me-1" /> : <i className="bi bi-check2-circle me-1"></i>}
                            Execute Rollover ({source} → {target})
                        </Button>
                    </div>

                    {preview && (
                        <Alert variant="info" className="mt-4 mb-0">
                            <div className="fw-semibold mb-2">
                                Dry-Run Preview: {preview.source_semester} → {preview.target_semester}
                            </div>
                            <ul className="mb-0 small">
                                {copySubjects && (
                                    <li>
                                        <strong>Staff Subjects:</strong> {preview.staff_subjects.to_copy} will be copied,{" "}
                                        {preview.staff_subjects.skipped} already exist and will be skipped (from {preview.staff_subjects.source} total).
                                    </li>
                                )}
                                {copyTimetable && (
                                    <li>
                                        <strong>Timetable Slots:</strong> {preview.timetable_slots.to_copy} will be copied,{" "}
                                        {preview.timetable_slots.skipped} already exist and will be skipped (from {preview.timetable_slots.source} total).
                                    </li>
                                )}
                            </ul>
                        </Alert>
                    )}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
