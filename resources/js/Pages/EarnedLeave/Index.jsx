import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Form, Row, Col, Alert, ProgressBar, Badge } from 'react-bootstrap'
import { useState, useMemo } from 'react'
import DataTable from '../../Components/DataTable'
import FlashAlert from '../../Components/FlashAlert'
import AuthenticatedLayout from '../../Layouts/Authenticated'

export default function Index({ employees, recentCredits, elThreshold }) {
    const { flash } = usePage().props
    const [file, setFile] = useState(null)
    const [preview, setPreview] = useState(null)
    const [loading, setLoading] = useState(false)
    const [elFilter, setElFilter] = useState('all')

    const kpis = useMemo(() => {
        const totalStaff = employees.length
        const withEarnedEl = employees.filter(e => Number(e.earned_leave_limit || 0) > 0).length
        const zeroEl = totalStaff - withEarnedEl
        const totalElEarned = employees.reduce((sum, e) => sum + Number(e.earned_leave_limit || 0), 0)
        const totalElAvailable = employees.reduce((sum, e) => sum + Number(e.available || 0), 0)
        return { totalStaff, withEarnedEl, zeroEl, totalElEarned, totalElAvailable }
    }, [employees])

    const filteredEmployees = useMemo(() => {
        if (elFilter === 'has_el') {
            return employees.filter(e => Number(e.earned_leave_limit || 0) > 0)
        }
        if (elFilter === 'zero_el') {
            return employees.filter(e => Number(e.earned_leave_limit || 0) === 0)
        }
        return employees
    }, [employees, elFilter])

    const handleFile = async (e) => {
        const f = e.target.files[0]
        if (!f) return
        setFile(f)
        setPreview(null)

        const text = await f.text()
        const name = f.name.toLowerCase()
        const delimiter = name.endsWith('.tsv') ? '\t' : name.endsWith('.csv') ? ',' : null
        const lines = text.trim().split('\n')
        const firstLine = lines[0] || ''
        let rows
        if (delimiter) {
            rows = lines.map(l => l.split(delimiter))
        } else {
            const tabs = (firstLine.match(/\t/g) || []).length
            const commas = (firstLine.match(/,/g) || []).length
            rows = lines.map(l => (tabs > commas ? l.split('\t') : l.split(',')))
        }
        setPreview(rows.slice(0, 11))
    }

    const downloadTemplate = () => {
        const content = 'emp_id,attendance_date,check_in,check_out\nEMP001,2026-08-03,09:00,17:30\nEMP001,2026-08-04,09:05,17:15\n'
        const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = 'biometric_attendance_template.csv'
        a.click()
        URL.revokeObjectURL(url)
    }

    const importData = () => {
        if (!file) return
        setLoading(true)
        const form = new FormData()
        form.append('file', file)
        router.post('/earned-leave/import', form, {
            onFinish: () => { setLoading(false); setFile(null); setPreview(null) }
        })
    }

    const recalculate = () => {
        router.post('/earned-leave/recalculate', {}, { preserveState: true })
    }

    const previewData = preview && preview.length > 1
        ? preview.slice(1).map((row, ri) => {
            const headers = preview[0]
            const obj = { _id: ri }
            headers.forEach((h, ci) => { obj[`col${ci}`] = row[ci] ?? '' })
            return obj
        })
        : []
    const previewColumns = preview
        ? (preview[0] || []).map((h, ci) => ({ header: h || `Column ${ci + 1}`, accessorKey: `col${ci}` }))
        : []

    const streakPct = (emp) => {
        const s = emp.current_streak || 0
        return Math.min(100, (s / elThreshold) * 100)
    }

    return (
        <AuthenticatedLayout>
            <Head title="Earned Leave - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                    <h4 className="mb-1 fw-bold">
                        <i className="bi bi-calendar-check me-2 text-primary"></i>Earned Leave (EL)
                    </h4>
                    <p className="text-muted mb-0 small">
                        Import biometric attendance, monitor consecutive working-day streaks, and manage earned leave credits.
                    </p>
                </div>
                <Button variant="outline-primary" onClick={recalculate}>
                    <i className="bi bi-arrow-repeat me-1"></i>Recalculate EL
                </Button>
            </div>

            <Row className="g-3 mb-3">
                <Col sm={6} lg={3}>
                    <Card
                        className={`stat-card h-100 ${elFilter === 'all' ? 'border border-primary' : ''}`}
                        role="button"
                        onClick={() => setElFilter('all')}
                        title="Show all staff"
                    >
                        <Card.Body className="d-flex align-items-center gap-3">
                            <div className="stat-icon bg-primary bg-opacity-10 text-primary m-0 flex-shrink-0">
                                <i className="bi bi-people"></i>
                            </div>
                            <div>
                                <div className="stat-value">{kpis.totalStaff}</div>
                                <p className="stat-label">Total Staff</p>
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col sm={6} lg={3}>
                    <Card
                        className={`stat-card h-100 ${elFilter === 'has_el' ? 'border border-success' : ''}`}
                        role="button"
                        onClick={() => setElFilter('has_el')}
                        title="Filter staff with earned EL"
                    >
                        <Card.Body className="d-flex align-items-center gap-3">
                            <div className="stat-icon bg-success bg-opacity-10 text-success m-0 flex-shrink-0">
                                <i className="bi bi-award"></i>
                            </div>
                            <div>
                                <div className="stat-value">{kpis.withEarnedEl}</div>
                                <p className="stat-label">Staff with Earned EL</p>
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col sm={6} lg={3}>
                    <Card
                        className={`stat-card h-100 ${elFilter === 'zero_el' ? 'border border-warning' : ''}`}
                        role="button"
                        onClick={() => setElFilter('zero_el')}
                        title="Filter staff with zero EL"
                    >
                        <Card.Body className="d-flex align-items-center gap-3">
                            <div className="stat-icon bg-warning bg-opacity-10 text-warning m-0 flex-shrink-0">
                                <i className="bi bi-hourglass-split"></i>
                            </div>
                            <div>
                                <div className="stat-value">{kpis.zeroEl}</div>
                                <p className="stat-label">Zero EL Staff</p>
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col sm={6} lg={3}>
                    <Card
                        className="stat-card h-100"
                        role="button"
                        onClick={() => setElFilter('has_el')}
                        title="Filter staff with earned EL"
                    >
                        <Card.Body className="d-flex align-items-center gap-3">
                            <div className="stat-icon bg-info bg-opacity-10 text-info m-0 flex-shrink-0">
                                <i className="bi bi-calendar2-plus"></i>
                            </div>
                            <div>
                                <div className="stat-value">{kpis.totalElEarned}</div>
                                <p className="stat-label">
                                    Total EL Earned <span className="text-success fw-semibold">({kpis.totalElAvailable} avail)</span>
                                </p>
                            </div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Alert variant="info" className="mb-3">
                <div className="d-flex align-items-center gap-2 fw-semibold mb-2">
                    <i className="bi bi-diagram-3"></i>
                    <span>Process Flow &amp; EL Formula</span>
                </div>
                <Row className="g-2 small">
                    <Col md={4}>
                        <Badge bg="primary" className="me-2">1. Import</Badge>
                        Upload Mon–Sat biometric CSV/TSV logs (<code>emp_id, attendance_date, check_in, check_out</code>).
                    </Col>
                    <Col md={4}>
                        <Badge bg="info" className="me-2">2. Formula</Badge>
                        <strong>{elThreshold} consecutive working days</strong> without CL/ML or missed punch = <strong>+1 EL</strong> (Sundays skipped).
                    </Col>
                    <Col md={4}>
                        <Badge bg="secondary" className="me-2">3. Sync</Badge>
                        Approved CL/ML or a missed punch resets the streak. Use <strong>Recalculate EL</strong> to refresh credits.
                    </Col>
                </Row>
            </Alert>

            <Card className="mb-3">
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h5 className="mb-0">
                            <i className="bi bi-cloud-upload me-2 text-primary"></i>Import Biometric Attendance
                        </h5>
                    </div>
                    <Row className="g-2 align-items-center">
                        <Col md={6}>
                            <Form.Control type="file" accept=".csv,.tsv,.txt" onChange={handleFile} />
                        </Col>
                        <Col md={6} className="d-flex gap-2">
                            <Button variant="outline-primary" onClick={downloadTemplate}>
                                <i className="bi bi-download me-1"></i>Template
                            </Button>
                            <Button variant="primary" onClick={importData} disabled={!file || loading}>
                                <i className="bi bi-upload me-1"></i>{loading ? 'Importing...' : 'Import Biometric Data'}
                            </Button>
                        </Col>
                    </Row>
                    <small className="text-muted d-block mt-2">
                        Columns: emp_id, attendance_date, check_in, check_out. Dates can be YYYY-MM-DD or DD/MM/YYYY.
                    </small>

                    {preview && (
                        <>
                            <hr />
                            <h6>Preview (first 10 rows)</h6>
                            <DataTable
                                data={previewData}
                                columns={previewColumns}
                                searchable={false}
                                enableExport={false}
                                enableColumnToggle={false}
                                enableReset={false}
                                enableColumnFilters={false}
                                emptyMessage="No rows to preview"
                            />
                            {preview.length > 11 && <p className="text-muted small mt-2">... and {preview.length - 11} more rows</p>}
                        </>
                    )}
                </Card.Body>
            </Card>

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <h5 className="mb-0">EL Progress &amp; Balances</h5>
                        <div className="d-flex flex-wrap gap-2">
                            <Button
                                size="sm"
                                className="rounded-pill px-3"
                                variant={elFilter === 'all' ? 'primary' : 'outline-secondary'}
                                onClick={() => setElFilter('all')}
                            >
                                All <Badge bg={elFilter === 'all' ? 'light' : 'secondary'} text={elFilter === 'all' ? 'dark' : undefined} className="ms-1">{kpis.totalStaff}</Badge>
                            </Button>
                            <Button
                                size="sm"
                                className="rounded-pill px-3"
                                variant={elFilter === 'has_el' ? 'success' : 'outline-secondary'}
                                onClick={() => setElFilter('has_el')}
                            >
                                Has Earned EL <Badge bg={elFilter === 'has_el' ? 'light' : 'success'} text={elFilter === 'has_el' ? 'dark' : undefined} className="ms-1">{kpis.withEarnedEl}</Badge>
                            </Button>
                            <Button
                                size="sm"
                                className="rounded-pill px-3"
                                variant={elFilter === 'zero_el' ? 'warning' : 'outline-secondary'}
                                onClick={() => setElFilter('zero_el')}
                            >
                                Zero EL <Badge bg={elFilter === 'zero_el' ? 'light' : 'warning'} text="dark" className="ms-1">{kpis.zeroEl}</Badge>
                            </Button>
                        </div>
                    </div>
                    <DataTable
                        data={filteredEmployees}
                        searchable
                        columns={[
                            {
                                header: 'Employee',
                                accessorKey: 'name',
                                cell: ({ row }) => (
                                    <div className="d-flex align-items-center gap-2">
                                        <span className="fw-semibold">{row.original.name}</span>
                                        <Badge bg="light" text="dark" className="fw-normal">{row.original.emp_id}</Badge>
                                    </div>
                                ),
                            },
                            {
                                header: 'Department',
                                accessorKey: 'dept_name',
                                cell: ({ getValue }) => {
                                    const val = getValue()
                                    return val ? <Badge bg="secondary" className="fw-normal">{val}</Badge> : <span className="text-muted">-</span>
                                },
                            },
                            {
                                header: 'Attendance Days',
                                accessorKey: 'attendance_days',
                                cell: ({ getValue }) => <span className="fw-semibold">{getValue() ?? 0}</span>,
                            },
                            {
                                header: 'Current Streak', id: 'streak', enableSorting: false,
                                cell: ({ row }) => {
                                    const s = row.original.current_streak || 0
                                    const done = s >= elThreshold
                                    const near = !done && s >= Math.max(1, elThreshold - 5)
                                    return (
                                        <div style={{ minWidth: 140 }}>
                                            <div className="d-flex justify-content-between align-items-center small mb-1">
                                                <span>{s} / {elThreshold} days</span>
                                                {done && <Badge bg="success">Ready</Badge>}
                                                {near && <Badge bg="warning" text="dark">Almost</Badge>}
                                            </div>
                                            <ProgressBar now={streakPct(row.original)} style={{ height: 6 }}
                                                variant={done ? 'success' : near ? 'warning' : 'info'} />
                                        </div>
                                    )
                                },
                            },
                            {
                                header: 'EL Earned',
                                accessorKey: 'earned_leave_limit',
                                cell: ({ getValue }) => {
                                    const v = Number(getValue() || 0)
                                    return <Badge bg={v > 0 ? 'primary' : 'light'} text={v > 0 ? undefined : 'dark'}>{v}</Badge>
                                },
                            },
                            {
                                header: 'EL Availed',
                                accessorKey: 'earned_leave_availed',
                                cell: ({ getValue }) => {
                                    const v = Number(getValue() || 0)
                                    return <Badge bg={v > 0 ? 'warning' : 'light'} text="dark">{v}</Badge>
                                },
                            },
                            {
                                header: 'Available',
                                accessorKey: 'available',
                                cell: ({ getValue }) => {
                                    const v = Number(getValue() || 0)
                                    return <Badge bg={v > 0 ? 'success' : 'secondary'}>{v}</Badge>
                                },
                            },
                        ]}
                    />
                </Card.Body>
            </Card>

            <Card className="mt-3">
                <Card.Body>
                    <h5 className="mb-3">Recent EL Credits</h5>
                    <DataTable
                        data={recentCredits}
                        searchable={false}
                        enableExport={false}
                        enableColumnToggle={false}
                        enableReset={false}
                        enableColumnFilters={false}
                        columns={[
                            {
                                header: 'Employee',
                                accessorKey: 'employee.name',
                                cell: ({ row }) => row.original.employee ? (
                                    <div className="d-flex align-items-center gap-2">
                                        <span className="fw-semibold">{row.original.employee.name}</span>
                                        <Badge bg="light" text="dark" className="fw-normal">{row.original.employee.emp_id}</Badge>
                                    </div>
                                ) : '-',
                            },
                            { header: 'Credit Date', accessorKey: 'credit_date' },
                            {
                                header: 'Consecutive Days',
                                accessorKey: 'consecutive_days',
                                cell: ({ getValue }) => <Badge bg="success">{getValue()} days</Badge>,
                            },
                        ]}
                        emptyMessage="No EL credits yet"
                    />
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    )
}
