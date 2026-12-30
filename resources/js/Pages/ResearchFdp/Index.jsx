import { Head, router, useForm, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import {
    Badge,
    Button,
    Card,
    Col,
    Form,
    Modal,
    Nav,
    Row,
} from "react-bootstrap";
import DataTable from "../../Components/DataTable";
import FlashAlert from "../../Components/FlashAlert";
import Select2 from "../../Components/Select2";
import { showConfirm } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const FDP_TYPE_OPTIONS = [
    { value: "fdp", label: "FDP" },
    { value: "workshop", label: "Workshop" },
    { value: "seminar", label: "Seminar" },
    { value: "conference", label: "Conference" },
    { value: "refresher", label: "Refresher Course" },
    { value: "orientation", label: "Orientation Program" },
    { value: "mooc", label: "MOOC / NPTEL" },
];

const FDP_ROLE_OPTIONS = [
    { value: "participant", label: "Participant" },
    { value: "resource_person", label: "Resource Person" },
    { value: "organizer", label: "Organizer / Coordinator" },
    { value: "chair", label: "Session Chair" },
];

const RESEARCH_TYPE_OPTIONS = [
    { value: "journal", label: "Journal Article" },
    { value: "conference_paper", label: "Conference Paper" },
    { value: "book", label: "Book" },
    { value: "book_chapter", label: "Book Chapter" },
    { value: "patent", label: "Patent" },
    { value: "funded_project", label: "Funded Project" },
    { value: "consultancy", label: "Consultancy" },
];

const INDEXING_OPTIONS = [
    { value: "ugc_care", label: "UGC-CARE" },
    { value: "scopus", label: "Scopus" },
    { value: "web_of_science", label: "Web of Science" },
    { value: "abdc", label: "ABDC" },
    { value: "isbn", label: "ISBN" },
    { value: "peer_reviewed", label: "Peer Reviewed" },
    { value: "other", label: "Other" },
];

const AUTHOR_OPTIONS = [
    { value: "first_author", label: "First Author" },
    { value: "corresponding", label: "Corresponding Author" },
    { value: "co_author", label: "Co-Author" },
    { value: "pi", label: "Principal Investigator (PI)" },
    { value: "co_pi", label: "Co-PI" },
];

const labelOf = (options, val) =>
    options.find((o) => o.value === val)?.label || (val ? val.replace(/_/g, " ") : "—");

const statusBadge = (status) => {
    if (status === "verified") return <Badge bg="success">Verified</Badge>;
    if (status === "rejected") return <Badge bg="danger">Needs Revision</Badge>;
    return <Badge bg="warning" text="dark">Pending</Badge>;
};

const formatInr = (amt) => {
    const n = Number(amt || 0);
    return n > 0 ? `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "—";
};

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function Index({
    tab = "fdp",
    year = "all",
    departmentId = "",
    statusFilter = "",
    fdps = [],
    research = [],
    stats = {},
    departments = [],
    canFilterDept = false,
}) {
    const { settings, flash } = usePage().props;
    const [activeTab, setActiveTab] = useState(tab === "research" ? "research" : "fdp");
    const [showFdpModal, setShowFdpModal] = useState(false);
    const [editingFdp, setEditingFdp] = useState(null);
    const [showResearchModal, setShowResearchModal] = useState(false);
    const [editingResearch, setEditingResearch] = useState(null);
    const [reviewTarget, setReviewTarget] = useState(null);

    const currentYear = new Date().getFullYear();
    const yearOptions = [
        { value: "all", label: "All Years" },
        ...[0, 1, 2, 3, 4].map((offset) => {
            const y = String(currentYear - offset);
            return { value: y, label: y };
        }),
    ];

    const navigate = (next) => {
        const targetTab = next.tab ?? activeTab;
        setActiveTab(targetTab);
        router.get(
            "/research-fdp",
            {
                tab: targetTab,
                year: next.year ?? year,
                department_id: next.department_id ?? departmentId,
                status: next.status ?? statusFilter,
            },
            { preserveState: true, replace: true },
        );
    };

    const fdpForm = useForm({
        event_type: "fdp",
        role_type: "participant",
        title: "",
        organizer: "",
        mode: "offline",
        start_date: todayStr(),
        end_date: todayStr(),
        financial_support_amount: "",
        funding_source: "",
        certificate: null,
    });

    const researchForm = useForm({
        record_type: "journal",
        title: "",
        publication_name: "",
        indexing: "ugc_care",
        issn_isbn_doi: "",
        publication_date: todayStr(),
        volume_issue_pages: "",
        author_position: "first_author",
        grant_amount: "",
        url: "",
        document: null,
    });

    const reviewForm = useForm({
        status: "verified",
        review_remarks: "",
    });

    const openAddFdp = () => {
        setEditingFdp(null);
        fdpForm.reset();
        fdpForm.clearErrors();
        setShowFdpModal(true);
    };

    const openEditFdp = (item) => {
        setEditingFdp(item);
        fdpForm.clearErrors();
        fdpForm.setData({
            event_type: item.event_type || "fdp",
            role_type: item.role_type || "participant",
            title: item.title || "",
            organizer: item.organizer || "",
            mode: item.mode || "offline",
            start_date: item.start_date || todayStr(),
            end_date: item.end_date || todayStr(),
            financial_support_amount: item.financial_support_amount > 0 ? String(item.financial_support_amount) : "",
            funding_source: item.funding_source || "",
            certificate: null,
        });
        setShowFdpModal(true);
    };

    const submitFdp = (e) => {
        e.preventDefault();
        if (editingFdp) {
            fdpForm.transform((data) => ({ ...data, _method: "put" }));
            fdpForm.post(`/research-fdp/fdps/${editingFdp.id}`, {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setShowFdpModal(false);
                    fdpForm.reset();
                },
            });
        } else {
            fdpForm.transform((data) => data);
            fdpForm.post("/research-fdp/fdps", {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setShowFdpModal(false);
                    fdpForm.reset();
                },
            });
        }
    };

    const deleteFdp = (item) => {
        showConfirm("Delete FDP Entry?", `Remove "${item.title}" permanently?`).then((r) => {
            if (r.isConfirmed) {
                router.delete(`/research-fdp/fdps/${item.id}`, { preserveScroll: true });
            }
        });
    };

    const openAddResearch = () => {
        setEditingResearch(null);
        researchForm.reset();
        researchForm.clearErrors();
        setShowResearchModal(true);
    };

    const openEditResearch = (item) => {
        setEditingResearch(item);
        researchForm.clearErrors();
        researchForm.setData({
            record_type: item.record_type || "journal",
            title: item.title || "",
            publication_name: item.publication_name || "",
            indexing: item.indexing || "ugc_care",
            issn_isbn_doi: item.issn_isbn_doi || "",
            publication_date: item.publication_date || todayStr(),
            volume_issue_pages: item.volume_issue_pages || "",
            author_position: item.author_position || "first_author",
            grant_amount: item.grant_amount > 0 ? String(item.grant_amount) : "",
            url: item.url || "",
            document: null,
        });
        setShowResearchModal(true);
    };

    const submitResearch = (e) => {
        e.preventDefault();
        if (editingResearch) {
            researchForm.transform((data) => ({ ...data, _method: "put" }));
            researchForm.post(`/research-fdp/research/${editingResearch.id}`, {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setShowResearchModal(false);
                    researchForm.reset();
                },
            });
        } else {
            researchForm.transform((data) => data);
            researchForm.post("/research-fdp/research", {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setShowResearchModal(false);
                    researchForm.reset();
                },
            });
        }
    };

    const deleteResearch = (item) => {
        showConfirm("Delete Research Record?", `Remove "${item.title}" permanently?`).then((r) => {
            if (r.isConfirmed) {
                router.delete(`/research-fdp/research/${item.id}`, { preserveScroll: true });
            }
        });
    };

    const openReview = (kind, item) => {
        reviewForm.clearErrors();
        reviewForm.setData({
            status: "verified",
            review_remarks: item.review_remarks || "",
        });
        setReviewTarget({ kind, item });
    };

    const submitReview = (e) => {
        e.preventDefault();
        if (!reviewTarget) return;
        const url =
            reviewTarget.kind === "fdp"
                ? `/research-fdp/fdps/${reviewTarget.item.id}/review`
                : `/research-fdp/research/${reviewTarget.item.id}/review`;
        reviewForm.post(url, {
            preserveScroll: true,
            onSuccess: () => setReviewTarget(null),
        });
    };

    const fdpColumns = useMemo(
        () => [
            {
                header: "Faculty",
                accessorKey: "employee_name",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.employee_name}</div>
                        <div className="text-muted small">
                            {row.original.emp_id} • {row.original.department_name}
                        </div>
                    </div>
                ),
            },
            {
                header: "Program / Title",
                accessorKey: "title",
                cell: ({ row }) => (
                    <div style={{ maxWidth: 280 }}>
                        <div className="fw-semibold">{row.original.title}</div>
                        <div className="text-muted small">
                            <Badge bg="light" text="dark" className="border me-1">
                                {labelOf(FDP_TYPE_OPTIONS, row.original.event_type)}
                            </Badge>
                            {labelOf(FDP_ROLE_OPTIONS, row.original.role_type)} • {row.original.mode}
                        </div>
                        <div className="text-muted small">{row.original.organizer}</div>
                    </div>
                ),
            },
            {
                header: "Dates",
                accessorKey: "start_date",
                cell: ({ row }) => (
                    <div className="text-nowrap small">
                        <div>{row.original.start_date}</div>
                        {row.original.end_date !== row.original.start_date && (
                            <div className="text-muted">to {row.original.end_date}</div>
                        )}
                        <Badge bg="info-subtle" text="info-emphasis" className="mt-1">
                            {row.original.duration_days} day(s)
                        </Badge>
                    </div>
                ),
            },
            {
                header: "Support",
                accessorKey: "financial_support_amount",
                cell: ({ row }) => (
                    <div className="small">
                        <div className="fw-semibold">{formatInr(row.original.financial_support_amount)}</div>
                        {row.original.funding_source && (
                            <div className="text-muted">{row.original.funding_source}</div>
                        )}
                    </div>
                ),
            },
            {
                header: "Certificate",
                id: "certificate",
                cell: ({ row }) =>
                    row.original.has_certificate ? (
                        <a
                            href={`/research-fdp/fdps/${row.original.id}/certificate`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-sm btn-outline-secondary text-nowrap"
                        >
                            <i className="bi bi-paperclip me-1"></i>View
                        </a>
                    ) : (
                        <span className="text-muted small">—</span>
                    ),
            },
            {
                header: "Status",
                accessorKey: "status",
                cell: ({ row }) => (
                    <div>
                        {statusBadge(row.original.status)}
                        {row.original.review_remarks && (
                            <div className="text-muted small mt-1" style={{ maxWidth: 160 }}>
                                {row.original.review_remarks}
                            </div>
                        )}
                    </div>
                ),
            },
            {
                header: "Actions",
                id: "actions",
                cell: ({ row }) => {
                    const item = row.original;
                    return (
                        <div className="d-flex flex-wrap gap-1">
                            {item.can_review && (
                                <Button
                                    size="sm"
                                    variant={item.status === "pending" ? "success" : "outline-success"}
                                    onClick={() => openReview("fdp", item)}
                                    title="Verify / Reject"
                                >
                                    <i className="bi bi-check2-circle"></i>
                                </Button>
                            )}
                            {item.can_edit && (
                                <Button size="sm" variant="outline-primary" onClick={() => openEditFdp(item)} title="Edit">
                                    <i className="bi bi-pencil"></i>
                                </Button>
                            )}
                            {item.can_delete && (
                                <Button size="sm" variant="outline-danger" onClick={() => deleteFdp(item)} title="Delete">
                                    <i className="bi bi-trash"></i>
                                </Button>
                            )}
                        </div>
                    );
                },
            },
        ],
        [],
    );

    const researchColumns = useMemo(
        () => [
            {
                header: "Faculty",
                accessorKey: "employee_name",
                cell: ({ row }) => (
                    <div>
                        <div className="fw-semibold">{row.original.employee_name}</div>
                        <div className="text-muted small">
                            {row.original.emp_id} • {row.original.department_name}
                        </div>
                    </div>
                ),
            },
            {
                header: "Title / Publication",
                accessorKey: "title",
                cell: ({ row }) => (
                    <div style={{ maxWidth: 300 }}>
                        <div className="fw-semibold">
                            {row.original.url ? (
                                <a href={row.original.url} target="_blank" rel="noreferrer" className="text-decoration-none">
                                    {row.original.title} <i className="bi bi-box-arrow-up-right small"></i>
                                </a>
                            ) : (
                                row.original.title
                            )}
                        </div>
                        <div className="text-muted small">
                            <Badge bg="light" text="dark" className="border me-1">
                                {labelOf(RESEARCH_TYPE_OPTIONS, row.original.record_type)}
                            </Badge>
                            {row.original.indexing && (
                                <Badge bg="primary-subtle" text="primary-emphasis">
                                    {labelOf(INDEXING_OPTIONS, row.original.indexing)}
                                </Badge>
                            )}
                        </div>
                        {row.original.publication_name && (
                            <div className="text-muted small">{row.original.publication_name}</div>
                        )}
                    </div>
                ),
            },
            {
                header: "Identifier / Date",
                accessorKey: "publication_date",
                cell: ({ row }) => (
                    <div className="small text-nowrap">
                        <div className="fw-semibold">{row.original.publication_date}</div>
                        {row.original.issn_isbn_doi && (
                            <div className="text-muted">{row.original.issn_isbn_doi}</div>
                        )}
                        {row.original.author_position && (
                            <div className="text-muted">{labelOf(AUTHOR_OPTIONS, row.original.author_position)}</div>
                        )}
                    </div>
                ),
            },
            {
                header: "Grant",
                accessorKey: "grant_amount",
                cell: ({ getValue }) => <span className="fw-semibold small">{formatInr(getValue())}</span>,
            },
            {
                header: "Proof",
                id: "document",
                cell: ({ row }) =>
                    row.original.has_document ? (
                        <a
                            href={`/research-fdp/research/${row.original.id}/document`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-sm btn-outline-secondary text-nowrap"
                        >
                            <i className="bi bi-paperclip me-1"></i>View
                        </a>
                    ) : (
                        <span className="text-muted small">—</span>
                    ),
            },
            {
                header: "Status",
                accessorKey: "status",
                cell: ({ row }) => (
                    <div>
                        {statusBadge(row.original.status)}
                        {row.original.review_remarks && (
                            <div className="text-muted small mt-1" style={{ maxWidth: 160 }}>
                                {row.original.review_remarks}
                            </div>
                        )}
                    </div>
                ),
            },
            {
                header: "Actions",
                id: "actions",
                cell: ({ row }) => {
                    const item = row.original;
                    return (
                        <div className="d-flex flex-wrap gap-1">
                            {item.can_review && (
                                <Button
                                    size="sm"
                                    variant={item.status === "pending" ? "success" : "outline-success"}
                                    onClick={() => openReview("research", item)}
                                    title="Verify / Reject"
                                >
                                    <i className="bi bi-check2-circle"></i>
                                </Button>
                            )}
                            {item.can_edit && (
                                <Button size="sm" variant="outline-primary" onClick={() => openEditResearch(item)} title="Edit">
                                    <i className="bi bi-pencil"></i>
                                </Button>
                            )}
                            {item.can_delete && (
                                <Button size="sm" variant="outline-danger" onClick={() => deleteResearch(item)} title="Delete">
                                    <i className="bi bi-trash"></i>
                                </Button>
                            )}
                        </div>
                    );
                },
            },
        ],
        [],
    );

    const exportHref = `/research-fdp/export?tab=${encodeURIComponent(activeTab)}&year=${encodeURIComponent(year)}&department_id=${encodeURIComponent(departmentId)}&status=${encodeURIComponent(statusFilter)}`;

    return (
        <AuthenticatedLayout>
            <Head title="FDP & Research Repository" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-journal-bookmark-fill text-primary me-2"></i>
                        FDP &amp; Research Repository
                    </h4>
                    <div className="text-muted small">
                        NAAC Criteria 3 &amp; 6 portfolio — faculty development programs, publications, patents, and grants with HOD/IQAC verification.
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    <a href={exportHref} className="btn btn-sm btn-outline-success">
                        <i className="bi bi-download me-1"></i>Export NAAC CSV
                    </a>
                    {activeTab === "fdp" ? (
                        <Button size="sm" variant="primary" onClick={openAddFdp}>
                            <i className="bi bi-plus-lg me-1"></i>Add FDP / Event
                        </Button>
                    ) : (
                        <Button size="sm" variant="primary" onClick={openAddResearch}>
                            <i className="bi bi-plus-lg me-1"></i>Add Research
                        </Button>
                    )}
                </div>
            </div>

            <Row className="g-2 g-md-3 mb-3">
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">FDPs / Events</div>
                            <div className="fs-4 fw-bold text-primary">
                                {stats.fdp_verified || 0}
                                <span className="fs-6 fw-normal text-muted"> / {stats.fdp_total || 0}</span>
                            </div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>Verified entries</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">Research Outputs</div>
                            <div className="fs-4 fw-bold text-success">
                                {stats.research_verified || 0}
                                <span className="fs-6 fw-normal text-muted"> / {stats.research_total || 0}</span>
                            </div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>Verified records</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">Support &amp; Grants</div>
                            <div className="fs-5 fw-bold text-info">
                                {formatInr(Number(stats.fdp_support || 0) + Number(stats.research_grants || 0))}
                            </div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>Verified funding</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} lg={3}>
                    <Card className="border border-light-subtle h-100">
                        <Card.Body className="py-2 px-3">
                            <div className="text-muted small">Pending Review</div>
                            <div className="fs-4 fw-bold text-warning-emphasis">{stats.pending_review || 0}</div>
                            <div className="text-muted" style={{ fontSize: "0.72rem" }}>Awaiting verification</div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Header className="bg-white border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <Nav variant="pills" activeKey={activeTab} onSelect={(k) => navigate({ tab: k || "fdp" })}>
                        <Nav.Item>
                            <Nav.Link eventKey="fdp" className="py-1 px-3 small fw-semibold">
                                <i className="bi bi-mortarboard me-1"></i>FDPs &amp; Workshops ({fdps.length})
                            </Nav.Link>
                        </Nav.Item>
                        <Nav.Item>
                            <Nav.Link eventKey="research" className="py-1 px-3 small fw-semibold">
                                <i className="bi bi-file-earmark-text me-1"></i>Research &amp; Patents ({research.length})
                            </Nav.Link>
                        </Nav.Item>
                    </Nav>

                    <div className="d-flex flex-wrap gap-2 align-items-center">
                        <Form.Select
                            size="sm"
                            style={{ width: 120 }}
                            value={year}
                            onChange={(e) => navigate({ year: e.target.value })}
                        >
                            {yearOptions.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                        </Form.Select>
                        <Form.Select
                            size="sm"
                            style={{ width: 140 }}
                            value={statusFilter}
                            onChange={(e) => navigate({ status: e.target.value })}
                        >
                            <option value="">All Status</option>
                            <option value="pending">Pending</option>
                            <option value="verified">Verified</option>
                            <option value="rejected">Needs Revision</option>
                        </Form.Select>
                        {canFilterDept && (
                            <div style={{ minWidth: 200 }}>
                                <Select2
                                    value={departmentId || ""}
                                    onChange={(v) => navigate({ department_id: v || "" })}
                                    options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
                                    placeholder="All Departments"
                                    isClearable
                                />
                            </div>
                        )}
                    </div>
                </Card.Header>
                <Card.Body>
                    {activeTab === "fdp" ? (
                        <DataTable
                            data={fdps}
                            columns={fdpColumns}
                            searchPlaceholder="Search FDP, organizer, faculty..."
                        />
                    ) : (
                        <DataTable
                            data={research}
                            columns={researchColumns}
                            searchPlaceholder="Search title, DOI, journal, faculty..."
                        />
                    )}
                </Card.Body>
            </Card>

            {/* FDP Add / Edit Modal */}
            <Modal show={showFdpModal} onHide={() => setShowFdpModal(false)} size="lg" centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">
                        {editingFdp ? "Edit FDP / Workshop Entry" : "Add FDP / Workshop / Seminar"}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitFdp}>
                    <Modal.Body>
                        <Row className="g-3">
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Event Type *</Form.Label>
                                <Form.Select
                                    value={fdpForm.data.event_type}
                                    onChange={(e) => fdpForm.setData("event_type", e.target.value)}
                                >
                                    {FDP_TYPE_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value}>{o.label}</option>
                                    ))}
                                </Form.Select>
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Role *</Form.Label>
                                <Form.Select
                                    value={fdpForm.data.role_type}
                                    onChange={(e) => fdpForm.setData("role_type", e.target.value)}
                                >
                                    {FDP_ROLE_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value}>{o.label}</option>
                                    ))}
                                </Form.Select>
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Mode *</Form.Label>
                                <Form.Select
                                    value={fdpForm.data.mode}
                                    onChange={(e) => fdpForm.setData("mode", e.target.value)}
                                >
                                    <option value="offline">Offline</option>
                                    <option value="online">Online</option>
                                    <option value="hybrid">Hybrid</option>
                                </Form.Select>
                            </Col>
                            <Col md={12}>
                                <Form.Label className="small fw-semibold">Program Title *</Form.Label>
                                <Form.Control
                                    required
                                    maxLength={255}
                                    value={fdpForm.data.title}
                                    onChange={(e) => fdpForm.setData("title", e.target.value)}
                                    isInvalid={Boolean(fdpForm.errors.title)}
                                    placeholder="e.g. One-Week National FDP on AI in Education"
                                />
                                <Form.Control.Feedback type="invalid">{fdpForm.errors.title}</Form.Control.Feedback>
                            </Col>
                            <Col md={12}>
                                <Form.Label className="small fw-semibold">Organizing Institution / Agency *</Form.Label>
                                <Form.Control
                                    required
                                    maxLength={200}
                                    value={fdpForm.data.organizer}
                                    onChange={(e) => fdpForm.setData("organizer", e.target.value)}
                                    isInvalid={Boolean(fdpForm.errors.organizer)}
                                />
                                <Form.Control.Feedback type="invalid">{fdpForm.errors.organizer}</Form.Control.Feedback>
                            </Col>
                            <Col xs={6} md={3}>
                                <Form.Label className="small fw-semibold">Start Date *</Form.Label>
                                <Form.Control
                                    type="date"
                                    required
                                    value={fdpForm.data.start_date}
                                    onChange={(e) => fdpForm.setData("start_date", e.target.value)}
                                    isInvalid={Boolean(fdpForm.errors.start_date)}
                                />
                            </Col>
                            <Col xs={6} md={3}>
                                <Form.Label className="small fw-semibold">End Date *</Form.Label>
                                <Form.Control
                                    type="date"
                                    required
                                    value={fdpForm.data.end_date}
                                    onChange={(e) => fdpForm.setData("end_date", e.target.value)}
                                    isInvalid={Boolean(fdpForm.errors.end_date)}
                                />
                                <Form.Control.Feedback type="invalid">{fdpForm.errors.end_date}</Form.Control.Feedback>
                            </Col>
                            {settings?.field_fdp_financial_support_enabled !== false && (
                                <>
                                    <Col xs={6} md={3}>
                                        <Form.Label className="small fw-semibold">Financial Support (₹)</Form.Label>
                                        <Form.Control
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={fdpForm.data.financial_support_amount}
                                            onChange={(e) => fdpForm.setData("financial_support_amount", e.target.value)}
                                            placeholder="0"
                                        />
                                    </Col>
                                    <Col xs={6} md={3}>
                                        <Form.Label className="small fw-semibold">Funding Source</Form.Label>
                                        <Form.Control
                                            maxLength={120}
                                            value={fdpForm.data.funding_source}
                                            onChange={(e) => fdpForm.setData("funding_source", e.target.value)}
                                            placeholder="Management / UGC"
                                        />
                                    </Col>
                                </>
                            )}
                            {settings?.field_fdp_certificate_enabled !== false && (
                                <Col md={12}>
                                    <Form.Label className="small fw-semibold">
                                        Certificate (PDF / JPG / PNG / DOCX, max 5 MB)
                                    </Form.Label>
                                    <Form.Control
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                                        onChange={(e) => fdpForm.setData("certificate", e.target.files?.[0] || null)}
                                        isInvalid={Boolean(fdpForm.errors.certificate)}
                                    />
                                    <Form.Control.Feedback type="invalid">{fdpForm.errors.certificate}</Form.Control.Feedback>
                                    {editingFdp?.has_certificate && (
                                        <div className="form-text">Current: {editingFdp.certificate_name} (leave empty to keep)</div>
                                    )}
                                </Col>
                            )}
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowFdpModal(false)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={fdpForm.processing}>
                            {fdpForm.processing ? "Saving..." : editingFdp ? "Update Entry" : "Submit Entry"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            {/* Research Add / Edit Modal */}
            <Modal show={showResearchModal} onHide={() => setShowResearchModal(false)} size="lg" centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">
                        {editingResearch ? "Edit Research Record" : "Add Research Publication / Patent / Grant"}
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitResearch}>
                    <Modal.Body>
                        <Row className="g-3">
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Record Type *</Form.Label>
                                <Form.Select
                                    value={researchForm.data.record_type}
                                    onChange={(e) => researchForm.setData("record_type", e.target.value)}
                                >
                                    {RESEARCH_TYPE_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value}>{o.label}</option>
                                    ))}
                                </Form.Select>
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Indexing</Form.Label>
                                <Form.Select
                                    value={researchForm.data.indexing}
                                    onChange={(e) => researchForm.setData("indexing", e.target.value)}
                                >
                                    <option value="">— Select —</option>
                                    {INDEXING_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value}>{o.label}</option>
                                    ))}
                                </Form.Select>
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Author / Investigator Role</Form.Label>
                                <Form.Select
                                    value={researchForm.data.author_position}
                                    onChange={(e) => researchForm.setData("author_position", e.target.value)}
                                >
                                    <option value="">— Select —</option>
                                    {AUTHOR_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value}>{o.label}</option>
                                    ))}
                                </Form.Select>
                            </Col>
                            <Col md={12}>
                                <Form.Label className="small fw-semibold">Title *</Form.Label>
                                <Form.Control
                                    required
                                    maxLength={300}
                                    value={researchForm.data.title}
                                    onChange={(e) => researchForm.setData("title", e.target.value)}
                                    isInvalid={Boolean(researchForm.errors.title)}
                                />
                                <Form.Control.Feedback type="invalid">{researchForm.errors.title}</Form.Control.Feedback>
                            </Col>
                            <Col md={8}>
                                <Form.Label className="small fw-semibold">Journal / Publisher / Funding Agency</Form.Label>
                                <Form.Control
                                    maxLength={250}
                                    value={researchForm.data.publication_name}
                                    onChange={(e) => researchForm.setData("publication_name", e.target.value)}
                                />
                            </Col>
                            <Col md={4}>
                                <Form.Label className="small fw-semibold">Publication / Grant Date *</Form.Label>
                                <Form.Control
                                    type="date"
                                    required
                                    value={researchForm.data.publication_date}
                                    onChange={(e) => researchForm.setData("publication_date", e.target.value)}
                                    isInvalid={Boolean(researchForm.errors.publication_date)}
                                />
                            </Col>
                            {settings?.field_research_doi_volume_enabled !== false && (
                                <>
                                    <Col md={4}>
                                        <Form.Label className="small fw-semibold">ISSN / ISBN / DOI / Patent No.</Form.Label>
                                        <Form.Control
                                            maxLength={150}
                                            value={researchForm.data.issn_isbn_doi}
                                            onChange={(e) => researchForm.setData("issn_isbn_doi", e.target.value)}
                                        />
                                    </Col>
                                    <Col md={4}>
                                        <Form.Label className="small fw-semibold">Vol / Issue / Pages</Form.Label>
                                        <Form.Control
                                            maxLength={100}
                                            value={researchForm.data.volume_issue_pages}
                                            onChange={(e) => researchForm.setData("volume_issue_pages", e.target.value)}
                                        />
                                    </Col>
                                </>
                            )}
                            {settings?.field_research_grant_amount_enabled !== false && (
                                <Col md={4}>
                                    <Form.Label className="small fw-semibold">Grant / Amount (₹)</Form.Label>
                                    <Form.Control
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={researchForm.data.grant_amount}
                                        onChange={(e) => researchForm.setData("grant_amount", e.target.value)}
                                        placeholder="0"
                                    />
                                </Col>
                            )}
                            {settings?.field_research_url_enabled !== false && (
                                <Col md={12}>
                                    <Form.Label className="small fw-semibold">External Link (https://...)</Form.Label>
                                    <Form.Control
                                        type="url"
                                        maxLength={300}
                                        value={researchForm.data.url}
                                        onChange={(e) => researchForm.setData("url", e.target.value)}
                                        isInvalid={Boolean(researchForm.errors.url)}
                                        placeholder="https://doi.org/..."
                                    />
                                    <Form.Control.Feedback type="invalid">{researchForm.errors.url}</Form.Control.Feedback>
                                </Col>
                            )}
                            {settings?.field_research_document_enabled !== false && (
                                <Col md={12}>
                                    <Form.Label className="small fw-semibold">
                                        Supporting Proof / Reprint / Patent Certificate (max 5 MB)
                                    </Form.Label>
                                    <Form.Control
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                                        onChange={(e) => researchForm.setData("document", e.target.files?.[0] || null)}
                                        isInvalid={Boolean(researchForm.errors.document)}
                                    />
                                    <Form.Control.Feedback type="invalid">{researchForm.errors.document}</Form.Control.Feedback>
                                    {editingResearch?.has_document && (
                                        <div className="form-text">Current: {editingResearch.document_name} (leave empty to keep)</div>
                                    )}
                                </Col>
                            )}
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setShowResearchModal(false)}>Cancel</Button>
                        <Button size="sm" type="submit" variant="primary" disabled={researchForm.processing}>
                            {researchForm.processing ? "Saving..." : editingResearch ? "Update Record" : "Submit Record"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            {/* Review / Verify Modal */}
            <Modal show={Boolean(reviewTarget)} onHide={() => setReviewTarget(null)} centered>
                <Modal.Header closeButton>
                    <Modal.Title className="fs-6 fw-bold">Verify / Review Submission</Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitReview}>
                    <Modal.Body>
                        {reviewTarget && (
                            <div className="mb-3 p-2 bg-light rounded border small">
                                <div className="fw-semibold">{reviewTarget.item.title}</div>
                                <div className="text-muted">
                                    {reviewTarget.item.employee_name} • {reviewTarget.item.department_name}
                                </div>
                            </div>
                        )}
                        <Form.Group className="mb-3">
                            <Form.Label className="small fw-semibold">Decision *</Form.Label>
                            <Form.Select
                                value={reviewForm.data.status}
                                onChange={(e) => reviewForm.setData("status", e.target.value)}
                            >
                                <option value="verified">Verify &amp; Approve (NAAC Valid)</option>
                                <option value="rejected">Needs Revision / Reject</option>
                            </Form.Select>
                        </Form.Group>
                        <Form.Group>
                            <Form.Label className="small fw-semibold">Remarks (optional)</Form.Label>
                            <Form.Control
                                as="textarea"
                                rows={3}
                                maxLength={300}
                                value={reviewForm.data.review_remarks}
                                onChange={(e) => reviewForm.setData("review_remarks", e.target.value)}
                                placeholder="e.g. Certificate verified with IQAC file."
                            />
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button size="sm" variant="secondary" onClick={() => setReviewTarget(null)}>Cancel</Button>
                        <Button
                            size="sm"
                            type="submit"
                            variant={reviewForm.data.status === "verified" ? "success" : "danger"}
                            disabled={reviewForm.processing}
                        >
                            {reviewForm.processing ? "Saving..." : reviewForm.data.status === "verified" ? "Mark Verified" : "Mark Needs Revision"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
