import { Head, usePage, router, Link } from '@inertiajs/react'
import { Card, Button, Badge, Row, Col, Modal, Form } from 'react-bootstrap'
import { useState, useMemo } from 'react'
import DataTable from '../../Components/DataTable'
import FlashAlert from '../../Components/FlashAlert'
import ActionGroup from '../../Components/ActionGroup'
import { showConfirmCustom } from '../../Helpers/sweetAlert'
import AuthenticatedLayout from '../../Layouts/Authenticated'

const statusColors = { pending: 'warning', completed: 'success', approved: 'success', cancelled: 'danger' }
const statusLabels = { pending: 'Pending', completed: 'Completed', approved: 'Completed', cancelled: 'Cancelled' }

const dayNames = ['I', 'II', 'III', 'IV', 'V', 'VI']

export default function Index({ compensations, employees = [], classes = [], subjects = [] }) {
    const { auth, flash } = usePage().props
    const user = auth?.user
    const isAdmin = user?.role === 'admin'
    const [statusFilter, setStatusFilter] = useState('all')
    const [editing, setEditing] = useState(null)
    const [editForm, setEditForm] = useState({
        original_employee_id: '',
        substitute_employee_id: '',
        class_id: '',
        subject_id: '',
        compensation_date: '',
        compensation_period: '',
        status: 'pending',
    })

    const openEdit = (c) => {
        setEditing(c)
        setEditForm({
            original_employee_id: c.original_employee_id ? String(c.original_employee_id) : '',
            substitute_employee_id: c.substitute_employee_id ? String(c.substitute_employee_id) : '',
            class_id: c.class_id ? String(c.class_id) : '',
            subject_id: c.subject_id ? String(c.subject_id) : '',
            compensation_date: c.compensation_date_iso || '',
            compensation_period: c.compensation_period ? String(c.compensation_period) : '',
            status: c.status || 'pending',
        })
    }

    const submitEdit = (e) => {
        e.preventDefault()
        if (!editing) return
        router.put(`/compensations/${editing.id}`, editForm, {
            preserveState: true,
            onSuccess: () => setEditing(null),
        })
    }

    const confirm = (opts) => showConfirmCustom({
        title: opts.title,
        text: opts.text,
        confirmText: opts.confirmText || 'Yes',
        confirmColor: opts.color || '#198754'
    })

    const isDoneStatus = (s) => s === 'completed' || s === 'approved'

    const stats = useMemo(() => {
        const list = compensations || []
        return {
            total: list.length,
            pending: list.filter((c) => (c.status || 'pending') === 'pending').length,
            completed: list.filter((c) => isDoneStatus(c.status)).length,
            cancelled: list.filter((c) => c.status === 'cancelled').length,
        }
    }, [compensations])

    const filteredCompensations = useMemo(() => {
        const list = compensations || []
        if (statusFilter === 'all') return list
        if (statusFilter === 'completed') return list.filter((c) => isDoneStatus(c.status))
        return list.filter((c) => (c.status || 'pending') === statusFilter)
    }, [compensations, statusFilter])

    return (
        <AuthenticatedLayout>
            <Head title="Compensations - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Card className="mb-3">
                <Card.Body className="py-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div>
                            <h5 className="mb-1">Compensations</h5>
                            <div className="text-muted small">
                                Simple period payback tracker: see who owes a period back and mark it completed.
                            </div>
                        </div>
                        <Link href="/substitution" className="btn btn-outline-primary btn-sm d-flex align-items-center">
                            <i className="bi bi-arrow-left me-1"></i>
                            Back to Substitutions
                        </Link>
                    </div>

                    <div className="d-flex flex-wrap align-items-center gap-2 p-2 rounded bg-light border mb-3 small">
                        <span className="fw-semibold text-dark me-1">
                            <i className="bi bi-diagram-3 me-1 text-primary"></i>
                            Process Flow:
                        </span>
                        <Badge bg="secondary">1. Created from Substitution</Badge>
                        <i className="bi bi-arrow-right text-muted"></i>
                        <Badge bg="warning" text="dark">2. Pending Payback</Badge>
                        <i className="bi bi-arrow-right text-muted"></i>
                        <Badge bg="success">3. Completed</Badge>
                    </div>

                    <Row className="g-2 mb-3">
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setStatusFilter('all')}
                                className={`p-2 rounded border ${statusFilter === 'all' ? 'border-primary bg-primary bg-opacity-10' : 'bg-white'}`}
                            >
                                <div className="text-muted small">Total</div>
                                <div className="fs-5 fw-bold">{stats.total}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setStatusFilter('pending')}
                                className={`p-2 rounded border ${statusFilter === 'pending' ? 'border-warning bg-warning bg-opacity-10' : 'bg-white'}`}
                            >
                                <div className="text-muted small">Pending</div>
                                <div className="fs-5 fw-bold text-warning">{stats.pending}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setStatusFilter('completed')}
                                className={`p-2 rounded border ${statusFilter === 'completed' ? 'border-success bg-success bg-opacity-10' : 'bg-white'}`}
                            >
                                <div className="text-muted small">Completed</div>
                                <div className="fs-5 fw-bold text-success">{stats.completed}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setStatusFilter('cancelled')}
                                className={`p-2 rounded border ${statusFilter === 'cancelled' ? 'border-danger bg-danger bg-opacity-10' : 'bg-white'}`}
                            >
                                <div className="text-muted small">Cancelled</div>
                                <div className="fs-5 fw-bold text-danger">{stats.cancelled}</div>
                            </div>
                        </Col>
                    </Row>

                    <div className="d-flex flex-wrap gap-1 mb-3">
                        {[
                            { key: 'all', label: `All (${stats.total})` },
                            { key: 'pending', label: `Pending (${stats.pending})` },
                            { key: 'completed', label: `Completed (${stats.completed})` },
                            { key: 'cancelled', label: `Cancelled (${stats.cancelled})` },
                        ].map((tab) => (
                            <Button
                                key={tab.key}
                                size="sm"
                                variant={statusFilter === tab.key ? 'primary' : 'outline-secondary'}
                                onClick={() => setStatusFilter(tab.key)}
                            >
                                {tab.label}
                            </Button>
                        ))}
                    </div>

                    <DataTable data={filteredCompensations} columns={[
                        { header: 'Owed To', accessorKey: 'original_employee.name' },
                        { header: 'Repaying Staff', accessorKey: 'substitute_employee.name' },
                        { header: 'Class', accessorKey: 'class.name' },
                        { header: 'Subject', accessorKey: 'subject.name' },
                        { header: 'Day/Period', cell: ({ row }) => `Day ${dayNames[row.original.day_of_week - 1] || row.original.day_of_week} · P${row.original.period_no}` },
                        { header: 'Leave Date', accessorKey: 'leave_date' },
                        {
                            header: 'Comp. Slot',
                            cell: ({ row }) => {
                                const c = row.original
                                if (!c.compensation_date && !c.compensation_period) return <span className="text-muted">—</span>
                                return `${c.compensation_date || ''}${c.compensation_period ? ` · P${c.compensation_period}` : ''}`
                            },
                        },
                        { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => {
                            const s = getValue() || 'pending'
                            return <Badge bg={statusColors[s] || 'secondary'}>{statusLabels[s] || (s.charAt(0).toUpperCase() + s.slice(1))}</Badge>
                        }},
                        { header: 'Actions', id: 'actions', enableSorting: false, cell: ({ row }) => {
                            const c = row.original
                            const isSubstitute = String(c.substitute_employee_id) === String(user?.id)
                            const isOriginator = String(c.original_employee_id) === String(user?.id)
                            const isParty = isSubstitute || isOriginator
                            const canManage = ['admin', 'principal', 'vice_principal', 'hod'].includes(user?.role)
                            const status = c.status || 'pending'
                            const actions = [
                                status === 'pending' && (isParty || canManage) && {
                                    key: 'complete',
                                    label: 'Mark Completed',
                                    icon: 'bi-check-lg',
                                    variant: 'outline-success',
                                    onClick: async () => {
                                        const r = await confirm({ title: 'Complete Compensation?', text: 'Mark this compensation payback as completed?', confirmText: 'Complete', color: '#198754' })
                                        if (r.isConfirmed) router.post(`/compensations/${c.id}/complete`, {}, { preserveState: true })
                                    },
                                },
                                status === 'pending' && (canManage || isParty) && {
                                    key: 'cancel',
                                    label: 'Cancel',
                                    icon: 'bi-x-lg',
                                    variant: 'outline-danger',
                                    onClick: async () => {
                                        const r = await confirm({ title: 'Cancel Compensation?', text: 'Cancel this compensation?', confirmText: 'Cancel', color: '#dc3545' })
                                        if (r.isConfirmed) router.post(`/compensations/${c.id}/cancel`, {}, { preserveState: true })
                                    },
                                },
                                isAdmin && {
                                    key: 'edit',
                                    label: 'Edit',
                                    icon: 'bi-pencil',
                                    variant: 'outline-primary',
                                    onClick: () => openEdit(c),
                                },
                                isAdmin && {
                                    key: 'delete',
                                    label: 'Delete',
                                    icon: 'bi-trash',
                                    variant: 'outline-danger',
                                    onClick: async () => {
                                        const r = await confirm({ title: 'Delete Compensation?', text: 'Permanently delete this compensation record?', confirmText: 'Delete', color: '#dc3545' })
                                        if (r.isConfirmed) router.delete(`/compensations/${c.id}`, { preserveState: true })
                                    },
                                },
                            ].filter(Boolean)

                            if (actions.length === 0) {
                                return <span className="text-muted small">No actions</span>
                            }

                            return <ActionGroup actions={actions} maxVisible={2} />
                        }},
                    ]} searchable />
                </Card.Body>
            </Card>

            <Modal show={Boolean(editing)} onHide={() => setEditing(null)} size="lg">
                <Modal.Header closeButton>
                    <Modal.Title>Edit Compensation</Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitEdit}>
                    <Modal.Body>
                        <Row className="g-3">
                            <Col md={6}>
                                <Form.Group>
                                    <Form.Label>Owed To</Form.Label>
                                    <Form.Select
                                        value={editForm.original_employee_id}
                                        onChange={(e) => setEditForm((f) => ({ ...f, original_employee_id: e.target.value }))}
                                        required
                                    >
                                        <option value="">Select staff</option>
                                        {employees.map((emp) => (
                                            <option key={emp.id} value={emp.id}>{emp.name}</option>
                                        ))}
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                            <Col md={6}>
                                <Form.Group>
                                    <Form.Label>Repaying Staff</Form.Label>
                                    <Form.Select
                                        value={editForm.substitute_employee_id}
                                        onChange={(e) => setEditForm((f) => ({ ...f, substitute_employee_id: e.target.value }))}
                                        required
                                    >
                                        <option value="">Select staff</option>
                                        {employees.map((emp) => (
                                            <option key={emp.id} value={emp.id}>{emp.name}</option>
                                        ))}
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                            <Col md={6}>
                                <Form.Group>
                                    <Form.Label>Class</Form.Label>
                                    <Form.Select
                                        value={editForm.class_id}
                                        onChange={(e) => setEditForm((f) => ({ ...f, class_id: e.target.value }))}
                                        required
                                    >
                                        <option value="">Select class</option>
                                        {classes.map((cl) => (
                                            <option key={cl.id} value={cl.id}>
                                                {[cl.name, cl.department?.name, cl.year].filter(Boolean).join(' - ')}
                                            </option>
                                        ))}
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                            <Col md={6}>
                                <Form.Group>
                                    <Form.Label>Subject</Form.Label>
                                    <Form.Select
                                        value={editForm.subject_id}
                                        onChange={(e) => setEditForm((f) => ({ ...f, subject_id: e.target.value }))}
                                        required
                                    >
                                        <option value="">Select subject</option>
                                        {subjects.map((sub) => (
                                            <option key={sub.id} value={sub.id}>{sub.name}</option>
                                        ))}
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group>
                                    <Form.Label>Compensation Date</Form.Label>
                                    <Form.Control
                                        type="date"
                                        value={editForm.compensation_date}
                                        onChange={(e) => setEditForm((f) => ({ ...f, compensation_date: e.target.value }))}
                                    />
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group>
                                    <Form.Label>Compensation Period</Form.Label>
                                    <Form.Control
                                        type="number"
                                        min={1}
                                        max={12}
                                        value={editForm.compensation_period}
                                        onChange={(e) => setEditForm((f) => ({ ...f, compensation_period: e.target.value }))}
                                    />
                                </Form.Group>
                            </Col>
                            <Col md={4}>
                                <Form.Group>
                                    <Form.Label>Status</Form.Label>
                                    <Form.Select
                                        value={editForm.status}
                                        onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                                    >
                                        <option value="pending">Pending</option>
                                        <option value="completed">Completed</option>
                                        <option value="cancelled">Cancelled</option>
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                        </Row>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" variant="primary">Save Changes</Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    )
}