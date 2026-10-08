import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Table, Badge, Alert, Row, Col, Form } from 'react-bootstrap'
import { useState } from 'react'
import FlashAlert from '../../../Components/FlashAlert'
import AuthenticatedLayout from '../../../Layouts/Authenticated'

export default function RequestDetail() {
    const { props } = usePage()
    const bookingRequest = props.bookingRequest
    const isAdmin = props.isAdmin

    const [remarks, setRemarks] = useState('')

    if (!bookingRequest) {
        return (
            <AuthenticatedLayout>
                <Alert variant="danger">Booking request not found.</Alert>
            </AuthenticatedLayout>
        )
    }

    const handleApprove = () => {
        if (confirm('Are you sure you want to approve this booking request?')) {
            router.post(`/resource-booking/${bookingRequest.id}/approve`, { remarks })
        }
    }

    const handleReject = () => {
        if (confirm('Are you sure you want to reject this booking request?')) {
            router.post(`/resource-booking/${bookingRequest.id}/reject`, { remarks })
        }
    }

    const handleCancel = () => {
        if (confirm('Are you sure you want to cancel this booking request?')) {
            router.post(`/resource-booking/${bookingRequest.id}/cancel`, { remarks })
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

    const itemStatusBadge = (status) => {
        const variants = {
            pending: 'warning',
            allocated: 'success',
            released: 'secondary',
        }
        return variants[status] || 'secondary'
    }

    const formatDate = (date) => {
        if (!date || date === '-') return '-'
        try {
            const d = new Date(date)
            if (isNaN(d.getTime())) return date
            return d.toLocaleDateString('en-US', {
                year: 'numeric', month: 'short', day: 'numeric'
            })
        } catch {
            return date
        }
    }

    const formatDateTime = (date) => {
        if (!date || date === '-') return '-'
        try {
            const d = new Date(date)
            if (isNaN(d.getTime())) return date
            return d.toLocaleString('en-US', {
                year: 'numeric', month: 'short', day: 'numeric',
                hour: '2-digit', minute: '2-digit'
            })
        } catch {
            return date
        }
    }

    return (
        <AuthenticatedLayout>
            <Head title={`Request ${bookingRequest.request_number} - Master Timetable`} />

            <FlashAlert />

            {/* Header */}
            <div className="d-flex justify-content-between align-items-center mb-4">
                <div>
                    <h4 className="mb-1">Booking Request: {bookingRequest.request_number}</h4>
                    <Badge bg={statusBadge(bookingRequest.status)} className="fs-6">
                        {bookingRequest.status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                    </Badge>
                </div>
                <Button variant="outline-secondary" onClick={() => router.get(isAdmin ? '/resource-booking/admin' : '/resource-booking')}>
                    <i className="bi bi-arrow-left me-1"></i>Back to List
                </Button>
            </div>

            <Row>
                {/* Request Info */}
                <Col md={8}>
                    <Card className="mb-4">
                        <Card.Header>
                            <h5 className="mb-0">Request Information</h5>
                        </Card.Header>
                        <Card.Body>
                            <Row>
                                <Col sm={6}>
                                    <p><strong>Requester:</strong> {bookingRequest.employee?.name || 'Unknown'}</p>
                                    <p><strong>Department:</strong> {bookingRequest.employee?.department || 'N/A'}</p>
                                    <p><strong>Purpose:</strong> {bookingRequest.purpose}</p>
                                </Col>
                                <Col sm={6}>
                                    <p><strong>Requested At:</strong> {formatDateTime(bookingRequest.requested_at)}</p>
                                    {bookingRequest.approved_at && (
                                        <p><strong>Approved At:</strong> {formatDateTime(bookingRequest.approved_at)}</p>
                                    )}
                                    {bookingRequest.rejected_at && (
                                        <p><strong>Rejected At:</strong> {formatDateTime(bookingRequest.rejected_at)}</p>
                                    )}
                                    {bookingRequest.cancelled_at && (
                                        <p><strong>Cancelled At:</strong> {formatDateTime(bookingRequest.cancelled_at)}</p>
                                    )}
                                </Col>
                            </Row>
                            {bookingRequest.description && (
                                <p className="mb-0"><strong>Description:</strong> {bookingRequest.description}</p>
                            )}
                            {bookingRequest.remarks && (
                                <p className="mb-0 mt-2"><strong>Remarks:</strong> {bookingRequest.remarks}</p>
                            )}
                        </Card.Body>
                    </Card>
                </Col>

                {/* Quick Actions */}
                <Col md={4}>
                    <Card className="mb-4">
                        <Card.Header>
                            <h5 className="mb-0">Actions</h5>
                        </Card.Header>
                        <Card.Body>
                            {bookingRequest.status === 'pending_approval' && isAdmin ? (
                                <>
                                    <Form.Group className="mb-3">
                                        <Form.Label>Remarks</Form.Label>
                                        <Form.Control
                                            as="textarea"
                                            rows={3}
                                            value={remarks}
                                            onChange={(e) => setRemarks(e.target.value)}
                                            placeholder="Optional remarks..."
                                        />
                                    </Form.Group>
                                    <div className="d-grid gap-2">
                                        <Button variant="success" onClick={handleApprove}>
                                            <i className="bi bi-check-lg me-1"></i>Approve
                                        </Button>
                                        <Button variant="danger" onClick={handleReject}>
                                            <i className="bi bi-x-lg me-1"></i>Reject
                                        </Button>
                                    </div>
                                </>
                            ) : bookingRequest.status === 'pending_approval' && !isAdmin ? (
                                <div className="d-grid">
                                    <Button variant="outline-danger" onClick={handleCancel}>
                                        <i className="bi bi-x-circle me-1"></i>Cancel Request
                                    </Button>
                                </div>
                            ) : (
                                <Alert variant="info" className="mb-0">
                                    No actions available for this request.
                                </Alert>
                            )}
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            {/* Request Items */}
            <Card>
                <Card.Header>
                    <h5 className="mb-0">Allocated Resources</h5>
                </Card.Header>
                <Card.Body>
                    {bookingRequest.items?.length > 0 ? (
                        <Table responsive>
                            <thead>
                                <tr>
                                    <th>Resource</th>
                                    <th>Unit #</th>
                                    <th>Type</th>
                                    <th>Start</th>
                                    <th>End</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {bookingRequest.items.map((item) => (
                                    <tr key={item.id}>
                                        <td>{item.resource_unit?.resource?.name || 'N/A'}</td>
                                        <td>{item.resource_unit?.unit_number || 'N/A'}</td>
                                        <td>{item.resource_unit?.resource?.resource_type?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || 'N/A'}</td>
                                        <td>{formatDateTime(item.booking_start)}</td>
                                        <td>{formatDateTime(item.booking_end)}</td>
                                        <td>
                                            <Badge bg={itemStatusBadge(item.status)}>
                                                {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                                            </Badge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    ) : (
                        <Alert variant="info" className="mb-0">No resources allocated for this request.</Alert>
                    )}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    )
}
