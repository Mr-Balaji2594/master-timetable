import { Head, useForm, usePage } from "@inertiajs/react";
import { Alert, Button, Card, Container, Form } from "react-bootstrap";

const QUESTIONS = [
    { key: "q_knowledge", label: "Subject Knowledge & Clarity of Explanation" },
    { key: "q_punctuality", label: "Punctuality & Regularity in Taking Classes" },
    { key: "q_communication", label: "Communication & Classroom Engagement" },
    { key: "q_syllabus", label: "Syllabus Completion Pace & Coverage" },
    { key: "q_mentoring", label: "Doubt Clearing, Practical Examples & Mentoring" },
];

export default function FeedbackForm({ institution = "College", campaign = {} }) {
    const { flash } = usePage().props;
    const form = useForm({
        q_knowledge: 0,
        q_punctuality: 0,
        q_communication: 0,
        q_syllabus: 0,
        q_mentoring: 0,
        comment: "",
    });

    const allRated = QUESTIONS.every((q) => Number(form.data[q.key]) >= 1);

    const submit = (e) => {
        e.preventDefault();
        if (!allRated) return;
        form.post(`/feedback/${campaign.token}`);
    };

    const successMsg = flash?.success?.message || (typeof flash?.success === "string" ? flash.success : null);
    const errorMsg = flash?.error?.message || (typeof flash?.error === "string" ? flash.error : null);

    return (
        <div className="min-vh-100 bg-light py-4">
            <Head title={`Student Feedback — ${campaign.subject_name || ""}`} />
            <Container style={{ maxWidth: 640 }}>
                <Card className="shadow-sm border-0 rounded-4 overflow-hidden">
                    <div className="bg-primary text-white p-4 text-center">
                        <div className="small text-white-50 text-uppercase fw-semibold">{institution}</div>
                        <h4 className="fw-bold mb-1 mt-1">{campaign.title || "Anonymous Course Feedback"}</h4>
                        <div className="small">
                            {campaign.subject_name} • {campaign.class_name}
                        </div>
                        <div className="small text-white-50 mt-1">
                            Faculty: <strong className="text-white">{campaign.faculty_name}</strong> ({campaign.semester} Semester)
                        </div>
                    </div>

                    <Card.Body className="p-3 p-sm-4">
                        {successMsg ? (
                            <div className="text-center py-4">
                                <i className="bi bi-check-circle-fill text-success" style={{ fontSize: "3rem" }}></i>
                                <h5 className="fw-bold mt-3">{successMsg}</h5>
                                <div className="text-muted small">
                                    Your response is strictly anonymous and helps improve teaching quality. You may close this page.
                                </div>
                            </div>
                        ) : !campaign.is_open ? (
                            <Alert variant="warning" className="text-center mb-0">
                                {campaign.closed_reason || "This feedback form is closed."}
                            </Alert>
                        ) : (
                            <Form onSubmit={submit}>
                                {errorMsg && <Alert variant="danger" className="small">{errorMsg}</Alert>}
                                <div className="alert alert-info small py-2 mb-3">
                                    <i className="bi bi-shield-check me-1"></i>
                                    Your identity is <strong>never</strong> collected or stored. Rate each statement from 1 (Poor) to 5 (Excellent).
                                </div>

                                {QUESTIONS.map((q, idx) => (
                                    <div key={q.key} className="mb-3 pb-3 border-bottom">
                                        <div className="fw-semibold small mb-2">
                                            {idx + 1}. {q.label} *
                                        </div>
                                        <div className="d-flex gap-2 justify-content-between" style={{ maxWidth: 320 }}>
                                            {[1, 2, 3, 4, 5].map((score) => {
                                                const active = Number(form.data[q.key]) === score;
                                                return (
                                                    <Button
                                                        key={score}
                                                        type="button"
                                                        variant={active ? "primary" : "outline-secondary"}
                                                        className="rounded-circle fw-bold d-inline-flex align-items-center justify-content-center"
                                                        style={{ width: 44, height: 44 }}
                                                        onClick={() => form.setData(q.key, score)}
                                                    >
                                                        {score}
                                                    </Button>
                                                );
                                            })}
                                        </div>
                                        <div className="d-flex justify-content-between text-muted mt-1" style={{ maxWidth: 320, fontSize: "0.68rem" }}>
                                            <span>Poor</span>
                                            <span>Average</span>
                                            <span>Excellent</span>
                                        </div>
                                    </div>
                                ))}

                                <Form.Group className="mb-3">
                                    <Form.Label className="fw-semibold small">Suggestions / Comments (optional)</Form.Label>
                                    <Form.Control
                                        as="textarea"
                                        rows={3}
                                        maxLength={600}
                                        value={form.data.comment}
                                        onChange={(e) => form.setData("comment", e.target.value)}
                                        placeholder="Share constructive feedback (do not include your name)..."
                                    />
                                </Form.Group>

                                <Button
                                    type="submit"
                                    variant="primary"
                                    className="w-100 py-2 fw-semibold"
                                    disabled={!allRated || form.processing}
                                >
                                    {form.processing ? "Submitting..." : allRated ? "Submit Anonymous Feedback" : "Please Rate All 5 Questions"}
                                </Button>
                            </Form>
                        )}
                    </Card.Body>
                </Card>
            </Container>
        </div>
    );
}
