import { Head, router, useForm, usePage } from "@inertiajs/react";
import { useEffect, useMemo, useState } from "react";
import {
    Badge,
    Button,
    Card,
    Col,
    Form,
    Modal,
    Nav,
    ProgressBar,
    Row,
    Table,
} from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import { showConfirm } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const BLOOM_OPTIONS = [
    { value: "L1", label: "L1 — Remember" },
    { value: "L2", label: "L2 — Understand" },
    { value: "L3", label: "L3 — Apply" },
    { value: "L4", label: "L4 — Analyze" },
    { value: "L5", label: "L5 — Evaluate" },
    { value: "L6", label: "L6 — Create" },
];

const LEVEL_STYLES = {
    0: { bg: "#f8fafc", color: "#94a3b8", text: "—" },
    1: { bg: "#dbeafe", color: "#1d4ed8", text: "1" },
    2: { bg: "#fef3c7", color: "#b45309", text: "2" },
    3: { bg: "#dcfce7", color: "#15803d", text: "3" },
};

export default function Index({
    tab = "matrix",
    subjects = [],
    selectedSubject = null,
    cos = [],
    posForSubject = [],
    mappings = {},
    coverage = [],
    bloomSummary = {},
    allPos = [],
    departments = [],
    departmentId = "",
    canManageGlobalPos = false,
    canManageAnyPo = false,
}) {
    const { flash } = usePage().props;
    const [activeTab, setActiveTab] = useState(tab || "matrix");
    const [matrixDraft, setMatrixDraft] = useState(mappings || {});
    const [dirtyMatrix, setDirtyMatrix] = useState(false);
    const [savingMatrix, setSavingMatrix] = useState(false);

    const [showPoModal, setShowPoModal] = useState(false);
    const [editingPo, setEditingPo] = useState(null);
    const [showCoModal, setShowCoModal] = useState(false);
    const [editingCo, setEditingCo] = useState(null);

    useEffect(() => {
        setMatrixDraft(mappings || {});
        setDirtyMatrix(false);
    }, [mappings, selectedSubject?.id]);

    const navigate = (next) => {
        const nextTab = next.tab ?? activeTab;
        setActiveTab(nextTab);
        router.get(
            "/obe-mapping",
            {
                tab: nextTab,
                subject_id: next.subject_id ?? selectedSubject?.id ?? "",
                department_id: next.department_id ?? departmentId ?? "",
            },
            { preserveState: true, replace: true },
        );
    };

    const poForm = useForm({
        department_id: canManageGlobalPos ? "" : String(departments[0]?.id || ""),
        outcome_type: "PO",
        code: "",
        statement: "",
        sort_order: "0",
    });

    const coForm = useForm({
        subject_id: selectedSubject ? String(selectedSubject.id) : "",
        code: "",
        statement: "",
        bloom_level: "L2",
        sort_order: "0",
    });

    const cycleCell = (coId, poId) => {
        const key = `${coId}_${poId}`;
        const cur = Number(matrixDraft[key] || 0);
        const next = cur >= 3 ? 0 : cur + 1;
        setMatrixDraft((prev) => {
            const copy = { ...prev };
            if (next === 0) {
                delete copy[key];
            } else {
                copy[key] = next;
            }
            return copy;
        });
        setDirtyMatrix(true);
    };

    const saveMatrix = () => {
        if (!selectedSubject) return;
        setSavingMatrix(true);
        const cells = [];
        cos.forEach((co) => {
            posForSubject.forEach((po) => {
                cells.push({
                    course_outcome_id: co.id,
                    program_outcome_id: po.id,
                    level: Number(matrixDraft[`${co.id}_${po.id}`] || 0),
                });
            });
        });

        router.post(
            "/obe-mapping/matrix",
            { subject_id: selectedSubject.id, cells },
            {
                preserveScroll: true,
                onSuccess: () => setDirtyMatrix(false),
                onFinish: () => setSavingMatrix(false),
            },
        );
    };

    const colAverages = useMemo(() => {
        const avgs = {};
        posForSubject.forEach((po) => {
            let sum = 0;
            let count = 0;
            cos.forEach((co) => {
                const v = Number(matrixDraft[`${co.id}_${po.id}`] || 0);
                if (v > 0) {
                    sum += v;
                    count++;
                }
            });
            avgs[po.id] = count > 0 ? (sum / count).toFixed(2) : "—";
        });
        return avgs;
    }, [cos, posForSubject, matrixDraft]);

    const openAddPo = () => {
        setEditingPo(null);
        poForm.clearErrors();
        poForm.setData({
            department_id: canManageGlobalPos ? "" : String(departments[0]?.id || ""),
            outcome_type: canManageGlobalPos ? "PO" : "PSO",
            code: "",
            statement: "",
            sort_order: String(allPos.length + 1),
        });
        setShowPoModal(true);
    };

    const openEditPo = (po) => {
        setEditingPo(po);
        poForm.clearErrors();
        poForm.setData({
            department_id: po.department_id ? String(po.department_id) : "",
            outcome_type: po.outcome_type,
            code: po.code,
            statement: po.statement,
            sort_order: String(po.sort_order || 0),
        });
        setShowPoModal(true);
    };

    const submitPo = (e) => {
        e.preventDefault();
        if (editingPo) {
            poForm.put(`/obe-mapping/pos/${editingPo.id}`, {
                preserveScroll: true,
                onSuccess: () => setShowPoModal(false),
            });
        } else {
            poForm.post("/obe-mapping/pos", {
                preserveScroll: true,
                onSuccess: () => setShowPoModal(false),
            });
        }
    };

    const deletePo = (po) => {
        showConfirm(`Delete ${po.code}?`, "All CO mappings linked to this outcome will also be removed.").then((r) => {
            if (r.isConfirmed) {
                router.delete(`/obe-mapping/pos/${po.id}`, { preserveScroll: true });
            }
        });
    };

    const openAddCo = () => {
        if (!selectedSubject) return;
        setEditingCo(null);
        coForm.clearErrors();
        coForm.setData({
            subject_id: String(selectedSubject.id),
            code: `CO${cos.length + 1}`,
            statement: "",
            bloom_level: "L2",
            sort_order: String(cos.length + 1),
        });
        setShowCoModal(true);
    };

    const openEditCo = (co) => {
        setEditingCo(co);
        coForm.clearErrors();
        coForm.setData({
            subject_id: String(co.subject_id),
            code: co.code,
            statement: co.statement,
            bloom_level: co.bloom_level,
            sort_order: String(co.sort_order || 0),
        });
        setShowCoModal(true);
    };

    const submitCo = (e) => {
        e.preventDefault();
        if (editingCo) {
            coForm.put(`/obe-mapping/cos/${editingCo.id}`, {
                preserveScroll: true,
                onSuccess: () => setShowCoModal(false),
            });
        } else {
            coForm.post("/obe-mapping/cos", {
                preserveScroll: true,
                onSuccess: () => setShowCoModal(false),
            });
        }
    };

    const deleteCo = (co) => {
        showConfirm(`Delete ${co.code}?`, "This will remove its PO/PSO correlation values.").then((r) => {
            if (r.isConfirmed) {
                router.delete(`/obe-mapping/cos/${co.id}`, { preserveScroll: true });
            }
        });
    };

    const coveredCount = coverage.filter((c) => c.covered).length;
    const coveragePct = coverage.length > 0 ? Math.round((coveredCount / coverage.length) * 100) : 0;

    return (
        <AuthenticatedLayout>
            <Head title="OBE & CO-PO Mapping" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-grid-3x3-gap text-primary me-2"></i>
                        OBE &amp; CO–PO Mapping
                    </h4>
                    <div className="text-muted small">
                        NEP 2020 &amp; NAAC Criteria 1–2 — define Course Outcomes (CO), Program Outcomes (PO/PSO), 1–3 correlation matrix, and track lesson-plan CO coverage.
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2 align-items-center">
                    {selectedSubject && activeTab !== "pos" && (
                        <a
                            href={`/obe-mapping/export?subject_id=${encodeURIComponent(selectedSubject.id)}`}
                            className="btn btn-sm btn-outline-success"
                        >
                            <i className="bi bi-download me-1"></i>Export Matrix CSV
                        </a>
                    )}
                    {activeTab === "pos" && canManageAnyPo && (
                        <>
                            {canManageGlobalPos && (
                                <Button
                                    size="sm"
                                    variant="outline-secondary"
                                    onClick={() => router.post("/obe-mapping/pos/seed-defaults", {}, { preserveScroll: true })}
                                >
                                    <i className="bi bi-magic me-1"></i>Seed PO1–PO5
                                </Button>
                            )}
                            <Button size="sm" variant="primary" onClick={openAddPo}>
                                <i className="bi bi-plus-lg me-1"></i>Add PO / PSO
                            </Button>
                        </>
                    )}
                    {activeTab === "matrix" && selectedSubject && (
                        <Button size="sm" variant="primary" onClick={openAddCo}>
                            <i className="bi bi-plus-lg me-1"></i>Add CO
                        </Button>
                    )}
                </div>
            </div>

            <Card>
                <Card.Header className="bg-white border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <Nav variant="pills" activeKey={activeTab} onSelect={(k) => navigate({ tab: k || "matrix" })}>
                        <Nav.Item>
                            <Nav.Link eventKey="matrix" className="py-1 px-3 small fw-semibold">
                                <i className="bi bi-table me-1"></i>CO–PO Matrix
                            </Nav.Link>
                        </Nav.Item>
                        <Nav.Item>
                            <Nav.Link eventKey="coverage" className="py-1 px-3 small fw-semibold">
                                <i className="bi bi-bar-chart-line me-1"></i>Lesson Plan Coverage
                            </Nav.Link>
                        </Nav.Item>
                        <Nav.Item>
                            <Nav.Link eventKey="pos" className="py-1 px-3 small fw-semibold">
                                <i className="bi bi-bullseye me-1"></i>POs &amp; PSOs ({allPos.length})
                            </Nav.Link>
                        </Nav.Item>
                    </Nav>

                    {activeTab !== "pos" && subjects.length > 0 && (
                        <div style={{ minWidth: 260, maxWidth: 380 }} className="flex-grow-1 flex-md-grow-0">
                            <Select2
                                value={selectedSubject ? String(selectedSubject.id) : ""}
                                onChange={(v) => navigate({ subject_id: v || "" })}
                                options={subjects.map((s) => ({
                                    value: String(s.id),
                                    label: `${s.code} — ${s.name}`,
                                }))}
                                placeholder="Select subject..."
                            />
                        </div>
                    )}
                    {activeTab === "pos" && canManageGlobalPos && (
                        <div style={{ minWidth: 220 }}>
                            <Select2
                                value={departmentId || ""}
                                onChange={(v) => navigate({ department_id: v || "" })}
                                options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
                                placeholder="All Departments"
                                isClearable
                            />
                        </div>
                    )}
                </Card.Header>

                <Card.Body>
                    {activeTab === "matrix" && (
                        <>
                            {!selectedSubject ? (
                                <div className="text-center text-muted py-5">
                                    No subjects available in your scope yet.
                                </div>
                            ) : (
                                <>
                                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                                        <div>
                                            <span className="fw-bold">{selectedSubject.code}</span> — {selectedSubject.name}{" "}
                                            <Badge bg="light" text="dark" className="border ms-1">{selectedSubject.department_name}</Badge>
                                        </div>
                                        <div className="d-flex flex-wrap align-items-center gap-2 small">
                                            <span className="badge" style={{ background: "#dbeafe", color: "#1d4ed8" }}>1 = Low</span>
                                            <span className="badge" style={{ background: "#fef3c7", color: "#b45309" }}>2 = Medium</span>
                                            <span className="badge" style={{ background: "#dcfce7", color: "#15803d" }}>3 = High</span>
                                            {dirtyMatrix && (
                                                <Button size="sm" variant="success" onClick={saveMatrix} disabled={savingMatrix}>
                                                    <i className="bi bi-check2-circle me-1"></i>
                                                    {savingMatrix ? "Saving..." : "Save Matrix"}
                                                </Button>
                                            )}
                                        </div>
                                    </div>

                                    {cos.length === 0 ? (
                                        <div className="text-center py-5 border rounded bg-light-subtle">
                                            <div className="text-muted mb-2">No Course Outcomes (COs) defined for {selectedSubject.code} yet.</div>
                                            <Button size="sm" variant="primary" onClick={openAddCo}>
                                                <i className="bi bi-plus-lg me-1"></i>Add First CO (CO1)
                                            </Button>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="table-responsive">
                                                <Table bordered hover size="sm" className="align-middle mb-0">
                                                    <thead className="table-light">
                                                        <tr>
                                                            <th style={{ minWidth: 80 }}>CO</th>
                                                            <th style={{ minWidth: 64 }}>Bloom</th>
                                                            <th style={{ minWidth: 240 }}>Outcome Statement</th>
                                                            {posForSubject.map((po) => (
                                                                <th
                                                                    key={po.id}
                                                                    className="text-center"
                                                                    style={{ minWidth: 56 }}
                                                                    title={po.statement}
                                                                >
                                                                    <div>{po.code}</div>
                                                                </th>
                                                            ))}
                                                            <th style={{ width: 88 }} className="text-center">Actions</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {cos.map((co) => (
                                                            <tr key={co.id}>
                                                                <td className="fw-bold">{co.code}</td>
                                                                <td>
                                                                    <Badge bg="secondary-subtle" text="secondary-emphasis">
                                                                        {co.bloom_level}
                                                                    </Badge>
                                                                </td>
                                                                <td className="small">{co.statement}</td>
                                                                {posForSubject.map((po) => {
                                                                    const val = Number(matrixDraft[`${co.id}_${po.id}`] || 0);
                                                                    const st = LEVEL_STYLES[val] || LEVEL_STYLES[0];
                                                                    return (
                                                                        <td
                                                                            key={po.id}
                                                                            className="p-1 text-center"
                                                                            style={{ cursor: "pointer" }}
                                                                            onClick={() => cycleCell(co.id, po.id)}
                                                                            title="Click to cycle: — → 1 → 2 → 3"
                                                                        >
                                                                            <div
                                                                                className="fw-bold rounded py-1 user-select-none"
                                                                                style={{
                                                                                    background: st.bg,
                                                                                    color: st.color,
                                                                                    minWidth: 36,
                                                                                }}
                                                                            >
                                                                                {st.text}
                                                                            </div>
                                                                        </td>
                                                                    );
                                                                })}
                                                                <td className="text-center">
                                                                    <div className="d-inline-flex gap-1">
                                                                        <Button size="sm" variant="outline-primary" className="py-0 px-1" onClick={() => openEditCo(co)}>
                                                                            <i className="bi bi-pencil"></i>
                                                                        </Button>
                                                                        <Button size="sm" variant="outline-danger" className="py-0 px-1" onClick={() => deleteCo(co)}>
                                                                            <i className="bi bi-trash"></i>
                                                                        </Button>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                    {posForSubject.length > 0 && (
                                                        <tfoot>
                                                            <tr className="table-light fw-bold">
                                                                <td colSpan={3} className="text-end small">Correlation Average</td>
                                                                {posForSubject.map((po) => (
                                                                    <td key={po.id} className="text-center small text-primary">
                                                                        {colAverages[po.id]}
                                                                    </td>
                                                                ))}
                                                                <td></td>
                                                            </tr>
                                                        </tfoot>
                                                    )}
                                                </Table>
                                            </div>
                                            {posForSubject.length === 0 && (
                                                <div className="alert alert-info small mt-3 mb-0">
                                                    No POs or PSOs defined yet. Switch to the <strong>POs &amp; PSOs</strong> tab to add outcomes (or click <strong>Seed PO1–PO5</strong>).
                                                </div>
                                            )}
                                            <div className="text-muted small mt-2">
                                                Tip: Click any matrix cell to cycle correlation level (<code>— → 1 → 2 → 3 → —</code>), then click <strong>Save Matrix</strong>.
                                            </div>
                                        </>
                                    )}
                                </>
                            )}
                        </>
                    )}

                    {activeTab === "coverage" && (
                        <>
                            {!selectedSubject ? (
                                <div className="text-center text-muted py-5">Select a subject to inspect CO coverage.</div>
                            ) : (
                                <>
                                    <Row className="g-3 mb-3">
                                        <Col md={6}>
                                            <Card className="border border-light-subtle h-100">
                                                <Card.Body className="py-2 px-3">
                                                    <div className="d-flex justify-content-between align-items-center mb-1">
                                                        <span className="small text-muted">CO Coverage ({selectedSubject.code})</span>
                                                        <span className="fw-bold text-primary">{coveragePct}%</span>
                                                    </div>
                                                    <ProgressBar
                                                        now={coveragePct}
                                                        variant={coveragePct >= 80 ? "success" : coveragePct >= 50 ? "warning" : "danger"}
                                                        style={{ height: 10 }}
                                                    />
                                                    <div className="text-muted small mt-1">
                                                        {coveredCount} of {coverage.length} Course Outcome(s) mapped in Lesson Plans (active semester).
                                                    </div>
                                                </Card.Body>
                                            </Card>
                                        </Col>
                                        <Col md={6}>
                                            <Card className="border border-light-subtle h-100">
                                                <Card.Body className="py-2 px-3">
                                                    <div className="small text-muted mb-1">Hours by Bloom&apos;s Level</div>
                                                    <div className="d-flex flex-wrap gap-2">
                                                        {BLOOM_OPTIONS.map((b) => (
                                                            <Badge key={b.value} bg="light" text="dark" className="border px-2 py-1">
                                                                {b.value}: <span className="text-primary">{bloomSummary[b.value] || 0}h</span>
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                </Card.Body>
                                            </Card>
                                        </Col>
                                    </Row>

                                    <div className="table-responsive">
                                        <Table bordered hover size="sm" className="align-middle mb-0">
                                            <thead className="table-light">
                                                <tr>
                                                    <th>CO</th>
                                                    <th>Bloom</th>
                                                    <th>Statement</th>
                                                    <th className="text-center">Topics</th>
                                                    <th className="text-center">Approved Hrs</th>
                                                    <th className="text-center">Pending Hrs</th>
                                                    <th className="text-center">Status</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {coverage.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={7} className="text-center text-muted py-4">
                                                            No Course Outcomes defined for {selectedSubject.code} yet.
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    coverage.map((c) => (
                                                        <tr key={c.co_id}>
                                                            <td className="fw-bold">{c.code}</td>
                                                            <td><Badge bg="secondary-subtle" text="secondary-emphasis">{c.bloom_level}</Badge></td>
                                                            <td className="small">{c.statement}</td>
                                                            <td className="text-center">{c.topics}</td>
                                                            <td className="text-center text-success fw-semibold">{c.approved_hours}</td>
                                                            <td className="text-center text-warning-emphasis">{c.pending_hours}</td>
                                                            <td className="text-center">
                                                                {c.covered ? (
                                                                    <Badge bg="success">Covered</Badge>
                                                                ) : (
                                                                    <Badge bg="danger-subtle" text="danger">Not Covered</Badge>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </Table>
                                    </div>
                                </>
                            )}
                        </>
                    )}

                    {activeTab === "pos" && (
                        <div className="table-responsive">
                            <Table bordered hover size="sm" className="align-middle mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th style={{ width: 90 }}>Code</th>
                                        <th style={{ width: 80 }}>Type</th>
                                        <th style={{ width: 200 }}>Scope</th>
                                        <th>Outcome Statement</th>
                                        <th style={{ width: 90 }} className="text-center">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {allPos.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="text-center text-muted py-4">
                                                No Program Outcomes defined yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        allPos.map((po) => (
                                            <tr key={po.id}>
                                                <td className="fw-bold">{po.code}</td>
                                                <td>
                                                    <Badge bg={po.outcome_type === "PSO" ? "info-subtle" : "primary-subtle"} text={po.outcome_type === "PSO" ? "info-emphasis" : "primary-emphasis"}>
                                                        {po.outcome_type}
                                                    </Badge>
                                                </td>
                                                <td className="small">{po.department_name}</td>
                                                <td className="small">{po.statement}</td>
                                                <td className="text-center">
                                                    {po.can_manage ? (
                                                        <div className="d-inline-flex gap-1">
                                                            <Button size="sm" variant="outline-primary" className="py-0 px-1" onClick={() => openEditPo(po)}>
                                                                <i className="bi bi-pencil"></i>
                                                            </Button>
                                                            <Button size="sm" variant="outline-danger" className="py-0 px-1" onClick={() => deletePo(po)}>
                                                                <i className="bi bi-trash"></i>
                                                            </Button>
                                                        </div>
                                                    ) : (
                                                        <span className="text-muted small">Locked</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </Table>
                        </div>
                    )}
                </Card.Body>
            </Card>

            {/* PO / PSO Modal */}
            <Modal show={showPoModal} onHide={() => setShowPoModal(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">
                        {editingPo ? `Edit ${editingPo.code}` : "Add Program Outcome (PO / PSO)"}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitPo}>
                    <Modal.Body>
                        <Row className="g-2">
                            {!editingPo && (
                                <Col md={12}>
                                    <Form.Label className="small fw-semibold">Department Scope</Form.Label>
                                    <Form.Select
                                        value={poForm.data.department_id}
                                        onChange={(e) => poForm.setData("department_id", e.target.value)}
                                    >
                                        {canManageGlobalPos && <option value="">Institution-wide (Default PO)</option>}
                                        {departments.map((d) => (
                                            <option key={d.id} value={String(d.id)}>{d.name}</option>
                                        ))}
                                    </Form.Select>
                                </Col>
                            )}
                            <Col xs={6}>
                                <Form.Label className="small fw-semibold">Type *</Form.Label>
                                <Form.Select
                                    value={poForm.data.outcome_type}
                                    onChange={(e) => poForm.setData("outcome_type", e.target.value)}
                                >
                                    <option value="PO">PO</option>
                                    <option value="PSO">PSO</option>
                                </Form.Select>
                            </Col>
                            <Col xs={6}>
                                <Form.Label className="small fw-semibold">Code *</Form.Label>
                                <Form.Control
                                    required
                                    maxLength={15}
                                    value={poForm.data.code}
                                    onChange={(e) => poForm.setData("code", e.target.value)}
                                    placeholder="e.g. PO1 or PSO1"
                                />
                            </Col>
                            <Col md={12}>
                                <Form.Label className="small fw-semibold">Statement *</Form.Label>
                                <Form.Control
                                    as="textarea"
                                    rows={3}
                                    required
                                    maxLength={1000}
                                    value={poForm.data.statement}
                                    onChange={(e) => poForm.setData("statement", e.target.value)}
                                />
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowPoModal(false)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={poForm.processing}>
                            {poForm.processing ? "Saving..." : "Save"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            {/* CO Modal */}
            <Modal show={showCoModal} onHide={() => setShowCoModal(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">
                        {editingCo ? `Edit ${editingCo.code}` : `Add Course Outcome (${selectedSubject?.code || ""})`}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitCo}>
                    <Modal.Body>
                        <Row className="g-2">
                            <Col xs={6}>
                                <Form.Label className="small fw-semibold">CO Code *</Form.Label>
                                <Form.Control
                                    required
                                    maxLength={15}
                                    value={coForm.data.code}
                                    onChange={(e) => coForm.setData("code", e.target.value)}
                                    placeholder="CO1"
                                />
                            </Col>
                            <Col xs={6}>
                                <Form.Label className="small fw-semibold">Bloom&apos;s Level *</Form.Label>
                                <Form.Select
                                    value={coForm.data.bloom_level}
                                    onChange={(e) => coForm.setData("bloom_level", e.target.value)}
                                >
                                    {BLOOM_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value}>{o.label}</option>
                                    ))}
                                </Form.Select>
                            </Col>
                            <Col md={12}>
                                <Form.Label className="small fw-semibold">Statement *</Form.Label>
                                <Form.Control
                                    as="textarea"
                                    rows={3}
                                    required
                                    maxLength={1000}
                                    value={coForm.data.statement}
                                    onChange={(e) => coForm.setData("statement", e.target.value)}
                                    placeholder="Describe what students will be able to demonstrate..."
                                />
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowCoModal(false)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={coForm.processing}>
                            {coForm.processing ? "Saving..." : "Save"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
