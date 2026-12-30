import { Head, router, usePage } from '@inertiajs/react'
import { Card, Button, Badge, Form, Row, Col, InputGroup } from 'react-bootstrap'
import { useMemo, useState } from 'react'
import DataTable from '../../Components/DataTable'
import FlashAlert from '../../Components/FlashAlert'
import { showConfirmCustom } from '../../Helpers/sweetAlert'
import AuthenticatedLayout from '../../Layouts/Authenticated'

export default function Index({ attempts = [] }) {
    const { flash } = usePage().props
    const [empFilter, setEmpFilter] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')

    const stats = useMemo(() => {
        const total = attempts.length
        const locked = attempts.filter((a) => Boolean(a.locked)).length
        const normal = total - locked
        const totalFailures24h = attempts.reduce(
            (sum, a) => sum + (Number(a.total_failures) || 0),
            0,
        )
        return { total, locked, normal, totalFailures24h }
    }, [attempts])

    const filtered = useMemo(() => {
        const query = empFilter.trim().toLowerCase()
        return attempts.filter((a) => {
            if (statusFilter === 'locked' && !a.locked) return false
            if (statusFilter === 'normal' && a.locked) return false
            if (!query) return true
            const empId = String(a.emp_id ?? '').toLowerCase()
            const empName = String(a.employee_name ?? '').toLowerCase()
            return empId.includes(query) || empName.includes(query)
        })
    }, [attempts, empFilter, statusFilter])

    const hasActiveFilters = empFilter.trim() !== '' || statusFilter !== 'all'

    const clearFilters = () => {
        setEmpFilter('')
        setStatusFilter('all')
    }

    const resetAttempts = async (row) => {
        const empId = row.emp_id
        const label = row.employee_name ? `${row.employee_name} (${empId})` : empId
        const result = await showConfirmCustom({
            title: 'Reset Login Attempts?',
            text: `Clear failed login attempts and unlock ${label}?`,
            confirmText: 'Yes, reset',
        })
        if (result.isConfirmed) {
            router.post(`/login-attempts/reset/${encodeURIComponent(empId)}`, {}, { preserveState: true })
        }
    }

    const resetAll = async () => {
        const result = await showConfirmCustom({
            title: 'Reset All Login Attempts?',
            text: `Clear failed login attempts for all ${attempts.length} recorded employee(s)?`,
            confirmText: 'Yes, reset all',
        })
        if (result.isConfirmed) {
            router.post('/login-attempts/reset-all', {}, { preserveState: true })
        }
    }

    const kpiCards = [
        {
            key: 'all',
            label: 'Total Records',
            value: stats.total,
            icon: 'bi-people-fill',
            color: 'primary',
            clickable: true,
        },
        {
            key: 'locked',
            label: 'Locked Accounts',
            value: stats.locked,
            icon: 'bi-lock-fill',
            color: 'danger',
            clickable: true,
        },
        {
            key: 'normal',
            label: 'Normal Accounts',
            value: stats.normal,
            icon: 'bi-shield-check',
            color: 'success',
            clickable: true,
        },
        {
            key: 'failures',
            label: 'Failures (24h)',
            value: stats.totalFailures24h,
            icon: 'bi-exclamation-triangle-fill',
            color: 'warning',
            clickable: false,
        },
    ]

    const filterPills = [
        { key: 'all', label: 'All', count: stats.total, variant: 'secondary' },
        { key: 'locked', label: 'Locked', count: stats.locked, variant: 'danger' },
        { key: 'normal', label: 'Normal', count: stats.normal, variant: 'success' },
    ]

    return (
        <AuthenticatedLayout>
            <Head title="Login Attempts - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                <div>
                    <h4 className="mb-1 fw-bold d-flex align-items-center gap-2">
                        <i className="bi bi-shield-lock text-primary"></i>
                        Login Attempts &amp; Lockouts
                    </h4>
                    <p className="text-muted mb-0" style={{ fontSize: '14px' }}>
                        Monitor failed sign-in activity, identify locked accounts, and clear login restrictions.
                    </p>
                </div>
                <Button
                    variant="outline-danger"
                    onClick={resetAll}
                    disabled={!attempts.length}
                >
                    <i className="bi bi-arrow-counterclockwise me-1"></i>
                    Reset All ({attempts.length})
                </Button>
            </div>

            <Row className="g-3 mb-4">
                {kpiCards.map((card) => {
                    const isActive = card.clickable && statusFilter === card.key
                    return (
                        <Col xs={6} lg={3} key={card.key}>
                            <Card
                                className={`stat-card h-100 text-center ${isActive ? `border border-2 border-${card.color}` : ''}`}
                                style={{
                                    cursor: card.clickable ? 'pointer' : 'default',
                                }}
                                onClick={() => {
                                    if (!card.clickable) return
                                    setStatusFilter((prev) =>
                                        prev === card.key && card.key !== 'all' ? 'all' : card.key,
                                    )
                                }}
                                role={card.clickable ? 'button' : undefined}
                                tabIndex={card.clickable ? 0 : undefined}
                                onKeyDown={(e) => {
                                    if (card.clickable && (e.key === 'Enter' || e.key === ' ')) {
                                        e.preventDefault()
                                        setStatusFilter((prev) =>
                                            prev === card.key && card.key !== 'all' ? 'all' : card.key,
                                        )
                                    }
                                }}
                            >
                                <Card.Body>
                                    <div className={`stat-icon bg-${card.color} bg-opacity-10 text-${card.color}`}>
                                        <i className={`bi ${card.icon}`}></i>
                                    </div>
                                    <div className="stat-value">{card.value}</div>
                                    <p className="stat-label">{card.label}</p>
                                </Card.Body>
                            </Card>
                        </Col>
                    )
                })}
            </Row>

            <Card>
                <Card.Body>
                    <Row className="g-3 align-items-center justify-content-between mb-3">
                        <Col md={5} lg={4}>
                            <InputGroup>
                                <InputGroup.Text className="bg-white">
                                    <i className="bi bi-search text-muted"></i>
                                </InputGroup.Text>
                                <Form.Control
                                    type="text"
                                    placeholder="Search by Employee ID or Name..."
                                    value={empFilter}
                                    onChange={(e) => setEmpFilter(e.target.value)}
                                />
                                {empFilter && (
                                    <Button
                                        variant="outline-secondary"
                                        onClick={() => setEmpFilter('')}
                                        aria-label="Clear search"
                                    >
                                        <i className="bi bi-x-lg"></i>
                                    </Button>
                                )}
                            </InputGroup>
                        </Col>

                        <Col md="auto" className="d-flex flex-wrap align-items-center gap-2">
                            {filterPills.map((pill) => {
                                const active = statusFilter === pill.key
                                return (
                                    <Button
                                        key={pill.key}
                                        size="sm"
                                        variant={active ? pill.variant : `outline-${pill.variant}`}
                                        className="rounded-pill px-3"
                                        onClick={() => setStatusFilter(pill.key)}
                                    >
                                        {pill.label}{' '}
                                        <Badge
                                            bg={active ? 'light' : pill.variant}
                                            text={active ? 'dark' : undefined}
                                            className="ms-1 rounded-pill"
                                        >
                                            {pill.count}
                                        </Badge>
                                    </Button>
                                )
                            })}

                            {hasActiveFilters && (
                                <Button
                                    size="sm"
                                    variant="link"
                                    className="text-decoration-none px-2"
                                    onClick={clearFilters}
                                >
                                    Clear filters
                                </Button>
                            )}
                        </Col>
                    </Row>

                    <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="text-muted" style={{ fontSize: '13px' }}>
                            Showing <strong>{filtered.length}</strong> of <strong>{attempts.length}</strong> record(s)
                        </span>
                    </div>

                    <DataTable
                        data={filtered}
                        columns={[
                            {
                                header: 'Emp ID',
                                accessorKey: 'emp_id',
                                cell: ({ getValue }) => (
                                    <span className="fw-semibold">{getValue()}</span>
                                ),
                            },
                            { header: 'Name', accessorKey: 'employee_name' },
                            {
                                header: 'Status',
                                accessorKey: 'locked',
                                cell: ({ row }) => (
                                    <Badge
                                        bg={row.original.locked ? 'danger' : 'success'}
                                        className="rounded-pill px-2 py-1"
                                        style={{ fontSize: '12px', letterSpacing: '0.3px' }}
                                    >
                                        <i
                                            className={`bi bi-${
                                                row.original.locked ? 'lock-fill' : 'shield-check'
                                            } me-1`}
                                        ></i>
                                        {row.original.locked ? 'Locked' : 'Normal'}
                                    </Badge>
                                ),
                            },
                            {
                                header: 'Failures (15 min)',
                                accessorKey: 'recent_failures',
                                cell: ({ getValue }) => {
                                    const val = Number(getValue()) || 0
                                    return (
                                        <Badge
                                            bg={val > 0 ? 'warning' : 'light'}
                                            text="dark"
                                            className="border"
                                        >
                                            {val}
                                        </Badge>
                                    )
                                },
                            },
                            {
                                header: 'Failures (24 hr)',
                                accessorKey: 'total_failures',
                                cell: ({ getValue }) => {
                                    const val = Number(getValue()) || 0
                                    return (
                                        <span className={val > 0 ? 'fw-semibold text-danger' : 'text-muted'}>
                                            {val}
                                        </span>
                                    )
                                },
                            },
                            {
                                header: 'Last Attempt',
                                accessorKey: 'last_attempt',
                                cell: ({ getValue }) => (
                                    <span style={{ whiteSpace: 'nowrap' }}>{getValue()}</span>
                                ),
                            },
                            {
                                header: 'Actions',
                                id: 'actions',
                                enableSorting: false,
                                enableColumnFilter: false,
                                cell: ({ row }) => (
                                    <Button
                                        size="sm"
                                        variant={row.original.locked ? 'danger' : 'outline-danger'}
                                        onClick={() => resetAttempts(row.original)}
                                        title="Reset Login Attempts"
                                    >
                                        <i className="bi bi-arrow-counterclockwise me-1"></i>
                                        {row.original.locked ? 'Unlock & Reset' : 'Reset'}
                                    </Button>
                                ),
                            },
                        ]}
                        pageSize={15}
                    />
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    )
}
