import { Head, router } from '@inertiajs/react'
import { Card, Form, Row, Col, Modal, Button, Badge, Pagination } from 'react-bootstrap'
import { useState } from 'react'
import Select2 from '../../Components/Select2'
import DataTable from '../../Components/DataTable'
import AuthenticatedLayout from '../../Layouts/Authenticated'

const FILTER_KEYS = ['emp_id', 'action', 'from_date', 'to_date', 'per_page']

const actionBadgeVariant = (action) => {
    const a = String(action || '').toLowerCase()
    if (a.includes('delete') || a.includes('reject') || a.includes('blocked') || a.includes('locked')) return 'danger'
    if (a.includes('create') || a.includes('approve') || a === 'login' || a.includes('promote') || a.includes('import')) return 'success'
    if (a.includes('update') || a.includes('reset') || a.includes('status')) return 'warning'
    if (a.includes('export') || a.includes('otp')) return 'info'
    return 'secondary'
}

export default function Index({ logs, filters = {}, perPage = 25, actions = [], summary = {} }) {
    const items = logs?.data ?? []
    const total = logs?.total ?? 0
    const from = logs?.from ?? 0
    const to = logs?.to ?? 0
    const links = logs?.links ?? []
    const [detail, setDetail] = useState(null)
    const [empIdInput, setEmpIdInput] = useState(filters.emp_id || '')

    const emit = (patch) => {
        const next = {}
        FILTER_KEYS.forEach(k => {
            const current = k === 'per_page' ? String(perPage) : (filters[k] ?? '')
            const value = k in patch ? patch[k] : current
            if (value && !(k === 'per_page' && String(value) === '25')) {
                next[k] = value
            }
        })
        router.get('/audit-log', next, { preserveState: true, preserveScroll: true })
    }

    const pageLink = (url) => {
        if (url) router.visit(url, { preserveState: true, preserveScroll: true })
    }

    const handleSearch = () => emit({ emp_id: empIdInput.trim() })

    const clearFilters = () => {
        setEmpIdInput('')
        router.get('/audit-log', {}, { preserveState: true, preserveScroll: true })
    }

    const hasFilters = Boolean(filters.emp_id || filters.action || filters.from_date || filters.to_date)

    const actionLabel = (a) => a?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || '-'

    return (
        <AuthenticatedLayout>
            <Head title="Audit Log - Master Timetable" />

            <Row className="g-3 mb-3">
                <Col sm={6} lg={3}>
                    <Card className="h-100">
                        <Card.Body className="d-flex justify-content-between align-items-center py-3">
                            <div>
                                <div className="text-muted small fw-semibold text-uppercase" style={{ fontSize: '0.72rem' }}>Total Events</div>
                                <div className="fs-4 fw-bold">{(summary.total ?? total).toLocaleString()}</div>
                            </div>
                            <span className="rounded-3 d-inline-flex align-items-center justify-content-center" style={{ width: 40, height: 40, background: '#eef2ff', color: '#4f46e5' }}>
                                <i className="bi bi-journal-text fs-5"></i>
                            </span>
                        </Card.Body>
                    </Card>
                </Col>
                <Col sm={6} lg={3}>
                    <Card className="h-100">
                        <Card.Body className="d-flex justify-content-between align-items-center py-3">
                            <div>
                                <div className="text-muted small fw-semibold text-uppercase" style={{ fontSize: '0.72rem' }}>Today</div>
                                <div className="fs-4 fw-bold">{(summary.today ?? 0).toLocaleString()}</div>
                            </div>
                            <span className="rounded-3 d-inline-flex align-items-center justify-content-center" style={{ width: 40, height: 40, background: '#ecfdf5', color: '#10b981' }}>
                                <i className="bi bi-calendar-check fs-5"></i>
                            </span>
                        </Card.Body>
                    </Card>
                </Col>
                <Col sm={6} lg={3}>
                    <Card className="h-100">
                        <Card.Body className="d-flex justify-content-between align-items-center py-3">
                            <div>
                                <div className="text-muted small fw-semibold text-uppercase" style={{ fontSize: '0.72rem' }}>Logins Logged</div>
                                <div className="fs-4 fw-bold">{(summary.logins ?? 0).toLocaleString()}</div>
                            </div>
                            <span className="rounded-3 d-inline-flex align-items-center justify-content-center" style={{ width: 40, height: 40, background: '#ecfeff', color: '#0891b2' }}>
                                <i className="bi bi-box-arrow-in-right fs-5"></i>
                            </span>
                        </Card.Body>
                    </Card>
                </Col>
                <Col sm={6} lg={3}>
                    <Card className="h-100">
                        <Card.Body className="d-flex justify-content-between align-items-center py-3">
                            <div>
                                <div className="text-muted small fw-semibold text-uppercase" style={{ fontSize: '0.72rem' }}>Security / Deletes</div>
                                <div className="fs-4 fw-bold">{(summary.critical ?? 0).toLocaleString()}</div>
                            </div>
                            <span className="rounded-3 d-inline-flex align-items-center justify-content-center" style={{ width: 40, height: 40, background: '#fef2f2', color: '#ef4444' }}>
                                <i className="bi bi-shield-exclamation fs-5"></i>
                            </span>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                        <div>
                            <h5 className="mb-0">Audit Log</h5>
                            <small className="text-muted">System activity, authentication, and approval trail</small>
                        </div>
                        <div className="d-flex align-items-center gap-2">
                            {hasFilters && (
                                <Button size="sm" variant="outline-secondary" onClick={clearFilters}>
                                    <i className="bi bi-x-circle me-1"></i>Clear Filters
                                </Button>
                            )}
                            <Form.Select
                                size="sm"
                                style={{ width: 'auto' }}
                                value={perPage}
                                onChange={e => emit({ per_page: e.target.value })}
                                aria-label="Rows per page"
                            >
                                <option value="25">25 / page</option>
                                <option value="50">50 / page</option>
                                <option value="100">100 / page</option>
                            </Form.Select>
                        </div>
                    </div>

                    <Row className="mb-3 g-2">
                        <Col md={3}>
                            <Form.Control
                                type="text"
                                placeholder="Search Emp ID, Name, or Details..."
                                value={empIdInput}
                                onChange={e => setEmpIdInput(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                            />
                        </Col>
                        <Col md={3}>
                            <Select2
                                value={filters.action || ''}
                                onChange={v => emit({ action: v })}
                                options={actions.map(a => ({ value: a, label: actionLabel(a) }))}
                                placeholder="All Actions"
                            />
                        </Col>
                        <Col md={2}>
                            <Form.Control
                                type="date"
                                value={filters.from_date || ''}
                                max="9999-12-31"
                                title="From date"
                                onChange={e => emit({ from_date: e.target.value })}
                            />
                        </Col>
                        <Col md={2}>
                            <Form.Control
                                type="date"
                                value={filters.to_date || ''}
                                max="9999-12-31"
                                title="To date"
                                onChange={e => emit({ to_date: e.target.value })}
                            />
                        </Col>
                        <Col md={2} className="d-grid">
                            <Button variant="primary" onClick={handleSearch}>
                                <i className="bi bi-search me-1"></i>Search
                            </Button>
                        </Col>
                    </Row>

                    <DataTable data={items} searchable={false} showEntries={false} showInfo={false} pageSize={items.length ? items.length : perPage} columns={[
                        { header: 'Date/Time', accessorKey: 'created_at', cell: ({ getValue }) => <span style={{ whiteSpace: 'nowrap' }}>{getValue()}</span> },
                        { header: 'User', id: 'user_display', cell: ({ row }) => {
                            const u = row.original.user
                            return u?.name ? (
                                <>
                                    {u.name}
                                    <span className="text-muted ms-1 small" style={{ fontFamily: 'monospace' }}>({u.emp_id})</span>
                                </>
                            ) : (row.original.emp_id || 'System')
                        } },
                        { header: 'Action', accessorKey: 'action', cell: ({ getValue }) => (
                            <Badge bg={actionBadgeVariant(getValue())} style={{ fontSize: '11px' }}>
                                {actionLabel(getValue())}
                            </Badge>
                        ) },
                        { header: 'Details', accessorKey: 'details', cell: ({ getValue }) => (
                            <span title={getValue() || ''} style={{ maxWidth: 320, display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{getValue() || '-'}</span>
                        ) },
                        { header: 'IP Address', accessorKey: 'ip_address', cell: ({ getValue }) => <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{getValue() || '-'}</span> },
                        { header: 'View', id: 'view', enableSorting: false, enableColumnFilter: false, cell: ({ row }) => (
                            <Button size="sm" variant="outline-secondary" onClick={() => setDetail(row.original)} title="View all details">
                                <i className="bi bi-eye"></i>
                            </Button>
                        ) },
                    ]} pageSizeOptions={[25, 50, 100]} exportFilename="audit_log" />

                    {total > 0 && (
                        <div className="dt-bottom mt-2">
                            <div className="dataTables_info">
                                Showing {from} to {to} of {total} entries
                            </div>
                            <Pagination size="sm" className="mb-0 dataTables_paginate">
                                <Pagination.First onClick={() => pageLink(links[0]?.url)} disabled={!links[0]?.url} aria-label="First page" />
                                <Pagination.Prev onClick={() => pageLink(links[1]?.url)} disabled={!links[1]?.url} aria-label="Previous page" />
                                {links.slice(2, -2).map((link, i) =>
                                    link.url !== null ? (
                                        <Pagination.Item key={i} active={link.active} onClick={() => pageLink(link.url)}>
                                            {link.label}
                                        </Pagination.Item>
                                    ) : (
                                        <Pagination.Ellipsis key={i} disabled />
                                    )
                                )}
                                <Pagination.Next onClick={() => pageLink(links[links.length - 2]?.url)} disabled={!links[links.length - 2]?.url} aria-label="Next page" />
                                <Pagination.Last onClick={() => pageLink(links[links.length - 1]?.url)} disabled={!links[links.length - 1]?.url} aria-label="Last page" />
                            </Pagination>
                        </div>
                    )}
                </Card.Body>
            </Card>

            <Modal show={!!detail} onHide={() => setDetail(null)} size="lg" centered>
                <Modal.Header closeButton><Modal.Title>Audit Log Details</Modal.Title></Modal.Header>
                <Modal.Body>
                    {detail && (
                        <>
                            <Row>
                                <Col md={6} className="pb-2">
                                    <div className="text-muted small">Date/Time</div>
                                    <div className="fw-semibold">{detail.created_at}</div>
                                </Col>
                                <Col md={6} className="pb-2">
                                    <div className="text-muted small">Action</div>
                                    <div className="fw-semibold">
                                        <Badge bg={actionBadgeVariant(detail.action)} style={{ fontSize: '11px' }}>
                                            {actionLabel(detail.action)}
                                        </Badge>
                                    </div>
                                </Col>
                                <Col md={6} className="pb-2">
                                    <div className="text-muted small">User</div>
                                    <div className="fw-semibold">
                                        {detail.user?.name ? `${detail.user.name} (${detail.user.emp_id})` : (detail.emp_id || 'System')}
                                    </div>
                                </Col>
                                <Col md={6} className="pb-2">
                                    <div className="text-muted small">User ID</div>
                                    <div className="fw-semibold">{detail.user_id || '-'}</div>
                                </Col>
                                <Col md={6} className="pb-2">
                                    <div className="text-muted small">Emp ID</div>
                                    <div className="fw-semibold" style={{ fontFamily: 'monospace' }}>{detail.emp_id || '-'}</div>
                                </Col>
                                <Col md={6} className="pb-2">
                                    <div className="text-muted small">IP Address</div>
                                    <div className="fw-semibold" style={{ fontFamily: 'monospace' }}>{detail.ip_address || '-'}</div>
                                </Col>
                            </Row>
                            <hr />
                            <div className="mb-2"><strong>Details</strong></div>
                            <p className="text-muted" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{detail.details || 'No details.'}</p>
                            <hr />
                            <div className="mb-2"><strong>User Agent</strong></div>
                            <p className="text-muted small mb-0" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{detail.user_agent || '-'}</p>
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={() => setDetail(null)}>Close</Button>
                </Modal.Footer>
            </Modal>
        </AuthenticatedLayout>
    )
}
