import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Modal, Form, Row, Col, Badge } from 'react-bootstrap'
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
    employee_id: z.string().min(1, 'Employee is required'),
    subject_ids: z.array(z.number()).min(1, 'Select at least one subject')
})

export default function Index({ assignments, employees, subjects, departments }) {
    const { auth, flash } = usePage().props
    const user = auth?.user
    const [show, setShow] = useState(false)
    const [selectedDept, setSelectedDept] = useState('')
    const [selectedEmp, setSelectedEmp] = useState(user?.role === 'staff' ? user.id : '')
    const [selectedSubject, setSelectedSubject] = useState('')
    const [subjectSearch, setSubjectSearch] = useState('')

    const isStaff = !['admin', 'principal', 'vice_principal', 'hod'].includes(user?.role)
    const canAssign = ['admin', 'hod'].includes(user?.role)

    const visible = useMemo(
        () => (isStaff ? assignments.filter(s => s.employee_id === user.id) : assignments),
        [isStaff, assignments, user?.id]
    )

    const deptOptions = useMemo(() => {
        if (Array.isArray(departments) && departments.length > 0) {
            return departments.map(d => ({ value: d.name, label: d.name }))
        }
        const names = [...new Set(visible.map(a => a.employee?.department).filter(Boolean))]
        return names.sort().map(name => ({ value: name, label: name }))
    }, [departments, visible])

    const subjectOptions = useMemo(() => {
        return subjects.map(s => ({
            value: s.id,
            label: `${s.name} (${s.code})${s.department?.name ? ` — ${s.department.name}` : ''}`,
        }))
    }, [subjects])

    const filtered = useMemo(() => {
        return visible.filter(a => {
            if (selectedDept && a.employee?.department !== selectedDept && a.subject?.department?.name !== selectedDept) {
                return false
            }
            if (selectedEmp && a.employee_id != selectedEmp) {
                return false
            }
            if (selectedSubject && a.subject_id != selectedSubject) {
                return false
            }
            return true
        })
    }, [visible, selectedDept, selectedEmp, selectedSubject])

    const kpis = useMemo(() => ({
        totalAssignments: visible.length,
        uniqueStaff: new Set(visible.map(a => a.employee_id)).size,
        uniqueSubjects: new Set(visible.map(a => a.subject_id)).size,
    }), [visible])

    const hasActiveFilter = Boolean(selectedDept || (!isStaff && selectedEmp) || selectedSubject)
    const clearFilters = () => {
        setSelectedDept('')
        setSelectedEmp(isStaff ? user.id : '')
        setSelectedSubject('')
    }

    const defaults = { employee_id: user?.role === 'staff' ? user.id : '', subject_ids: [] }
    const { control, handleSubmit, reset, watch, setValue, setError, formState: { errors } } = useForm({
        resolver: zodResolver(schema), defaultValues: defaults
    })
    const subject_ids = watch('subject_ids')
    const formEmpId = watch('employee_id')

    const assignedEmpSubjectIds = useMemo(() => {
        if (!formEmpId) return []
        return assignments
            .filter(a => a.employee_id == formEmpId)
            .map(a => a.subject_id)
    }, [formEmpId, assignments])

    const subjectsByDept = useMemo(() => {
        const q = subjectSearch.trim().toLowerCase()
        const filteredSubjects = q
            ? subjects.filter(s => (s.name || '').toLowerCase().includes(q) || (s.code || '').toLowerCase().includes(q))
            : subjects
        const map = {}
        filteredSubjects.forEach(s => {
            const deptName = s.department?.name || 'Unknown'
            if (!map[deptName]) map[deptName] = []
            map[deptName].push(s)
        })
        return map
    }, [subjects, subjectSearch])

    const openAssign = (empId) => {
        reset({ ...defaults, employee_id: empId ?? '' })
        setSubjectSearch('')
        setShow(true)
    }

    const handleSubjToggle = (subjId) => {
        setValue('subject_ids',
            subject_ids.includes(subjId)
                ? subject_ids.filter(id => id !== subjId)
                : [...subject_ids, subjId],
            { shouldValidate: true }
        )
    }

    const submit = handleSubmit((formData) => {
        const done = () => { setShow(false); reset(defaults) }
        const onError = (serverErrors) => Object.entries(serverErrors).forEach(([k, msgs]) => setError(k, { message: Array.isArray(msgs) ? msgs[0] : msgs }))
        router.post('/staff-subjects', formData, { onSuccess: done, onError, preserveState: true })
    })

    const handleDelete = async (assignment) => {
        const result = await showConfirm('Remove Assignment?', `Remove ${assignment.subject?.name} from ${assignment.employee?.name}?`)
        if (result.isConfirmed) router.delete(`/staff-subjects/${assignment.id}`)
    }

    return (
        <AuthenticatedLayout>
            <Head title="Staff Subjects - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                    <h4 className="mb-1 fw-bold">
                        <i className="bi bi-journal-bookmark me-2 text-primary"></i>Subject Assignments
                    </h4>
                    <p className="text-muted mb-0 small">
                        Manage and track faculty-to-subject allocations across departments.
                    </p>
                </div>
                {canAssign && (
                    <Button onClick={() => openAssign('')}>
                        <i className="bi bi-plus-lg me-1"></i>Assign Subjects
                    </Button>
                )}
            </div>

            <Row className="g-3 mb-3">
                <Col md={4}>
                    <Card
                        className="stat-card h-100"
                        role="button"
                        onClick={clearFilters}
                        title="Click to show all assignments"
                    >
                        <Card.Body className="d-flex align-items-center gap-3">
                            <div className="stat-icon bg-primary bg-opacity-10 text-primary m-0 flex-shrink-0">
                                <i className="bi bi-collection"></i>
                            </div>
                            <div>
                                <div className="stat-value">{kpis.totalAssignments}</div>
                                <p className="stat-label">Total Assignments</p>
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col md={4}>
                    <Card className="stat-card h-100">
                        <Card.Body className="d-flex align-items-center gap-3">
                            <div className="stat-icon bg-success bg-opacity-10 text-success m-0 flex-shrink-0">
                                <i className="bi bi-people"></i>
                            </div>
                            <div>
                                <div className="stat-value">{kpis.uniqueStaff}</div>
                                <p className="stat-label">Unique Staff</p>
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col md={4}>
                    <Card className="stat-card h-100">
                        <Card.Body className="d-flex align-items-center gap-3">
                            <div className="stat-icon bg-info bg-opacity-10 text-info m-0 flex-shrink-0">
                                <i className="bi bi-book"></i>
                            </div>
                            <div>
                                <div className="stat-value">{kpis.uniqueSubjects}</div>
                                <p className="stat-label">Unique Subjects</p>
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <Row className="g-2 align-items-center mb-3">
                        {!isStaff && (
                            <>
                                <Col md={3}>
                                    <Select2
                                        value={selectedDept}
                                        onChange={v => setSelectedDept(v || '')}
                                        options={deptOptions}
                                        placeholder="All Departments"
                                    />
                                </Col>
                                <Col md={3}>
                                    <Select2
                                        value={selectedEmp}
                                        onChange={v => setSelectedEmp(v || '')}
                                        options={employees.map(e => ({ value: e.id, label: e.name }))}
                                        placeholder="All Employees"
                                    />
                                </Col>
                            </>
                        )}
                        <Col md={isStaff ? 4 : 3}>
                            <Select2
                                value={selectedSubject}
                                onChange={v => setSelectedSubject(v || '')}
                                options={subjectOptions}
                                placeholder="All Subjects"
                            />
                        </Col>
                        <Col className="d-flex align-items-center justify-content-md-end gap-2">
                            {hasActiveFilter && (
                                <Button size="sm" variant="outline-secondary" onClick={clearFilters}>
                                    <i className="bi bi-x-circle me-1"></i>Clear Filters
                                </Button>
                            )}
                            <Badge bg="light" text="dark" className="px-3 py-2 fw-medium">
                                Showing {filtered.length} of {visible.length}
                            </Badge>
                        </Col>
                    </Row>
                    <DataTable data={filtered} columns={[
                        {
                            header: 'Employee',
                            accessorKey: 'employee.name',
                            cell: ({ row }) => (
                                <div className="d-flex align-items-center gap-2">
                                    <span className="fw-semibold">{row.original.employee?.name}</span>
                                    {row.original.employee?.emp_id && (
                                        <Badge bg="light" text="dark" className="fw-normal">
                                            {row.original.employee.emp_id}
                                        </Badge>
                                    )}
                                </div>
                            ),
                        },
                        {
                            header: 'Department',
                            accessorKey: 'employee.department',
                            cell: ({ getValue }) => {
                                const val = getValue()
                                return val ? <Badge bg="secondary" className="fw-normal">{val}</Badge> : <span className="text-muted">-</span>
                            },
                        },
                        {
                            header: 'Subject',
                            accessorKey: 'subject.name',
                            cell: ({ row }) => (
                                <div className="d-flex align-items-center flex-wrap gap-2">
                                    <span>{row.original.subject?.name}</span>
                                    {row.original.subject?.code && (
                                        <Badge bg="primary">{row.original.subject.code}</Badge>
                                    )}
                                    {row.original.subject?.department?.name && (
                                        <Badge bg="info" text="dark" className="fw-normal">
                                            {row.original.subject.department.name}
                                        </Badge>
                                    )}
                                </div>
                            ),
                        },
                        { header: 'Actions', id: 'actions', enableSorting: false, cell: ({ row }) => (
                            canAssign ? (
                                <>
                                    <Button size="sm" variant="outline-primary" className="me-1" title="Edit employee subjects" onClick={() => openAssign(String(row.original.employee_id))}><i className="bi bi-pencil-square"></i></Button>
                                    <Button size="sm" variant="outline-danger" title="Remove assignment" onClick={() => handleDelete(row.original)}><i className="bi bi-trash"></i></Button>
                                </>
                            ) : null
                        )},
                    ]} searchable />
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => setShow(false)} size="lg">
                <Modal.Header closeButton><Modal.Title>Assign Subjects</Modal.Title></Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        {!isStaff && <Select2Field name="employee_id" label="Employee" control={control} errors={errors}
                            options={employees.map(e => ({ value: e.id, label: `${e.name} (${e.emp_id})` }))} isClearable={false} />}
                        <Form.Label>Subjects</Form.Label>
                        {errors.subject_ids && <div className="invalid-feedback d-block mb-1">{errors.subject_ids.message}</div>}
                        <Form.Control
                            type="search"
                            placeholder="Search subjects..."
                            value={subjectSearch}
                            onChange={e => setSubjectSearch(e.target.value)}
                            className="mb-3"
                        />
                        <div style={{ maxHeight: 400, overflowY: 'auto' }}>
                            {Object.entries(subjectsByDept).length > 0 ? Object.entries(subjectsByDept).map(([deptName, deptSubjects]) => (
                                <div key={deptName} className="mb-3">
                                    <Badge bg="secondary" className="mb-2 px-3 py-2 fs-6 fw-semibold w-100 text-start" style={{ borderRadius: '6px', background: '#f1f5f9', color: '#475569', fontSize: '13px' }}>
                                        {deptName}
                                    </Badge>
                                    <div className="ps-2">
                                        {deptSubjects.map(s => {
                                            const alreadyAssigned = assignedEmpSubjectIds.includes(s.id)
                                            const isChecked = subject_ids.includes(s.id) || alreadyAssigned
                                            return (
                                                <Form.Check
                                                    key={s.id}
                                                    type="checkbox"
                                                    id={`subj-${s.id}`}
                                                    disabled={alreadyAssigned}
                                                    checked={isChecked}
                                                    onChange={() => { if (!alreadyAssigned) handleSubjToggle(s.id) }}
                                                    label={
                                                        <span className="d-flex align-items-center gap-2">
                                                            <span>{s.name} ({s.code})</span>
                                                            {alreadyAssigned && <Badge bg="light" text="dark" className="fw-normal" style={{ fontSize: '11px' }}>Assigned</Badge>}
                                                        </span>
                                                    }
                                                    className="mb-1"
                                                />
                                            )
                                        })}
                                    </div>
                                </div>
                            )) : (
                                <div className="empty-state">
                                    <i className="bi bi-search"></i>
                                    <p>No subjects match your search</p>
                                </div>
                            )}
                        </div>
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
