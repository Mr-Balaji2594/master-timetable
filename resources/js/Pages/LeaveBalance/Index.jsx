import { Head, usePage, router, Link } from '@inertiajs/react'
import { Card, Button, Modal, Form, Row, Col, ProgressBar, Badge } from 'react-bootstrap'
import { useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import FormField from '../../Components/FormField'
import DataTable from '../../Components/DataTable'
import FormErrors from '../../Components/FormErrors'
import FlashAlert from '../../Components/FlashAlert'
import { showConfirm } from '../../Helpers/sweetAlert'
import AuthenticatedLayout from '../../Layouts/Authenticated'

const leaveTypes = [
    { key: 'casual', label: 'Casual', limitKey: 'casual_leave_limit', availedKey: 'casual_leave_availed' },
    { key: 'medical', label: 'Medical', limitKey: 'medical_leave_limit', availedKey: 'medical_leave_availed' },
    { key: 'onduty', label: 'On Duty', limitKey: 'onduty_leave_limit', availedKey: 'onduty_leave_availed' },
    { key: 'early_permission', label: 'Early Permission', limitKey: 'early_permission_limit', availedKey: 'early_permission_availed' },
    { key: 'late_permission', label: 'Late Permission', limitKey: 'late_permission_limit', availedKey: 'late_permission_availed' },
    { key: 'deputation', label: 'Deputation', limitKey: 'deputation_limit', availedKey: 'deputation_availed' },
    { key: 'earned', label: 'Earned (EL)', limitKey: 'earned_leave_limit', availedKey: 'earned_leave_availed' },
    { key: 'loss_of_pay', label: 'LP (Loss of Pay)', limitKey: null, availedKey: 'loss_of_pay_availed' },
]

const leaveDefaults = Object.fromEntries(leaveTypes.flatMap(lt => (lt.limitKey ? [[lt.limitKey, ''], [lt.availedKey, '']] : [[lt.availedKey, '']])))
const leaveSchema = z.object(Object.fromEntries(leaveTypes.flatMap(lt => (
    lt.limitKey
        ? [[lt.limitKey, z.union([z.string(), z.number()]).optional()], [lt.availedKey, z.union([z.string(), z.number()]).optional()]]
        : [[lt.availedKey, z.union([z.string(), z.number()]).optional()]]
))))

export default function Index({ employees }) {
    const { auth, flash } = usePage().props
    const canEdit = auth?.user?.role === 'admin'
    const [show, setShow] = useState(false)
    const [edit, setEdit] = useState(null)
    const [filterMode, setFilterMode] = useState('all')

    const { control, handleSubmit, reset, setError, formState: { errors } } = useForm({
        resolver: zodResolver(leaveSchema), defaultValues: leaveDefaults
    })

    const stats = useMemo(() => {
        const list = employees || []
        return {
            total: list.length,
            casualExhausted: list.filter(e => Number(e.casual_leave_limit ?? 0) - Number(e.casual_leave_availed ?? 0) <= 0).length,
            medicalExhausted: list.filter(e => Number(e.medical_leave_limit ?? 0) - Number(e.medical_leave_availed ?? 0) <= 0).length,
            hasLp: list.filter(e => Number(e.loss_of_pay_availed ?? 0) > 0).length,
            totalLpDays: list.reduce((sum, e) => sum + Number(e.loss_of_pay_availed ?? 0), 0),
        }
    }, [employees])

    const filteredEmployees = useMemo(() => {
        const list = employees || []
        if (filterMode === 'casual_exhausted') {
            return list.filter(e => Number(e.casual_leave_limit ?? 0) - Number(e.casual_leave_availed ?? 0) <= 0)
        }
        if (filterMode === 'medical_exhausted') {
            return list.filter(e => Number(e.medical_leave_limit ?? 0) - Number(e.medical_leave_availed ?? 0) <= 0)
        }
        if (filterMode === 'has_lp') {
            return list.filter(e => Number(e.loss_of_pay_availed ?? 0) > 0)
        }
        return list
    }, [employees, filterMode])

    const openEdit = (emp) => { reset(emp); setEdit(emp); setShow(true) }
    const submit = handleSubmit((formData) => {
        const done = () => { setShow(false); setEdit(null); reset(leaveDefaults) }
        const onError = (serverErrors) => Object.entries(serverErrors).forEach(([k, msgs]) => setError(k, { message: Array.isArray(msgs) ? msgs[0] : msgs }))
        router.put(`/leave-balance/${edit.id}`, formData, { onSuccess: done, onError, preserveState: true })
    })
    const resetAll = async () => {
        const result = await showConfirm('Reset All Balances?', 'All leave balances will be reset for the new academic year.')
        if (result.isConfirmed) router.post('/leave-balance/reset', {}, { preserveState: true })
    }

    return (
        <AuthenticatedLayout>
            <Head title="Leave Balance - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div>
                            <h5 className="mb-1">Leave Balances</h5>
                            <div className="text-muted small">
                                Monitor staff leave quotas, remaining balances, and Loss of Pay (LP) usage.
                            </div>
                        </div>
                        {canEdit && (
                            <div className="d-flex gap-2">
                                <Link href="/earned-leave" className="btn btn-outline-primary btn-sm d-flex align-items-center">
                                    <i className="bi bi-calendar-check me-1"></i>Earned Leave
                                </Link>
                                <Button size="sm" variant="outline-danger" onClick={resetAll}>
                                    <i className="bi bi-arrow-counterclockwise me-1"></i>Reset All
                                </Button>
                            </div>
                        )}
                    </div>

                    <Row className="g-2 mb-3">
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setFilterMode('all')}
                                className={`p-2 rounded border ${filterMode === 'all' ? 'border-primary bg-primary bg-opacity-10' : 'bg-white'}`}
                            >
                                <div className="text-muted small">Total Staff</div>
                                <div className="fs-5 fw-bold">{stats.total}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setFilterMode('casual_exhausted')}
                                className={`p-2 rounded border ${filterMode === 'casual_exhausted' ? 'border-warning bg-warning bg-opacity-10' : 'bg-white'}`}
                            >
                                <div className="text-muted small">Casual Exhausted (0 left)</div>
                                <div className="fs-5 fw-bold text-warning">{stats.casualExhausted}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setFilterMode('medical_exhausted')}
                                className={`p-2 rounded border ${filterMode === 'medical_exhausted' ? 'border-danger bg-danger bg-opacity-10' : 'bg-white'}`}
                            >
                                <div className="text-muted small">Medical Exhausted (0 left)</div>
                                <div className="fs-5 fw-bold text-danger">{stats.medicalExhausted}</div>
                            </div>
                        </Col>
                        <Col xs={6} md={3}>
                            <div
                                role="button"
                                onClick={() => setFilterMode('has_lp')}
                                className={`p-2 rounded border ${filterMode === 'has_lp' ? 'border-info bg-info bg-opacity-10' : 'bg-white'}`}
                            >
                                <div className="text-muted small">Staff with LP ({stats.totalLpDays} days)</div>
                                <div className="fs-5 fw-bold text-info">{stats.hasLp}</div>
                            </div>
                        </Col>
                    </Row>

                    <div className="d-flex flex-wrap gap-1 mb-3">
                        {[
                            { key: 'all', label: `All (${stats.total})` },
                            { key: 'casual_exhausted', label: `Casual Exhausted (${stats.casualExhausted})` },
                            { key: 'medical_exhausted', label: `Medical Exhausted (${stats.medicalExhausted})` },
                            { key: 'has_lp', label: `Has LP (${stats.hasLp})` },
                        ].map(tab => (
                            <Button
                                key={tab.key}
                                size="sm"
                                variant={filterMode === tab.key ? 'primary' : 'outline-secondary'}
                                onClick={() => setFilterMode(tab.key)}
                            >
                                {tab.label}
                            </Button>
                        ))}
                    </div>

                    <DataTable data={filteredEmployees} columns={[
                        { header: 'Employee', accessorKey: 'name', cell: ({ row }) => (
                            <div>
                                <div className="fw-semibold">{row.original.name}</div>
                                <div className="text-muted small">{row.original.emp_id}</div>
                            </div>
                        ) },
                        ...leaveTypes.map(lt => ({
                            header: lt.label,
                            id: lt.key,
                            enableSorting: false,
                            cell: ({ row }) => {
                                const limit = lt.limitKey ? Number(row.original[lt.limitKey] || 0) : null
                                const availed = Number(row.original[lt.availedKey] || 0)
                                if (limit === null) {
                                    return (
                                        <div className="text-center">
                                            <Badge bg={availed > 0 ? 'warning' : 'light'} text={availed > 0 ? 'dark' : 'muted'}>
                                                {availed}
                                            </Badge>
                                        </div>
                                    )
                                }
                                const remaining = Math.max(0, limit - availed)
                                const pct = limit > 0 ? Math.min(100, (availed / limit) * 100) : 100
                                return (
                                    <div className="text-center" style={{ minWidth: '72px' }}>
                                        <small className={remaining <= 0 ? 'text-danger fw-semibold' : ''}>
                                            {availed} / {limit}
                                        </small>
                                        <ProgressBar now={pct} style={{ height: 4 }}
                                            variant={remaining <= 0 ? 'danger' : pct > 60 ? 'warning' : 'success'} />
                                        <div className="text-muted" style={{ fontSize: '10px' }}>
                                            {remaining.toFixed(1).replace(/\.0$/, '')} left
                                        </div>
                                    </div>
                                )
                            },
                        })),
                        ...(canEdit ? [{ header: 'Actions', id: 'actions', enableSorting: false, cell: ({ row }) => (
                            <Button size="sm" variant="outline-primary" onClick={() => openEdit(row.original)} title="Edit leave balance">
                                <i className="bi bi-pencil-square"></i>
                            </Button>
                        )}] : []),
                    ]} searchable />
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => setShow(false)} size="lg">
                <Modal.Header closeButton><Modal.Title>Edit Leave Balance - {edit?.name}</Modal.Title></Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        {leaveTypes.map(lt => (
                            <Row key={lt.key} className="mb-2">
                                {lt.limitKey && <Col><FormField name={lt.limitKey} label={`${lt.label} Limit`} type="number" step="0.5" control={control} errors={errors} /></Col>}
                                <Col><FormField name={lt.availedKey} label={`${lt.label} Availed`} type="number" step="0.5" control={control} errors={errors} /></Col>
                            </Row>
                        ))}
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
