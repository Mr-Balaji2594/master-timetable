import { Head, usePage, router, Link } from '@inertiajs/react'
import { Card, Button, Badge, Row, Col } from 'react-bootstrap'
import { useState, useMemo } from 'react'
import DataTable from '../../Components/DataTable'
import FlashAlert from '../../Components/FlashAlert'
import ActionGroup from '../../Components/ActionGroup'
import { showConfirmCustom } from '../../Helpers/sweetAlert'
import AuthenticatedLayout from '../../Layouts/Authenticated'

const statusColors = { pending: 'warning', completed: 'info', approved: 'success', cancelled: 'danger' }
const statusLabels = { pending: 'Pending Duty', completed: 'Awaiting Approval', approved: 'Approved', cancelled: 'Cancelled' }

const dayNames = ['I', 'II', 'III', 'IV', 'V', 'VI']

export default function Index({ compensations }) {
    const { auth, flash } = usePage().props
    const user = auth?.user
    const [statusFilter, setStatusFilter] = useState('all')

    const confirm = (opts) => showConfirmCustom({
        title: opts.title,
        text: opts.text,
        confirmText: opts.confirmText || 'Yes',
        confirmColor: opts.color || '#198754'
    })

    const stats = useMemo(() => {
        const list = compensations || []
        return {
            total: list.length,
            pending: list.filter((c) => (c.status || 'pending') === 'pending').length,
            completed: list.filter((c) => c.status === 'completed').length,
            approved: list.filter((c) => c.status === 'approved').length,
            cancelled: list.filter((c) => c.status === 'cancelled').length,
        }
    }, [compensations])

    const filteredCompensations = useMemo(() => {
        const list = compensations || []
        if (statusFilter === 'all') return list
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
                                Track repayment duties raised from substitutions, mark completion, and grant final approval.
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
                        <Badge bg="secondary">1. Raised from Substitution</Badge>
                        <i className="bi bi-arrow-right text-muted"></i>
                        <Badge bg="warning" text="dark">2. Repaying Staff Completes Duty</Badge>
                        <i className="bi bi-arrow-right text-muted"></i>
                        <Badge bg="info">3. Awaiting Management Approval</Badge>
                        <i className="bi bi-arrow-right text-muted"></i>
                        <Badge bg="success">4. Approved</Badge>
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
                                <div className="text-muted small">Pending Duty</div>
                                <div className="fs-5 fw-bold text-warning">{stats.pending}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setStatusFilter('completed')}
                                className={`p-2 rounded border ${statusFilter === 'completed' ? 'border-info bg-info bg-opacity-10' : 'bg-white'}`}
                            >
                                <div className="text-muted small">Awaiting Approval</div>
                                <div className="fs-5 fw-bold text-info">{stats.completed}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setStatusFilter('approved')}
                                className={`p-2 rounded border ${statusFilter === 'approved' ? 'border-success bg-success bg-opacity-10' : 'bg-white'}`}
                            >
                                <div className="text-muted small">Approved</div>
                                <div className="fs-5 fw-bold text-success">{stats.approved}</div>
                            </div>
                        </Col>
                    </Row>

                    <div className="d-flex flex-wrap gap-1 mb-3">
                        {[
                            { key: 'all', label: `All (${stats.total})` },
                            { key: 'pending', label: `Pending Duty (${stats.pending})` },
                            { key: 'completed', label: `Awaiting Approval (${stats.completed})` },
                            { key: 'approved', label: `Approved (${stats.approved})` },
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
                                status === 'pending' && isSubstitute && {
                                    key: 'complete',
                                    label: 'Complete',
                                    icon: 'bi-check-lg',
                                    variant: 'outline-success',
                                    onClick: async () => {
                                        const r = await confirm({ title: 'Complete Compensation?', text: 'Confirm that the compensation duty has been completed?', confirmText: 'Complete', color: '#198754' })
                                        if (r.isConfirmed) router.post(`/compensations/${c.id}/complete`, {}, { preserveState: true })
                                    },
                                },
                                status === 'completed' && canManage && !isParty && {
                                    key: 'approve',
                                    label: 'Approve',
                                    icon: 'bi-check-all',
                                    variant: 'outline-primary',
                                    onClick: async () => {
                                        const r = await confirm({ title: 'Final Approve Compensation?', text: 'Give final approval for this compensation?', confirmText: 'Approve', color: '#0d6efd' })
                                        if (r.isConfirmed) router.post(`/compensations/${c.id}/approve`, {}, { preserveState: true })
                                    },
                                },
                                status === 'pending' && (canManage || isOriginator || isSubstitute) && {
                                    key: 'cancel',
                                    label: 'Cancel',
                                    icon: 'bi-x-lg',
                                    variant: 'outline-danger',
                                    onClick: async () => {
                                        const r = await confirm({ title: 'Cancel Compensation?', text: 'Cancel this compensation?', confirmText: 'Cancel', color: '#dc3545' })
                                        if (r.isConfirmed) router.post(`/compensations/${c.id}/cancel`, {}, { preserveState: true })
                                    },
                                },
                            ].filter(Boolean)

                            if (actions.length === 0) {
                                return (
                                    <span className="text-muted small">
                                        {status === 'completed' && isParty ? 'Awaiting other approver' : 'No actions'}
                                    </span>
                                )
                            }

                            return <ActionGroup actions={actions} maxVisible={2} />
                        }},
                    ]} searchable />
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    )
}