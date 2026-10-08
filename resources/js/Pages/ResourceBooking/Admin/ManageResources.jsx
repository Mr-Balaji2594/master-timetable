import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Modal, Form, Row, Col, Badge, Table, Alert } from 'react-bootstrap'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import FlashAlert from '../../../Components/FlashAlert'
import AuthenticatedLayout from '../../../Layouts/Authenticated'

const RESOURCE_TYPES = [
    { value: 'auditorium', label: 'Auditorium' },
    { value: 'smart_room', label: 'Smart Room' },
    { value: 'handheld_projector', label: 'Handheld Projector' },
]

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

    const handleDelete = (resource) => {
        if (confirm(`Delete "${resource.name}"? This cannot be undone.`)) {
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

    return (
        <AuthenticatedLayout>
            <Head title="Resource Management - Master Timetable" />

            <FlashAlert />

            <Card>
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h5 className="mb-0">Campus Resources Management</h5>
                        <Button onClick={openCreate}>
                            <i className="bi bi-plus-lg me-1"></i>Add Resource
                        </Button>
                    </div>

                    {Object.entries(groupedByType).map(([type, items]) => (
                        <div key={type} className="mb-4">
                            <h6 className="text-muted mb-2">
                                <i className="bi bi-tag me-1"></i>
                                {RESOURCE_TYPES.find(t => t.value === type)?.label || type}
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
                                            <td>{resource.available_count}</td>
                                            <td>
                                                {resource.is_active ? (
                                                    <Badge bg="success">Active</Badge>
                                                ) : (
                                                    <Badge bg="danger">Inactive</Badge>
                                                )}
                                            </td>
                                            <td>
                                                <div className="d-flex gap-1">
                                                    <Button size="sm" variant="outline-primary" onClick={() => openEdit(resource)}>
                                                        <i className="bi bi-pencil-square"></i>
                                                    </Button>
                                                    <Button size="sm" variant="outline-danger" onClick={() => handleDelete(resource)}>
                                                        <i className="bi bi-trash"></i>
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </div>
                    ))}

                    {resources.length === 0 && (
                        <Alert variant="info">No resources found. Click "Add Resource" to create one.</Alert>
                    )}
                </Card.Body>
            </Card>

            {/* Create/Edit Modal */}
            <Modal show={show} onHide={() => setShow(false)}>
                <Modal.Header closeButton>
                    <Modal.Title>{edit ? 'Edit' : 'Add'} Resource</Modal.Title>
                </Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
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
                            <div className="border rounded p-2 bg-light">
                                <small className="text-muted">
                                    <strong>Current Units:</strong>{' '}
                                    {edit.units?.map(u => (
                                        <Badge key={u.id} bg={statusBadge(u.status)} className="me-1">
                                            {u.unit_number}
                                        </Badge>
                                    ))}
                                </small>
                            </div>
                        )}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setShow(false)}>Cancel</Button>
                        <Button type="submit" variant="primary">{edit ? 'Update' : 'Create'}</Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    )
}
