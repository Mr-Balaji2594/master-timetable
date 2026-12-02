import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Modal, Form, Row, Col, Badge, Table, Alert } from 'react-bootstrap'
import { useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import FlashAlert from '../../../Components/FlashAlert'
import FormErrors from '../../../Components/FormErrors'
import { showConfirm } from '../../../Helpers/sweetAlert'
import AuthenticatedLayout from '../../../Layouts/Authenticated'

const RESOURCE_TYPES = [
    { value: 'auditorium', label: 'Auditorium', icon: 'building', bg: '#ede9fe', color: '#7c3aed' },
    { value: 'smart_room', label: 'Smart Room', icon: 'display', bg: '#dbeafe', color: '#2563eb' },
    { value: 'handheld_projector', label: 'Handheld Projector', icon: 'projector', bg: '#fce7f3', color: '#db2777' },
]

const typeMeta = (type) =>
    RESOURCE_TYPES.find(t => t.value === type) ||
    { value: type, label: type, icon: 'box-seam', bg: '#f1f5f9', color: '#64748b' }

const schema = z.object({
    name: z.string().min(1, 'Resource name is required'),
    resource_type: z.string().min(1, 'Resource type is required'),
    description: z.string().optional(),
    quantity: z.number().min(1, 'Quantity must be at least 1').max(999),
    is_active: z.boolean(),
})

export default function ManageResources() {
    const { props } = usePage()
    const resources = props.resources || []

    const [show, setShow] = useState(false)
    const [edit, setEdit] = useState(null)

    const { register, handleSubmit, reset, formState: { errors } } = useForm({
        resolver: zodResolver(schema),
    })

    const openCreate = () => {
        reset({ name: '', resource_type: '', description: '', quantity: 1, is_active: true })
        setEdit(null)
        setShow(true)
    }

    const openEdit = (resource) => {
        reset({
            name: resource.name,
            resource_type: resource.resource_type,
            description: resource.description || '',
            quantity: resource.quantity,
            is_active: resource.is_active,
        })
        setEdit(resource)
        setShow(true)
    }

    const submit = handleSubmit((data) => {
        const done = () => { setShow(false); setEdit(null) }
        if (edit) {
            router.put(`/resources/${edit.id}`, data, { onSuccess: done })
        } else {
            router.post('/resources', data, { onSuccess: done })
        }
    })

    const handleDelete = async (resource) => {
        const result = await showConfirm(
            'Delete Resource?',
            `Delete resource "${resource.name}"? This cannot be undone.`,
        )
        if (result.isConfirmed) {
            router.delete(`/resources/${resource.id}`)
        }
    }

    const statusBadge = (status) => {
        const map = { available: 'success', booked: 'warning', maintenance: 'info', unavailable: 'danger' }
        return map[status] || 'secondary'
    }

    const groupedByType = resources.reduce((acc, r) => {
        if (!acc[r.resource_type]) acc[r.resource_type] = []
        acc[r.resource_type].push(r)
        return acc
    }, {})

    const totalUnits = resources.reduce((sum, r) => sum + (r.units_count || 0), 0)
    const totalAvailable = resources.reduce((sum, r) => sum + (r.available_count || 0), 0)
    const activeCount = resources.filter(r => r.is_active).length

    const stats = [
        { label: 'Resources', value: resources.length, icon: 'building', bg: '#ede9fe', color: '#7c3aed' },
        { label: 'Total Units', value: totalUnits, icon: 'grid-3x3-gap', bg: '#dbeafe', color: '#2563eb' },
        { label: 'Units Available', value: totalAvailable, icon: 'check2-circle', bg: '#d1fae5', color: '#059669' },
        { label: 'Active Resources', value: activeCount, icon: 'check-circle', bg: '#fef3c7', color: '#d97706' },
    ]

    return (
        <AuthenticatedLayout>
            <Head title="Resource Management - Master Timetable" />

            <FlashAlert />

            {/* Summary Stats */}
            <Row className="mb-4">
                {stats.map(s => (
                    <Col md={3} key={s.label}>
                        <Card className="stat-card text-center mb-3 mb-md-0">
                            <Card.Body>
                                <div className="stat-icon" style={{ background: s.bg, color: s.color }}>
                                    <i className={`bi bi-${s.icon}`}></i>
                                </div>
                                <div className="stat-value">{s.value}</div>
                                <div className="stat-label">{s.label}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                ))}
            </Row>

            <Card>
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h5 className="mb-0">
                            <i className="bi bi-box-seam me-2 text-muted"></i>
                            Campus Resources Management
                        </h5>
                        <Button onClick={openCreate}>
                            <i className="bi bi-plus-lg me-1"></i>Add Resource
                        </Button>
                    </div>

                    {Object.entries(groupedByType).map(([type, items]) => {
                        const meta = typeMeta(type)
                        return (
                            <div key={type} className="mb-4">
                                <h6 className="mb-2 d-flex align-items-center gap-2">
                                    <span
                                        className="d-inline-flex align-items-center justify-content-center rounded"
                                        style={{ width: '28px', height: '28px', background: meta.bg, color: meta.color, fontSize: '13px' }}
                                    >
                                        <i className={`bi bi-${meta.icon}`}></i>
                                    </span>
                                    <span className="text-muted">{meta.label}</span>
                                    <Badge bg="secondary" pill className="ms-1">{items.length}</Badge>
                                </h6>
                                <Table responsive hover size="sm">
                                    <thead>
                                        <tr>
                                            <th>Name</th>
                                            <th>Description</th>
                                            <th>Units</th>
                                            <th>Available</th>
                                            <th>Status</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map((resource) => (
                                            <tr key={resource.id}>
                                                <td><strong>{resource.name}</strong></td>
                                                <td>{resource.description || '-'}</td>
                                                <td>{resource.units_count}</td>
                                                <td>
                                                    <Badge bg="success" pill>{resource.available_count}</Badge>
                                                </td>
                                                <td>
                                                    {resource.is_active ? (
                                                        <Badge bg="success">Active</Badge>
                                                    ) : (
                                                        <Badge bg="danger">Inactive</Badge>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className="d-flex gap-1">
                                                        <Button size="sm" variant="outline-primary" title="Edit" onClick={() => openEdit(resource)}>
                                                            <i className="bi bi-pencil-square"></i>
                                                        </Button>
                                                        <Button size="sm" variant="outline-danger" title="Delete" onClick={() => handleDelete(resource)}>
                                                            <i className="bi bi-trash"></i>
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            </div>
                        )
                    })}

                    {resources.length === 0 && (
                        <Alert variant="info" className="mb-0">No resources found. Click "Add Resource" to create one.</Alert>
                    )}
                </Card.Body>
            </Card>

            {/* Create/Edit Modal */}
            <Modal show={show} onHide={() => setShow(false)}>
                <Modal.Header closeButton>
                    <Modal.Title>
                        <i className={`bi bi-${edit ? 'pencil-square' : 'plus-lg'} me-2`}></i>
                        {edit ? 'Edit' : 'Add'} Resource
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors />

                        <Form.Group className="mb-3">
                            <Form.Label>Resource Name *</Form.Label>
                            <Form.Control {...register('name')} isInvalid={!!errors.name} placeholder="e.g. Chairs, Mic, Projectors" />
                            <Form.Control.Feedback type="invalid">{errors.name?.message}</Form.Control.Feedback>
                        </Form.Group>

                        <Form.Group className="mb-3">
                            <Form.Label>Resource Type (Area) *</Form.Label>
                            <Form.Select {...register('resource_type')} isInvalid={!!errors.resource_type}>
                                <option value="">Select type</option>
                                {RESOURCE_TYPES.map(t => (
                                    <option key={t.value} value={t.value}>{t.label}</option>
                                ))}
                            </Form.Select>
                            <Form.Control.Feedback type="invalid">{errors.resource_type?.message}</Form.Control.Feedback>
                        </Form.Group>

                        <Form.Group className="mb-3">
                            <Form.Label>Description</Form.Label>
                            <Form.Control as="textarea" rows={2} {...register('description')} placeholder="Optional description" />
                        </Form.Group>

                        <Row>
                            <Col md={6}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Number of Units *</Form.Label>
                                    <Form.Control type="number" min={1} max={999} {...register('quantity', { valueAsNumber: true })} isInvalid={!!errors.quantity} />
                                    <Form.Control.Feedback type="invalid">{errors.quantity?.message}</Form.Control.Feedback>
                                </Form.Group>
                            </Col>
                            <Col md={6}>
                                <Form.Group className="mb-3">
                                    <Form.Label>Status</Form.Label>
                                    <Form.Check type="switch" label="Active" {...register('is_active')} />
                                </Form.Group>
                            </Col>
                        </Row>

                        {edit && (
                            <div className="border rounded p-3 bg-light">
                                <small className="text-muted fw-semibold d-block mb-2">
                                    <i className="bi bi-grid-3x3-gap me-1"></i>Current Units:
                                </small>
                                {edit.units?.length > 0 ? (
                                    <div className="d-flex flex-wrap gap-1">
                                        {edit.units.map(u => (
                                            <Badge key={u.id} bg={statusBadge(u.status)}>
                                                {u.unit_number}
                                            </Badge>
                                        ))}
                                    </div>
                                ) : (
                                    <small className="text-muted">No units</small>
                                )}
                            </div>
                        )}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setShow(false)}>Cancel</Button>
                        <Button type="submit" variant="primary">
                            <i className="bi bi-check-lg me-1"></i>{edit ? 'Update' : 'Create'}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    )
}
