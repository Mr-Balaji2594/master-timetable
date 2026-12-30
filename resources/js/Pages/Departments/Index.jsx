import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Modal, Form, Row, Col, Badge } from 'react-bootstrap'
import { useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import DataTable from '../../Components/DataTable'
import FormErrors from '../../Components/FormErrors'
import FormField from '../../Components/FormField'
import Select2Field from '../../Components/Select2Field'
import FlashAlert from '../../Components/FlashAlert'
import { showConfirm } from '../../Helpers/sweetAlert'
import AuthenticatedLayout from '../../Layouts/Authenticated'

const schema = z.object({
    name: z.string().min(1, 'Name is required'),
    code: z.string().min(1, 'Code is required'),
    hod_id: z.string().optional()
})

export default function Index({ departments, employees }) {
    const { auth, flash } = usePage().props
    const user = auth?.user
    const [show, setShow] = useState(false)
    const [edit, setEdit] = useState(null)
    const [hodFilter, setHodFilter] = useState('all')
    const defaults = { name: '', code: '', hod_id: '' }
    const { control, handleSubmit, reset, setError, formState: { errors } } = useForm({
        resolver: zodResolver(schema), defaultValues: defaults
    })

    const canManage = ['admin', 'principal'].includes(user?.role)
    const scopedDepartments = useMemo(
        () => (user?.role === 'hod' ? departments.filter(d => d.id === user?.department_id) : departments),
        [departments, user?.role, user?.department_id]
    )

    const stats = useMemo(() => {
        const total = scopedDepartments.length
        const assigned = scopedDepartments.filter(d => Boolean(d.hod_id || d.hod?.name)).length
        const pending = total - assigned
        const totalStaff = scopedDepartments.reduce((sum, d) => sum + (Number(d.employees_count) || 0), 0)
        return { total, assigned, pending, totalStaff }
    }, [scopedDepartments])

    const filtered = useMemo(() => {
        if (hodFilter === 'assigned') return scopedDepartments.filter(d => Boolean(d.hod_id || d.hod?.name))
        if (hodFilter === 'pending') return scopedDepartments.filter(d => !(d.hod_id || d.hod?.name))
        return scopedDepartments
    }, [scopedDepartments, hodFilter])

    const hodOptions = useMemo(
        () => employees?.map(e => ({ value: String(e.id), label: e.name })) || [],
        [employees]
    )

    const toggleFilter = (key) => {
        setHodFilter(prev => (prev === key ? 'all' : key))
    }

    const openCreate = () => { reset(defaults); setEdit(null); setShow(true) }
    const openEdit = (d) => { reset({ name: d.name, code: d.code, hod_id: String(d.hod_id || '') }); setEdit(d); setShow(true) }
    const submit = handleSubmit((formData) => {
        const done = () => { setShow(false); setEdit(null); reset({ name: '', code: '', hod_id: '' }) }
        const onError = (serverErrors) => Object.entries(serverErrors).forEach(([k, msgs]) => setError(k, { message: Array.isArray(msgs) ? msgs[0] : msgs }))
        edit ? router.put(`/departments/${edit.id}`, formData, { onSuccess: done, onError, preserveState: true })
            : router.post('/departments', formData, { onSuccess: done, onError, preserveState: true })
    })
    const handleDelete = async (dept) => {
        const result = await showConfirm('Delete Department?', `Delete department ${dept.name}? This cannot be undone.`)
        if (result.isConfirmed) router.delete(`/departments/${dept.id}`)
    }

    const columns = useMemo(() => [
        {
            header: 'Department',
            accessorKey: 'name',
            cell: ({ row }) => (
                <div className="d-flex align-items-center gap-2">
                    <span
                        className="d-inline-flex align-items-center justify-content-center rounded bg-primary bg-opacity-10 text-primary"
                        style={{ width: 32, height: 32, flexShrink: 0 }}
                    >
                        <i className="bi bi-building"></i>
                    </span>
                    <span className="fw-semibold text-dark">{row.original.name}</span>
                </div>
            ),
        },
        {
            header: 'Code',
            accessorKey: 'code',
            cell: ({ getValue }) => (
                <Badge bg="light" text="dark" className="border font-monospace px-2 py-1" style={{ fontSize: '12px' }}>
                    {getValue()}
                </Badge>
            ),
        },
        {
            header: 'HOD',
            accessorKey: 'hod.name',
            cell: ({ getValue }) => {
                const hodName = getValue()
                return hodName ? (
                    <Badge bg="success" className="bg-opacity-10 text-success border border-success-subtle px-2 py-1" style={{ fontSize: '12px' }}>
                        <i className="bi bi-person-check me-1"></i>
                        {hodName}
                    </Badge>
                ) : (
                    <Badge bg="warning" text="dark" className="bg-opacity-25 border border-warning-subtle px-2 py-1" style={{ fontSize: '12px' }}>
                        <i className="bi bi-exclamation-circle me-1"></i>
                        Pending HOD
                    </Badge>
                )
            },
        },
        {
            header: 'Staff Count',
            accessorKey: 'employees_count',
            cell: ({ getValue }) => {
                const count = getValue() ?? 0
                return (
                    <Badge
                        bg={count > 0 ? 'info' : 'secondary'}
                        className={`bg-opacity-10 ${count > 0 ? 'text-info border-info-subtle' : 'text-secondary border-secondary-subtle'} border px-2 py-1`}
                        style={{ fontSize: '12px' }}
                    >
                        <i className="bi bi-people me-1"></i>
                        {count} {count === 1 ? 'member' : 'members'}
                    </Badge>
                )
            },
        },
        {
            header: 'Actions',
            id: 'actions',
            enableSorting: false,
            cell: ({ row }) => (
                <div className="d-flex gap-1 align-items-center">
                    {canManage && (
                        <Button size="sm" variant="outline-primary" onClick={() => openEdit(row.original)} title="Edit Department">
                            <i className="bi bi-pencil-square"></i>
                        </Button>
                    )}
                    {canManage && (
                        <Button size="sm" variant="outline-danger" onClick={() => handleDelete(row.original)} title="Delete Department">
                            <i className="bi bi-trash"></i>
                        </Button>
                    )}
                </div>
            ),
        },
    ], [canManage])

    const kpiCards = [
        {
            key: 'all',
            label: 'Total Departments',
            value: stats.total,
            icon: 'bi-building',
            color: 'primary',
            clickable: true,
        },
        {
            key: 'assigned',
            label: 'HOD Assigned',
            value: stats.assigned,
            icon: 'bi-person-check',
            color: 'success',
            clickable: true,
        },
        {
            key: 'pending',
            label: 'Pending HOD',
            value: stats.pending,
            icon: 'bi-person-exclamation',
            color: 'warning',
            clickable: true,
        },
        {
            key: 'staff',
            label: 'Total Staff',
            value: stats.totalStaff,
            icon: 'bi-people',
            color: 'info',
            clickable: false,
        },
    ]

    return (
        <AuthenticatedLayout>
            <Head title="Departments - Master Timetable" />

            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                    <h4 className="mb-1 fw-bold d-flex align-items-center gap-2">
                        <i className="bi bi-building text-primary"></i>
                        Departments
                    </h4>
                    <p className="text-muted mb-0 small">
                        Manage academic departments, short codes, and Head of Department (HOD) assignments.
                    </p>
                </div>
                {canManage && (
                    <Button onClick={openCreate} variant="primary">
                        <i className="bi bi-plus-lg me-1"></i>Add Department
                    </Button>
                )}
            </div>

            <Row className="g-3 mb-3">
                {kpiCards.map((card) => {
                    const isActive = card.clickable && hodFilter === card.key
                    return (
                        <Col xs={6} md={3} key={card.key}>
                            <Card
                                className={`h-100 border ${isActive ? `border-${card.color} shadow-sm` : 'border-light-subtle'}`}
                                style={{
                                    cursor: card.clickable ? 'pointer' : 'default',
                                    transition: 'all 0.15s ease-in-out',
                                }}
                                onClick={card.clickable ? () => toggleFilter(card.key) : undefined}
                            >
                                <Card.Body className="d-flex align-items-center justify-content-between py-3">
                                    <div>
                                        <div className="text-muted small fw-medium">{card.label}</div>
                                        <div className="fs-4 fw-bold mt-1">{card.value}</div>
                                    </div>
                                    <div
                                        className={`d-flex align-items-center justify-content-center rounded-circle bg-${card.color} bg-opacity-10 text-${card.color}`}
                                        style={{ width: 44, height: 44 }}
                                    >
                                        <i className={`bi ${card.icon} fs-5`}></i>
                                    </div>
                                </Card.Body>
                            </Card>
                        </Col>
                    )
                })}
            </Row>

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <Button
                                size="sm"
                                variant={hodFilter === 'all' ? 'primary' : 'outline-secondary'}
                                className="rounded-pill px-3"
                                onClick={() => setHodFilter('all')}
                            >
                                All ({stats.total})
                            </Button>
                            <Button
                                size="sm"
                                variant={hodFilter === 'assigned' ? 'success' : 'outline-secondary'}
                                className="rounded-pill px-3"
                                onClick={() => setHodFilter('assigned')}
                            >
                                <i className="bi bi-person-check me-1"></i>
                                HOD Assigned ({stats.assigned})
                            </Button>
                            <Button
                                size="sm"
                                variant={hodFilter === 'pending' ? 'warning' : 'outline-secondary'}
                                className="rounded-pill px-3"
                                onClick={() => setHodFilter('pending')}
                            >
                                <i className="bi bi-person-exclamation me-1"></i>
                                Pending HOD ({stats.pending})
                            </Button>
                        </div>
                        {hodFilter !== 'all' && (
                            <Button
                                size="sm"
                                variant="link"
                                className="text-decoration-none p-0"
                                onClick={() => setHodFilter('all')}
                            >
                                <i className="bi bi-x-circle me-1"></i>Clear filter
                            </Button>
                        )}
                    </div>
                    <DataTable data={filtered} columns={columns} searchable />
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => setShow(false)}>
                <Modal.Header closeButton><Modal.Title>{edit ? 'Edit' : 'Create'} Department</Modal.Title></Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        <FormField name="name" label="Name" control={control} errors={errors} />
                        <FormField name="code" label="Code" control={control} errors={errors} />
                        <Select2Field name="hod_id" label="HOD" control={control} errors={errors}
                            options={hodOptions} placeholder="Select HOD" isClearable />
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setShow(false)}>Cancel</Button>
                        <Button type="submit" variant="primary">Save</Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    )
}
