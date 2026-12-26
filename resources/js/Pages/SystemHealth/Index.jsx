import { Head, router, usePage } from "@inertiajs/react";
import { useState } from "react";
import { Badge, Button, Card, Col, Row, Spinner, Table } from "react-bootstrap";
import FlashAlert from "../../Components/FlashAlert";
import { showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

function formatBytes(bytes) {
    const num = Number(bytes || 0);
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Index({ checks = [], backups = [], lastBackup = null }) {
    const { flash } = usePage().props;
    const [creating, setCreating] = useState(false);
    const [clearing, setClearing] = useState(false);

    const createBackup = () => {
        setCreating(true);
        router.post("/system-health/backup", {}, {
            preserveScroll: true,
            onFinish: () => setCreating(false),
        });
    };

    const clearCache = async () => {
        const res = await showConfirmCustom({
            title: "Clear All Caches?",
            text: "Clears config, route, view, and application caches.",
            confirmText: "Clear Cache",
            confirmColor: "#f59e0b",
        });
        if (!res.isConfirmed) return;
        setClearing(true);
        router.post("/system-health/clear-cache", {}, {
            preserveScroll: true,
            onFinish: () => setClearing(false),
        });
    };

    const deleteBackup = async (filename) => {
        const res = await showConfirmCustom({
            title: "Delete Backup?",
            text: `Permanently delete ${filename}?`,
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (!res.isConfirmed) return;
        router.delete(`/system-health/backups/${encodeURIComponent(filename)}`, {
            preserveScroll: true,
        });
    };

    return (
        <AuthenticatedLayout>
            <Head title="System Health & Backups" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h4 className="mb-0 fw-bold">
                        <i className="bi bi-heart-pulse text-primary me-2"></i>
                        System Health &amp; Backups
                    </h4>
                    <div className="text-muted small">
                        Monitor server health, clear caches, and create/download pure-PHP SQL database backups.
                        {lastBackup && <span className="ms-2">Last backup: <strong>{lastBackup}</strong></span>}
                    </div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    <Button variant="outline-warning" size="sm" onClick={clearCache} disabled={clearing}>
                        {clearing ? <Spinner size="sm" className="me-1" /> : <i className="bi bi-broom me-1"></i>}
                        Clear Cache
                    </Button>
                    <Button variant="primary" size="sm" onClick={createBackup} disabled={creating}>
                        {creating ? <Spinner size="sm" className="me-1" /> : <i className="bi bi-database-down me-1"></i>}
                        Create Backup Now
                    </Button>
                </div>
            </div>

            <Row className="g-3 mb-4">
                {checks.map((c) => (
                    <Col xs={12} sm={6} lg={3} key={c.label}>
                        <Card className={`h-100 border ${c.ok ? "border-success-subtle" : "border-warning-subtle"}`}>
                            <Card.Body className="py-3">
                                <div className="d-flex justify-content-between align-items-center mb-1">
                                    <span className="text-muted small fw-medium">{c.label}</span>
                                    <Badge bg={c.ok ? "success" : "warning"} text={c.ok ? "white" : "dark"}>
                                        {c.ok ? "OK" : "Check"}
                                    </Badge>
                                </div>
                                <div className="fw-semibold small text-truncate" title={c.detail}>
                                    {c.detail}
                                </div>
                            </Card.Body>
                        </Card>
                    </Col>
                ))}
            </Row>

            <Card>
                <Card.Header className="bg-white d-flex justify-content-between align-items-center py-2.5">
                    <span className="fw-semibold">
                        <i className="bi bi-archive text-primary me-2"></i>
                        Database Backups ({backups.length})
                    </span>
                    <span className="text-muted small">Daily automated backup retains latest 14 files</span>
                </Card.Header>
                <Card.Body className="p-0">
                    {backups.length === 0 ? (
                        <div className="text-center text-muted py-5">
                            No backups created yet. Click <strong>Create Backup Now</strong> to generate your first SQL backup.
                        </div>
                    ) : (
                        <Table hover responsive className="mb-0 align-middle">
                            <thead className="table-light">
                                <tr>
                                    <th className="ps-3">Filename</th>
                                    <th>Created At</th>
                                    <th>Size</th>
                                    <th className="text-end pe-3">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {backups.map((b) => (
                                    <tr key={b.filename}>
                                        <td className="ps-3 fw-medium font-monospace small">{b.filename}</td>
                                        <td className="small text-muted">{b.created_at}</td>
                                        <td className="small">{formatBytes(b.size)}</td>
                                        <td className="text-end pe-3">
                                            <div className="d-inline-flex gap-2">
                                                <a
                                                    href={`/system-health/backups/${encodeURIComponent(b.filename)}`}
                                                    className="btn btn-sm btn-outline-primary"
                                                >
                                                    <i className="bi bi-download me-1"></i>Download
                                                </a>
                                                <Button
                                                    size="sm"
                                                    variant="outline-danger"
                                                    onClick={() => deleteBackup(b.filename)}
                                                >
                                                    <i className="bi bi-trash"></i>
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
