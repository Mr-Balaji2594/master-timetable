import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Table, Badge, Alert, Row, Col } from 'react-bootstrap'
import { useState, useMemo } from 'react'
import FlashAlert from '../../../Components/FlashAlert'
import AuthenticatedLayout from '../../../Layouts/Authenticated'

export default function AdminIndex() {
    const { props } = usePage()
    const bookingRequests = props.bookingRequests || []
    const stats = props.stats || {}

    const [statusFilter, setStatusFilter] = useState('')

    const filteredRequests = useMemo(() => {
        if (!statusFilter) return bookingRequests
        return bookingRequests.filter(r => r.status === statusFilter)
    }, [bookingRequests, statusFilter])

    const handleApprove = (id) => {
        if (confirm('Are you sure you want to approve this booking request?')) {
            router.post(`/resource-booking/${id}/approve`, { remarks: 'Approved' })
        }
    }

    const handleReject = (id) => {
        const remarks = prompt('Enter rejection remarks (optional):')
        if (remarks !== null) {
            router.post(`/resource-booking/${id}/reject`, { remarks })
        }
    }

    const statusBadge = (status) => {
        const variants = {
            pending_approval: 'warning',
            approved: 'success',
            rejected: 'danger',
            cancelled: 'secondary',
            completed: 'info',
        }
        return variants[status] || 'secondary'
    }

    return (
        <AuthenticatedLayout>
            <Head title="Resource Booking Management - Master Timetable" />

            <FlashAlert />

            {/* Stats Cards */}
            <Row className="mb-4">
                <Col md={3}>
                    <Card className="text-center">
                        <Card.Body>
                            <h3 className="mb-0">{stats.total || 0}</h3>
                            <small className="text-muted">Total Requests</small>
                        </Card.Body>
                    </Card>
                </Col>
                <Col md={3}>
                    <Card className="text-center border-warning">
                        <Card.Body>
                            <h3 className="mb-0 text-warning">{stats.pending || 0}</h3>
                            <small className="text-muted">Pending</small>
                        </Card.Body>
                    </Card>
                </Col>
                <Col md={3}>
                    <Card className="text-center border-success">
                        <Card.Body>
                            <h3 className="mb-0 text-success">{stats.approved || 0}</h3>
                            <small className="text-muted">Approved</small>
                        </Card.Body>
                    </Card>
                </Col>
                <Col md={3}>
                    <Card className="text-center border-danger">
                        <Card.Body>
                            <h3 className="mb-0 text-danger">{stats.rejected || 0}</h3>
                            <small className="text-muted">Rejected</small>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            {/* Booking Requests Table */}
            <Card>
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h5 className="mb-0">All Booking Requests</h5>
                        <div className="d-flex gap-2">
                            <select
                                className="form-select form-select-sm"
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                style={{ width: 'auto' }}
                            >
                                <option value="">All Status</option>
                                <option value="pending_approval">Pending</option>
                                <option value="approved">Approved</option>
                                <option value="rejected">Rejected</option>
                                <option value="cancelled">Cancelled</option>
                                <option value="completed">Completed</option>
                            </select>
                        </div>
                    </div>

                    {filteredRequests.length > 0 ? (
                        <Table responsive hover>
                            <thead>
                                <tr>
                                    <th>Request #</th>
                                    <th>Requester</th>
                                    <th>Department</th>
                                    <th>Resources</th>
                                    <th>Date</th>
                                    <th>Time</th>
                                    <th>Purpose</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredRequests.map((req) => {
                                    const firstItem = req.items?.[0]
                                    const resourceNames = req.items?.map(i => i.resource_unit?.unit_number).filter(Boolean).join(', ') || '-'
                                    const safeDate = (v) => {
                                        if (!v) return '-'
                                        try {
                                            const d = new Date(v)
                                            return isNaN(d.getTime()) ? v : d
                                        } catch { return v }
                                    }
                                    const date = firstItem?.booking_start ? safeDate(firstItem.booking_start).toLocaleDateString() : '-'
                                    const time = firstItem?.booking_start && firstItem?.booking_end
                                        ? `${safeDate(firstItem.booking_start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${safeDate(firstItem.booking_end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                        : '-'

                                    return (
                                        <tr key={req.id}>
                                            <td>
                                                <Button
                                                    variant="link"
                                                    className="p-0 text-decoration-none"
                                                    onClick={() => router.get(`/resource-booking/${req.id}`)}
                                                >
                                                    {req.request_number}
                                                </Button>
                                            </td>
                                            <td>{req.employee?.name || 'Unknown'}</td>
                                            <td>{req.employee?.department || '-'}</td>
                                            <td>{resourceNames}</td>
                                            <td>{date}</td>
                                            <td>{time}</td>
                                            <td>{req.purpose}</td>
                                            <td>
                                                <Badge bg={statusBadge(req.status)}>
                                                    {req.status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                                                </Badge>
                                            </td>
                                            <td>
                                                <div className="d-flex gap-1">
                                                    <Button
                                                        size="sm"
                                                        variant="outline-primary"
                                                        onClick={() => router.get(`/resource-booking/${req.id}`)}
                                                        title="View Details"
                                                    >
                                                        <i className="bi bi-eye"></i>
                                                    </Button>
                                                    {req.status === 'pending_approval' && (
                                                        <>
                                                            <Button
                                                                size="sm"
                                                                variant="outline-success"
                                                                onClick={() => handleApprove(req.id)}
                                                                title="Approve"
                                                            >
                                                                <i className="bi bi-check-lg"></i>
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="outline-danger"
                                                                onClick={() => handleReject(req.id)}
                                                                title="Reject"
                                                            >
                                                                <i className="bi bi-x-lg"></i>
                                                            </Button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </Table>
                    ) : (
                        <Alert variant="info">
                            {statusFilter ? `No ${statusFilter.replace(/_/g, ' ')} requests found.` : 'No booking requests found.'}
                        </Alert>
                    )}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    )
}
