import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Modal, Form, Row, Col, Badge, Table, Alert, InputGroup } from 'react-bootstrap'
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
    const [typeFilter, setTypeFilter] = useState('all')
    const [statusFilter, setStatusFilter] = useState('all')
    const [search, setSearch] = useState('')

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
            router.put(`/resources/${edit.id}`, data, { onSuccess: done, preserveScroll: true })
        } else {
            router.post('/resources', data, { onSuccess: done, preserveScroll: true })
        }
    })

    const handleDelete = async (resource) => {
        const result = await showConfirm(
            'Delete Resource?',
            `Delete resource "${resource.name}"? This cannot be undone.`,
        )
        if (result.isConfirmed) {
            router.delete(`/resources/${resource.id}`, { preserveScroll: true })
        }
    }

    const statusBadge = (status) => {
        const map = { available: 'success', booked: 'warning', maintenance: 'info', unavailable: 'danger' }
        return map[status] || 'secondary'
    }

    const availableTypes = useMemo(() => {
        const counts = resources.reduce((acc, r) => {
            acc[r.resource_type] = (acc[r.resource_type] || 0) + 1
            return acc
        }, {})
        const known = RESOURCE_TYPES.filter(t => counts[t.value]).map(t => ({ ...t, count: counts[t.value] }))
        const extra = Object.keys(counts)
            .filter(k => !RESOURCE_TYPES.some(t => t.value === k))
            .map(k => ({ ...typeMeta(k), count: counts[k] }))
        return [...known, ...extra]
    }, [resources])

    const filteredResources = useMemo(() => {
        const q = search.trim().toLowerCase()
        return resources.filter((r) => {
            if (typeFilter !== 'all' && r.resource_type !== typeFilter) return false
            if (statusFilter === 'active' && !r.is_active) return false
            if (statusFilter === 'inactive' && r.is_active) return false
            if (statusFilter === 'available' && (r.available_count || 0) <= 0) return false
            if (statusFilter === 'unavailable' && (r.available_count || 0) > 0) return false
            if (q) {
                const hay = `${r.name || ''} ${r.description || ''} ${typeMeta(r.resource_type).label}`.toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })
    }, [resources, typeFilter, statusFilter, search])

    const groupedByType = useMemo(() => {
        return filteredResources.reduce((acc, r) => {
            if (!acc[r.resource_type]) acc[r.resource_type] = []
            acc[r.resource_type].push(r)
            return acc
        }, {})
    }, [filteredResources])

    const totalUnits = useMemo(() => resources.reduce((sum, r) => sum + (r.units_count || 0), 0), [resources])
    const totalAvailable = useMemo(() => resources.reduce((sum, r) => sum + (r.available_count || 0), 0), [resources])
    const activeCount = useMemo(() => resources.filter(r => r.is_active).length, [resources])
    const inactiveCount = resources.length - activeCount
    const categoryCount = useMemo(() => new Set(resources.map(r => r.resource_type)).size, [resources])

    const hasActiveFilters = typeFilter !== 'all' || statusFilter !== 'all' || search.trim() !== ''
    const resetFilters = () => {
        setTypeFilter('all')
        setStatusFilter('all')
        setSearch('')
    }

    const stats = [
        {
            key: 'all',
            label: 'Total Resources',
            sublabel: `${totalUnits} total units`,
            value: resources.length,
            icon: 'building',
            bg: '#ede9fe',
            color: '#7c3aed',
            active: statusFilter === 'all' && typeFilter === 'all',
            onClick: resetFilters,
        },
        {
            key: 'active',
            label: 'Available / Active',
            sublabel: `${totalAvailable} units available`,
            value: activeCount,
            icon: 'check2-circle',
            bg: '#d1fae5',
            color: '#059669',
            active: statusFilter === 'active',
            onClick: () => setStatusFilter(prev => prev === 'active' ? 'all' : 'active'),
        },
        {
            key: 'inactive',
            label: 'Unavailable / Inactive',
            sublabel: `${Math.max(0, totalUnits - totalAvailable)} units unavailable`,
            value: inactiveCount,
            icon: 'tools',
            bg: '#fee2e2',
            color: '#dc2626',
            active: statusFilter === 'inactive',
            onClick: () => setStatusFilter(prev => prev === 'inactive' ? 'all' : 'inactive'),
        },
        {
            key: 'capacity',
            label: 'Categories & Capacity',
            sublabel: `${totalUnits} total unit capacity`,
            value: categoryCount,
            icon: 'grid-3x3-gap',
            bg: '#dbeafe',
            color: '#2563eb',
            active: false,
            onClick: () => setTypeFilter('all'),
        },
    ]

    return (
        <AuthenticatedLayout>
            <Head title="Resource Management - Master Timetable" />

            <FlashAlert message={props.flash?.success} />
            <FlashAlert message={props.flash?.error} variant="danger" />

            {/* Page Header */}
            <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
                <div>
                    <h4 className="mb-1 fw-bold">
                        <i className="bi bi-box-seam me-2 text-primary"></i>
                        Campus Resources Management
                    </h4>
                    <p className="text-muted small mb-0">
                        Manage auditoriums, smart rooms, equipment inventory, and unit availability across campus.
                    </p>
                </div>
                <div className="d-flex align-items-center gap-2">
                    {hasActiveFilters && (
                        <Button variant="outline-secondary" size="sm" onClick={resetFilters}>
                            <i className="bi bi-x-circle me-1"></i>Reset Filters
                        </Button>
                    )}
                    <Button onClick={openCreate}>
                        <i className="bi bi-plus-lg me-1"></i>Add Resource
                    </Button>
                </div>
            </div>

            {/* Clickable KPI Summary Stats */}
            <Row className="mb-4 g-3">
                {stats.map(s => (
                    <Col xs={6} md={3} key={s.key}>
                        <Card
                            className={`stat-card text-center h-100 ${s.active ? 'border-primary shadow-sm' : ''}`}
                            style={{
                                cursor: 'pointer',
                                transition: 'transform 150ms ease, box-shadow 150ms ease',
                                ...(s.active ? { outline: '2px solid #4f46e5', background: '#f8faff' } : {}),
                            }}
                            onClick={s.onClick}
                            role="button"
                            title={`Filter by ${s.label}`}
                        >
                            <Card.Body>
                                <div className="stat-icon" style={{ background: s.bg, color: s.color }}>
                                    <i className={`bi bi-${s.icon}`}></i>
                                </div>
                                <div className="stat-value">{s.value}</div>
                                <div className="stat-label fw-semibold">{s.label}</div>
                                <div className="text-muted" style={{ fontSize: '11.5px' }}>{s.sublabel}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                ))}
            </Row>

            <Card>
                <Card.Body>
                    {/* Filter Toolbar */}
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 pb-3 border-bottom">
                        <div className="d-flex flex-wrap align-items-center gap-1">
                            <Button
                                size="sm"
                                variant={typeFilter === 'all' ? 'primary' : 'outline-secondary'}
                                className="rounded-pill"
                                onClick={() => setTypeFilter('all')}
                            >
                                All Types <Badge bg={typeFilter === 'all' ? 'light' : 'secondary'} text={typeFilter === 'all' ? 'dark' : undefined} pill className="ms-1">{resources.length}</Badge>
                            </Button>
                            {availableTypes.map(t => (
                                <Button
                                    key={t.value}
                                    size="sm"
                                    variant={typeFilter === t.value ? 'primary' : 'outline-secondary'}
                                    className="rounded-pill"
                                    onClick={() => setTypeFilter(prev => prev === t.value ? 'all' : t.value)}
                                >
                                    <i className={`bi bi-${t.icon} me-1`}></i>
                                    {t.label}
                                    <Badge bg={typeFilter === t.value ? 'light' : 'secondary'} text={typeFilter === t.value ? 'dark' : undefined} pill className="ms-1">{t.count}</Badge>
                                </Button>
                            ))}
                        </div>

                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <Form.Select
                                size="sm"
                                style={{ width: 'auto', minWidth: '175px' }}
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                aria-label="Filter by availability"
                            >
                                <option value="all">All Status & Availability</option>
                                <option value="active">Active Only</option>
                                <option value="inactive">Inactive Only</option>
                                <option value="available">Has Available Units</option>
                                <option value="unavailable">No Available Units (0)</option>
                            </Form.Select>

                            <InputGroup size="sm" style={{ width: '230px' }}>
                                <InputGroup.Text className="bg-white">
                                    <i className="bi bi-search text-muted"></i>
                                </InputGroup.Text>
                                <Form.Control
                                    type="text"
                                    placeholder="Search resources..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                                {search && (
                                    <Button variant="outline-secondary" onClick={() => setSearch('')}>
                                        <i className="bi bi-x"></i>
                                    </Button>
                                )}
                            </InputGroup>
                        </div>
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
                                    <span className="fw-semibold">{meta.label}</span>
                                    <Badge bg="secondary" pill className="ms-1">{items.length}</Badge>
                                </h6>
                                <Table responsive hover size="sm" className="align-middle">
                                    <thead className="table-light">
                                        <tr>
                                            <th>Name</th>
                                            <th>Description</th>
                                            <th>Units</th>
                                            <th>Available</th>
                                            <th>Status</th>
                                            <th className="text-end">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map((resource) => {
                                            const avail = resource.available_count || 0
                                            const total = resource.units_count || 0
                                            const availBadge = avail === 0 ? 'danger' : avail < total ? 'warning' : 'success'
                                            return (
                                                <tr key={resource.id}>
                                                    <td>
                                                        <div className="fw-semibold">{resource.name}</div>
                                                    </td>
                                                    <td className="text-muted small">{resource.description || <span className="fst-italic">No description</span>}</td>
                                                    <td>
                                                        <Badge bg="light" text="dark" className="border">
                                                            {total} {total === 1 ? 'unit' : 'units'}
                                                        </Badge>
                                                    </td>
                                                    <td>
                                                        <Badge bg={availBadge} text={availBadge === 'warning' ? 'dark' : undefined} pill>
                                                            {avail} / {total}
                                                        </Badge>
                                                    </td>
                                                    <td>
                                                        {resource.is_active ? (
                                                            <Badge bg="success">
                                                                <i className="bi bi-check-circle me-1"></i>Active
                                                            </Badge>
                                                        ) : (
                                                            <Badge bg="danger">
                                                                <i className="bi bi-x-circle me-1"></i>Inactive
                                                            </Badge>
                                                        )}
                                                    </td>
                                                    <td className="text-end">
                                                        <div className="d-inline-flex gap-1">
                                                            <Button size="sm" variant="outline-primary" title="Edit" onClick={() => openEdit(resource)}>
                                                                <i className="bi bi-pencil-square"></i>
                                                            </Button>
                                                            <Button size="sm" variant="outline-danger" title="Delete" onClick={() => handleDelete(resource)}>
                                                                <i className="bi bi-trash"></i>
                                                            </Button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </Table>
                            </div>
                        )
                    })}

                    {resources.length === 0 ? (
                        <Alert variant="info" className="mb-0">No resources found. Click "Add Resource" to create one.</Alert>
                    ) : filteredResources.length === 0 && (
                        <Alert variant="light" className="border text-center mb-0 py-4">
                            <i className="bi bi-funnel text-muted fs-4 d-block mb-2"></i>
                            <div className="fw-semibold mb-1">No resources match the current filters</div>
                            <Button size="sm" variant="outline-primary" onClick={resetFilters}>
                                Clear Filters
                            </Button>
                        </Alert>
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
                        <FormErrors errors={errors} />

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
