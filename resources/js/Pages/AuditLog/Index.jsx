import { Head, router } from '@inertiajs/react'
import { Card, Form, Row, Col, Modal, Button, Badge, Pagination } from 'react-bootstrap'
import { useState } from 'react'
import Select2 from '../../Components/Select2'
import DataTable from '../../Components/DataTable'
import AuthenticatedLayout from '../../Layouts/Authenticated'

const actionOptions = [
    'created', 'updated', 'deleted', 'login', 'logout', 'password_reset', 'status_change',
    'lesson_plan_create', 'lesson_plan_update', 'lesson_plan_delete',
    'lesson_plan_hod_approve', 'lesson_plan_principal_approve', 'lesson_plan_reject',
    'lesson_plan_bulk_hod_approve', 'lesson_plan_bulk_principal_approve', 'lesson_plan_bulk_reject',
    'leave_balance_update', 'leave_balance_reset', 'login_attempts_reset',
    'lesson_report_export', 'export', 'employee_create', 'employee_update', 'employee_delete',
    'employee_status_change', 'employee_password_reset',
]

const FILTER_KEYS = ['emp_id', 'action', 'from_date', 'to_date']

export default function Index({ logs, filters = {} }) {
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
            const value = k in patch ? patch[k] : (filters[k] ?? '')
            if (value) next[k] = value
        })
        router.get('/audit-log', next, { preserveState: true, preserveScroll: true })
    }

    const pageLink = (url) => {
        if (url) router.visit(url, { preserveState: true, preserveScroll: true })
    }

    const handleSearch = () => emit({ emp_id: empIdInput.trim() })

    const actionLabel = (a) => a?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || '-'

    return (
        <AuthenticatedLayout>
            <Head title="Audit Log - Master Timetable" />

            <Card>
                <Card.Body>
                    <h5 className="mb-3">Audit Log</h5>
                    <Row className="mb-3 g-2">
                        <Col md={3}>
                            <Form.Control
                                type="text"
                                placeholder="Search Emp ID / Name"
                                value={empIdInput}
                                onChange={e => setEmpIdInput(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                            />
                        </Col>
                        <Col md={3}>
                            <Select2 value={filters.action || ''} onChange={v => emit({ action: v })}
                                options={actionOptions.map(a => ({ value: a, label: a.replace(/_/g, ' ') }))} placeholder="All Actions" />
                        </Col>
                        <Col md={2}>
                            <Form.Control type="date" value={filters.from_date || ''} max="9999-12-31" placeholder="From"
                                onChange={e => emit({ from_date: e.target.value })} />
                        </Col>
                        <Col md={2}>
                            <Form.Control type="date" value={filters.to_date || ''} max="9999-12-31" placeholder="To"
                                onChange={e => emit({ to_date: e.target.value })} />
                        </Col>
                        <Col md={2}>
                            <Button variant="outline-primary" onClick={handleSearch}>
                                <i className="bi bi-search me-1"></i>Search
                            </Button>
                        </Col>
                    </Row>
                    <DataTable data={items} searchable={false} showEntries={false} showInfo={false} pageSize={items.length ? items.length : 25} columns={[
                        { header: 'Date/Time', accessorKey: 'created_at', cell: ({ getValue }) => <span style={{ whiteSpace: 'nowrap' }}>{getValue()}</span> },
                        { header: 'User', id: 'user_display', cell: ({ row }) => {
                            const u = row.original.user
                            return u?.name ? (
                                <>
                                    {u.name}
                                    <span className="text-muted ms-1 small" style={{ fontFamily: 'monospace' }}>({u.emp_id})</span>
                                </>
                            ) : 'System'
                        } },
                        { header: 'Action', accessorKey: 'action', cell: ({ getValue }) => <Badge bg="secondary" style={{ fontSize: '11px' }}>{actionLabel(getValue())}</Badge> },
                        { header: 'Details', accessorKey: 'details', cell: ({ getValue }) => (
                            <span title={getValue() || ''} style={{ maxWidth: 300, display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{getValue()}</span>
                        ) },
                        { header: 'IP Address', accessorKey: 'ip_address', cell: ({ getValue }) => <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{getValue() || '-'}</span> },
                        { header: 'User Agent', accessorKey: 'user_agent', cell: ({ getValue }) => (
                            <span title={getValue() || ''} style={{ maxWidth: 220, display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{getValue() || '-'}</span>
                        ) },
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

            <Modal show={!!detail} onHide={() => setDetail(null)} size="lg">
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
                                    <div className="fw-semibold"><Badge bg="secondary" style={{ fontSize: '11px' }}>{actionLabel(detail.action)}</Badge></div>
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
                            <p className="text-muted small" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{detail.user_agent || '-'}</p>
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