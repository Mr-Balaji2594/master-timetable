import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Modal, Form, Badge, Row, Col } from 'react-bootstrap'
import { useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Select2 from '../../Components/Select2'
import Select2Field from '../../Components/Select2Field'
import DataTable from '../../Components/DataTable'
import FormErrors from '../../Components/FormErrors'
import FlashAlert from '../../Components/FlashAlert'
import { showConfirm } from '../../Helpers/sweetAlert'
import AuthenticatedLayout from '../../Layouts/Authenticated'

const schema = z.object({
    subject_id: z.string().min(1, 'Subject is required'),
    class_ids: z.array(z.number()).min(1, 'Select at least one class'),
})

export default function Index({ commonSubjects, commonSubjectOptions, classes }) {
    const { auth, flash } = usePage().props
    const user = auth?.user
    const canAllocate = ['admin', 'principal'].includes(user?.role)
    const [show, setShow] = useState(false)
    const [edit, setEdit] = useState(null)
    const [statusFilter, setStatusFilter] = useState('')
    const [deptFilter, setDeptFilter] = useState('')
    const [classSearch, setClassSearch] = useState('')

    const defaults = { subject_id: '', class_ids: [] }
    const { control, handleSubmit, reset, watch, setValue, setError, formState: { errors } } = useForm({
        resolver: zodResolver(schema), defaultValues: defaults
    })
    const class_ids = watch('class_ids')

    const openAllocate = () => { setEdit(null); reset(defaults); setClassSearch(''); setShow(true) }
    const openEdit = (a) => {
        reset({
            subject_id: String(a.subject_id),
            class_ids: a.class_ids,
        })
        setEdit(a)
        setClassSearch('')
        setShow(true)
    }
    const handleClassToggle = (id) => {
        setValue('class_ids',
            class_ids.includes(id) ? class_ids.filter(c => c !== id) : [...class_ids, id],
            { shouldValidate: true }
        )
    }
    const submit = handleSubmit((formData) => {
        const done = () => { setShow(false); setEdit(null); reset(defaults) }
        const onError = (serverErrors) => Object.entries(serverErrors).forEach(([k, msgs]) => setError(k, { message: Array.isArray(msgs) ? msgs[0] : msgs }))
        if (edit) {
            router.put(`/common-papers/allocate/${edit.slot_ids[0]}`, formData, { onSuccess: done, onError, preserveState: true })
        } else {
            router.post('/common-papers/allocate', formData, { onSuccess: done, onError, preserveState: true })
        }
    })
    const del = async (a) => {
        const result = await showConfirm('Delete Allocation?', 'Remove this common paper allocation?')
        if (result.isConfirmed) router.delete(`/common-papers/allocate/${a.slot_ids[0]}`)
    }

    const departmentOptions = useMemo(() => {
        const depts = new Set()
        ;(commonSubjects || []).forEach((s) => {
            if (s.department?.name) depts.add(s.department.name)
        })
        return Array.from(depts)
            .sort()
            .map((name) => ({ value: name, label: name }))
    }, [commonSubjects])

    const stats = useMemo(() => {
        const list = commonSubjects || []
        const allocated = list.filter((s) => s.is_allocated).length
        const unallocated = list.length - allocated
        const totalClassLinks = list.reduce(
            (sum, s) =>
                sum +
                (s.allocations || []).reduce(
                    (aSum, a) => aSum + (a.classes?.length || 0),
                    0
                ),
            0
        )
        return {
            total: list.length,
            allocated,
            unallocated,
            totalClassLinks,
        }
    }, [commonSubjects])

    const filteredSubjects = useMemo(() => {
        return (commonSubjects || []).filter((s) => {
            if (statusFilter === 'allocated' && !s.is_allocated) return false
            if (statusFilter === 'unallocated' && s.is_allocated) return false
            if (deptFilter && s.department?.name !== deptFilter) return false
            return true
        })
    }, [commonSubjects, statusFilter, deptFilter])

    const hasActiveFilters = Boolean(statusFilter || deptFilter)

    const groupedClasses = useMemo(() => {
        const q = classSearch.trim().toLowerCase()
        const list = (classes || []).filter((c) => {
            if (!q) return true
            return `${c.name || ''} ${c.department?.name || ''} ${c.year || ''}`
                .toLowerCase()
                .includes(q)
        })
        const groups = new Map()
        list.forEach((c) => {
            const dept = c.department?.name || 'Unassigned'
            if (!groups.has(dept)) groups.set(dept, [])
            groups.get(dept).push(c)
        })
        return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
    }, [classes, classSearch])

    const visibleClassIds = useMemo(
        () => groupedClasses.flatMap(([, items]) => items.map((c) => c.id)),
        [groupedClasses]
    )

    const allVisibleSelected =
        visibleClassIds.length > 0 &&
        visibleClassIds.every((id) => class_ids.includes(id))

    const toggleAllVisible = () => {
        const next = allVisibleSelected
            ? class_ids.filter((id) => !visibleClassIds.includes(id))
            : [...new Set([...class_ids, ...visibleClassIds])]
        setValue('class_ids', next, { shouldValidate: true })
    }

    const selectedClasses = (classes || []).filter((c) => class_ids.includes(c.id))

    const columns = useMemo(() => [
        {
            header: 'Subject',
            accessorKey: 'name',
            cell: ({ row }) => (
                <div className="fw-semibold text-dark">{row.original.name}</div>
            ),
        },
        {
            header: 'Code',
            accessorKey: 'code',
            cell: ({ row }) => (
                <Badge bg="light" text="dark" className="border font-monospace">
                    {row.original.code}
                </Badge>
            ),
        },
        {
            header: 'Department',
            accessorKey: 'department.name',
            cell: ({ row }) =>
                row.original.department?.name ? (
                    <Badge
                        bg="primary"
                        className="bg-opacity-10 text-primary border border-primary border-opacity-25 fw-medium"
                    >
                        {row.original.department.name}
                    </Badge>
                ) : (
                    <span className="text-muted">—</span>
                ),
        },
        {
            header: 'Status',
            id: 'status',
            cell: ({ row }) =>
                row.original.is_allocated ? (
                    <Badge bg="success" className="d-inline-flex align-items-center gap-1">
                        <i className="bi bi-check-circle"></i>Allocated
                    </Badge>
                ) : (
                    <Badge bg="warning" text="dark" className="d-inline-flex align-items-center gap-1">
                        <i className="bi bi-clock"></i>Not Allocated
                    </Badge>
                ),
        },
        {
            header: 'Allocations',
            id: 'allocations',
            enableSorting: false,
            cell: ({ row }) => {
                if (!row.original.is_allocated) {
                    return <span className="text-muted small">No classes assigned</span>
                }
                return row.original.allocations?.map((a, i) => (
                    <div
                        key={i}
                        className="d-flex justify-content-between align-items-start gap-2 mb-1 p-1.5 rounded bg-light border"
                    >
                        <div className="d-flex flex-wrap align-items-center gap-1">
                            <Badge bg="dark" className="me-1" style={{ fontSize: '10px' }}>
                                {a.classes?.length || 0} {a.classes?.length === 1 ? 'class' : 'classes'}
                            </Badge>
                            {a.classes?.map((c, idx) => (
                                <Badge
                                    key={idx}
                                    bg="light"
                                    text="dark"
                                    className="border fw-normal"
                                    style={{ fontSize: '11px' }}
                                >
                                    {c.name}
                                </Badge>
                            ))}
                        </div>
                        {canAllocate && (
                            <div className="d-flex gap-1 flex-shrink-0">
                                <Button
                                    size="sm"
                                    variant="outline-primary"
                                    title="Edit allocation"
                                    onClick={() => openEdit(a)}
                                >
                                    <i className="bi bi-pencil-square"></i>
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline-danger"
                                    title="Delete allocation"
                                    onClick={() => del(a)}
                                >
                                    <i className="bi bi-trash"></i>
                                </Button>
                            </div>
                        )}
                    </div>
                ))
            },
        },
    ], [canAllocate])

    return (
        <AuthenticatedLayout>
            <Head title="Common Papers - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                    <h4 className="fw-bold mb-1">
                        <i className="bi bi-journals me-2 text-primary"></i>
                        Common Papers
                    </h4>
                    <p className="text-muted small mb-0">
                        Manage shared common paper subjects and their combined class allocations across departments.
                    </p>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    {hasActiveFilters && (
                        <Button
                            variant="outline-secondary"
                            size="sm"
                            onClick={() => {
                                setStatusFilter('')
                                setDeptFilter('')
                            }}
                        >
                            <i className="bi bi-x-circle me-1"></i>Clear Filters
                        </Button>
                    )}
                    {canAllocate && (
                        <Button size="sm" onClick={openAllocate}>
                            <i className="bi bi-plus-lg me-1"></i>Allocate Common Paper
                        </Button>
                    )}
                </div>
            </div>

            <Row className="g-3 mb-3">
                <Col xs={6} md={3}>
                    <Card
                        className={`stat-card h-100 ${statusFilter === '' ? 'border border-primary border-2' : ''}`}
                        role="button"
                        onClick={() => setStatusFilter('')}
                    >
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-primary bg-opacity-10 text-primary">
                                <i className="bi bi-journals"></i>
                            </div>
                            <div className="stat-value">{stats.total}</div>
                            <p className="stat-label mb-0">Total Common Papers</p>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card
                        className={`stat-card h-100 ${statusFilter === 'allocated' ? 'border border-success border-2' : ''}`}
                        role="button"
                        onClick={() =>
                            setStatusFilter((prev) => (prev === 'allocated' ? '' : 'allocated'))
                        }
                    >
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-success bg-opacity-10 text-success">
                                <i className="bi bi-check-circle"></i>
                            </div>
                            <div className="stat-value">{stats.allocated}</div>
                            <p className="stat-label mb-0">Allocated Papers</p>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card
                        className={`stat-card h-100 ${statusFilter === 'unallocated' ? 'border border-warning border-2' : ''}`}
                        role="button"
                        onClick={() =>
                            setStatusFilter((prev) => (prev === 'unallocated' ? '' : 'unallocated'))
                        }
                    >
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-warning bg-opacity-10 text-warning">
                                <i className="bi bi-exclamation-circle"></i>
                            </div>
                            <div className="stat-value">{stats.unallocated}</div>
                            <p className="stat-label mb-0">Pending Allocation</p>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="stat-card h-100">
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-info bg-opacity-10 text-info">
                                <i className="bi bi-diagram-3"></i>
                            </div>
                            <div className="stat-value">{stats.totalClassLinks}</div>
                            <p className="stat-label mb-0">Combined Class Links</p>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <Row className="g-2 align-items-center mb-3">
                        <Col md={4}>
                            <Select2
                                value={deptFilter}
                                onChange={(v) => setDeptFilter(v || '')}
                                options={departmentOptions}
                                placeholder="All Departments"
                            />
                        </Col>
                        <Col md={8} className="d-flex flex-wrap align-items-center gap-2">
                            <span className="text-muted small fw-semibold me-1">
                                <i className="bi bi-funnel me-1"></i>Status:
                            </span>
                            {[
                                { value: '', label: `All (${stats.total})` },
                                { value: 'allocated', label: `Allocated (${stats.allocated})` },
                                { value: 'unallocated', label: `Not Allocated (${stats.unallocated})` },
                            ].map((opt) => (
                                <Button
                                    key={opt.value || 'all'}
                                    size="sm"
                                    variant={statusFilter === opt.value ? 'primary' : 'outline-secondary'}
                                    className="rounded-pill px-3 py-0"
                                    style={{ fontSize: '12px', lineHeight: '24px' }}
                                    onClick={() => setStatusFilter(opt.value)}
                                >
                                    {opt.label}
                                </Button>
                            ))}
                        </Col>
                    </Row>
                    <DataTable data={filteredSubjects} columns={columns} searchable />
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => setShow(false)} size="lg">
                <Modal.Header closeButton><Modal.Title>{edit ? 'Edit' : 'Allocate'} Common Paper</Modal.Title></Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        <Select2Field
                            name="subject_id"
                            label="Subject"
                            control={control}
                            errors={errors}
                            options={commonSubjectOptions?.map(s => ({ value: s.id, label: `${s.name} (${s.code})` }))}
                            isClearable={false}
                            isDisabled={!!edit}
                        />
                        {edit && (
                            <div className="small text-muted mb-2">
                                <i className="bi bi-lock me-1"></i>
                                The subject cannot be changed while editing an allocation.
                            </div>
                        )}
                        <Form.Group className="mb-2">
                            <div className="d-flex justify-content-between align-items-center mb-1">
                                <Form.Label className="mb-0">Select Classes</Form.Label>
                                <span className="small text-muted">
                                    {class_ids.length} selected
                                </span>
                            </div>
                            <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                                <Form.Control
                                    size="sm"
                                    style={{ maxWidth: 300 }}
                                    placeholder="Search class, department or year..."
                                    value={classSearch}
                                    onChange={(e) => setClassSearch(e.target.value)}
                                />
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline-secondary"
                                    onClick={toggleAllVisible}
                                    disabled={visibleClassIds.length === 0}
                                >
                                    {allVisibleSelected ? 'Clear visible' : 'Select all visible'}
                                </Button>
                            </div>
                            {errors.class_ids && (
                                <div className="invalid-feedback d-block mb-1">
                                    {errors.class_ids.message}
                                </div>
                            )}
                            <div style={{ maxHeight: 220, overflowY: 'auto' }} className="mb-2 border rounded p-2">
                                {groupedClasses.length === 0 && (
                                    <div className="text-muted small">
                                        No classes match your search.
                                    </div>
                                )}
                                {groupedClasses.map(([dept, items]) => (
                                    <div key={dept} className="mb-2">
                                        <div className="small fw-semibold text-muted mb-1">
                                            <i className="bi bi-diagram-3 me-1"></i>
                                            {dept}
                                        </div>
                                        {items.map((c) => (
                                            <Form.Check
                                                key={c.id}
                                                type="checkbox"
                                                label={`${c.name}${c.year ? ` - ${c.year}` : ''}`}
                                                checked={class_ids.includes(c.id)}
                                                onChange={() => handleClassToggle(c.id)}
                                            />
                                        ))}
                                    </div>
                                ))}
                            </div>
                            {selectedClasses.length > 0 && (
                                <div className="d-flex flex-wrap gap-1">
                                    {selectedClasses.map((c) => (
                                        <Badge key={c.id} bg="light" text="dark" className="border fw-normal">
                                            {c.name}{c.year ? ` - ${c.year}` : ''}
                                            <i
                                                className="bi bi-x ms-1"
                                                role="button"
                                                aria-label={`Remove ${c.name}`}
                                                onClick={() => handleClassToggle(c.id)}
                                            ></i>
                                        </Badge>
                                    ))}
                                </div>
                            )}
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setShow(false)}>Cancel</Button>
                        {edit && <Button variant="outline-danger" onClick={() => { del(edit); setShow(false) }}>Delete</Button>}
                        <Button type="submit" variant="primary">{edit ? 'Update' : 'Allocate'}</Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    )
}
