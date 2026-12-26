import { Head } from "@inertiajs/react";
import axios from "axios";
import { useState } from "react";
import { Badge, Button, Card, Col, Form, Row, Spinner } from "react-bootstrap";
import Select2 from "../../Components/Select2";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Index({ llmConfigured = false, modelName = "", subjects = [], campaigns = [] }) {
    const [task, setTask] = useState("lesson_plan");
    const [subjectName, setSubjectName] = useState("");
    const [unit, setUnit] = useState("I");
    const [bloom, setBloom] = useState("L3");
    const [topicHint, setTopicHint] = useState("");
    const [campaignId, setCampaignId] = useState("");
    const [loading, setLoading] = useState(false);
    const [output, setOutput] = useState("");
    const [mode, setMode] = useState("");

    const run = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await axios.post("/ai-copilot/generate", {
                task,
                subject_name: subjectName,
                unit,
                bloom_level: bloom,
                topic_hint: topicHint,
                campaign_id: campaignId ? Number(campaignId) : null,
            });
            setOutput(res.data?.output || "");
            setMode(res.data?.mode || "template");
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title="Pedagogical AI Copilot" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-cpu text-primary me-2"></i>
                        Pedagogical AI Copilot (BYOL)
                    </h4>
                    <div className="text-muted small">
                        Draft Lesson Plans, OBE Course Outcomes, and Student Feedback ATR summaries — works locally out of the box or connects to your own LLM API in Settings.
                    </div>
                </div>
                <Badge bg={llmConfigured ? "success" : "secondary"}>
                    {llmConfigured ? `BYOL Connected (${modelName})` : "Local Smart Template Mode"}
                </Badge>
            </div>

            <Row className="g-3">
                <Col lg={5}>
                    <Card>
                        <Card.Body>
                            <Form onSubmit={run}>
                                <Form.Group className="mb-3">
                                    <Form.Label className="small fw-semibold">Task</Form.Label>
                                    <Form.Select value={task} onChange={(e) => setTask(e.target.value)}>
                                        <option value="lesson_plan">Draft Lesson Plan Outline</option>
                                        <option value="course_outcomes">Suggest OBE Course Outcomes (CO1–CO5)</option>
                                        <option value="feedback_summary">Summarize Feedback &amp; Draft ATR</option>
                                    </Form.Select>
                                </Form.Group>

                                {task !== "feedback_summary" ? (
                                    <>
                                        <Form.Group className="mb-2">
                                            <Form.Label className="small fw-semibold">Subject</Form.Label>
                                            <Select2
                                                value={subjectName}
                                                onChange={(v) => setSubjectName(String(v ?? ""))}
                                                options={subjects.map((s) => ({ value: s.name, label: `${s.code} — ${s.name}` }))}
                                                placeholder="Select subject..."
                                                isClearable
                                            />
                                        </Form.Group>
                                        {task === "lesson_plan" && (
                                            <>
                                                <Row className="g-2 mb-2">
                                                    <Col xs={6}>
                                                        <Form.Label className="small fw-semibold">Unit</Form.Label>
                                                        <Form.Select value={unit} onChange={(e) => setUnit(e.target.value)}>
                                                            {["I", "II", "III", "IV", "V"].map((u) => <option key={u} value={u}>Unit {u}</option>)}
                                                        </Form.Select>
                                                    </Col>
                                                    <Col xs={6}>
                                                        <Form.Label className="small fw-semibold">Bloom Level</Form.Label>
                                                        <Form.Select value={bloom} onChange={(e) => setBloom(e.target.value)}>
                                                            {["L1", "L2", "L3", "L4", "L5", "L6"].map((l) => <option key={l} value={l}>{l}</option>)}
                                                        </Form.Select>
                                                    </Col>
                                                </Row>
                                                <Form.Group className="mb-3">
                                                    <Form.Label className="small fw-semibold">Topic Hint (optional)</Form.Label>
                                                    <Form.Control value={topicHint} onChange={(e) => setTopicHint(e.target.value)} placeholder="e.g. Binary Search Trees" />
                                                </Form.Group>
                                            </>
                                        )}
                                    </>
                                ) : (
                                    <Form.Group className="mb-3">
                                        <Form.Label className="small fw-semibold">Feedback Campaign</Form.Label>
                                        <Select2
                                            value={campaignId}
                                            onChange={(v) => setCampaignId(String(v ?? ""))}
                                            options={campaigns.map((c) => ({ value: String(c.id), label: `${c.title} (${c.responses_count} resp.)` }))}
                                            placeholder="Select campaign..."
                                        />
                                    </Form.Group>
                                )}

                                <Button type="submit" variant="primary" className="w-100" disabled={loading}>
                                    {loading ? <Spinner size="sm" /> : <><i className="bi bi-magic me-1"></i>Generate Draft</>}
                                </Button>
                            </Form>
                        </Card.Body>
                    </Card>
                </Col>
                <Col lg={7}>
                    <Card className="h-100">
                        <Card.Header className="bg-white d-flex justify-content-between align-items-center">
                            <span className="fw-semibold small">Generated Output</span>
                            {mode && <Badge bg="light" text="dark" className="border text-uppercase">{mode}</Badge>}
                        </Card.Header>
                        <Card.Body>
                            {output ? (
                                <pre className="bg-light p-3 rounded border mb-0 small" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>
                                    {output}
                                </pre>
                            ) : (
                                <div className="text-muted small text-center py-5">Choose a task and click <strong>Generate Draft</strong>.</div>
                            )}
                        </Card.Body>
                    </Card>
                </Col>
            </Row>
        </AuthenticatedLayout>
    );
}
