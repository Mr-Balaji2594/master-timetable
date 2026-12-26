import { Head, Link } from "@inertiajs/react";
import axios from "axios";
import { useState } from "react";
import { Badge, Button, Card, Form, InputGroup, Spinner, Table } from "react-bootstrap";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Index({ suggestions = [] }) {
    const [q, setQ] = useState("");
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);

    const runQuery = async (text) => {
        const query = (text ?? q).trim();
        if (!query) return;
        setQ(query);
        setLoading(true);
        try {
            const res = await axios.get(`/ask-campus/query?q=${encodeURIComponent(query)}`);
            setResult(res.data);
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title="Ask Your Campus" />

            <div className="mb-3">
                <h4 className="mb-0 fw-bold">
                    <i className="bi bi-stars text-primary me-2"></i>
                    Ask Your Campus (Conversational ERP)
                </h4>
                <div className="text-muted small">
                    Ask plain-language questions about free faculty, rooms, workload, leaves, FDPs, research grants, lesson plans, and exams — safely scoped to your role.
                </div>
            </div>

            <Card className="mb-3 border-0 shadow-sm">
                <Card.Body>
                    <Form
                        onSubmit={(e) => {
                            e.preventDefault();
                            runQuery();
                        }}
                    >
                        <InputGroup>
                            <Form.Control
                                size="lg"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder="e.g. Who is free on Day 2 Period 3?"
                            />
                            <Button type="submit" variant="primary" disabled={loading || !q.trim()}>
                                {loading ? <Spinner size="sm" /> : <><i className="bi bi-search me-1"></i>Ask</>}
                            </Button>
                        </InputGroup>
                    </Form>
                    <div className="d-flex flex-wrap gap-2 mt-3">
                        {suggestions.map((s) => (
                            <Button key={s} size="sm" variant="outline-secondary" className="rounded-pill" onClick={() => runQuery(s)}>
                                {s}
                            </Button>
                        ))}
                    </div>
                </Card.Body>
            </Card>

            {result && (
                <Card>
                    <Card.Header className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <div>
                            <div className="fw-bold">{result.title}</div>
                            <div className="text-muted small">{result.summary}</div>
                        </div>
                        {result.link && (
                            <Link href={result.link} className="btn btn-sm btn-outline-primary">
                                Open Full Module <i className="bi bi-arrow-right ms-1"></i>
                            </Link>
                        )}
                    </Card.Header>
                    {result.rows?.length > 0 && (
                        <Card.Body className="p-0">
                            <div className="table-responsive">
                                <Table hover size="sm" className="align-middle mb-0">
                                    <thead className="table-light">
                                        <tr>
                                            {result.columns.map((c) => <th key={c}>{c}</th>)}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {result.rows.map((r, i) => (
                                            <tr key={i}>
                                                {r.map((cell, ci) => (
                                                    <td key={ci} className="small">
                                                        {ci === r.length - 1 && result.columns.length > 2 && ["Available", "verified"].includes(String(cell))
                                                            ? <Badge bg="success">{String(cell)}</Badge>
                                                            : String(cell)}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            </div>
                        </Card.Body>
                    )}
                </Card>
            )}
        </AuthenticatedLayout>
    );
}
