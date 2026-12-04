import { Head, Link, usePage } from '@inertiajs/react'
import { Card, Badge, Row, Col, ProgressBar } from 'react-bootstrap'
import DataTable from '../Components/DataTable'
import AuthenticatedLayout from '../Layouts/Authenticated'

const statusColors = { pending_hod: 'warning', pending_principal: 'info', approved: 'success', rejected: 'danger' }
const statusLabels = { pending_hod: 'Pending HOD', pending_principal: 'Pending Principal', approved: 'Approved', rejected: 'Rejected' }

const statStyles = [
    { bg: '#ede9fe', color: '#7c3aed', icon: 'building' },
    { bg: '#dbeafe', color: '#2563eb', icon: 'people' },
    { bg: '#fce7f3', color: '#db2777', icon: 'mortarboard' },
    { bg: '#fef3c7', color: '#d97706', icon: 'book' },
]

const staffStatStyles = [
    { bg: '#dbeafe', color: '#2563eb', icon: 'file-text' },
    { bg: '#fef3c7', color: '#d97706', icon: 'clock' },
    { bg: '#ede9fe', color: '#7c3aed', icon: 'journal-text' },
    { bg: '#d1fae5', color: '#059669', icon: 'calendar-check' },
]

const qa = (href, icon, label) => ({ href, icon, label })

const quickAccessByRole = {
    super_admin: [
        qa('/departments', 'building', 'Departments'),
        qa('/employees', 'people', 'Staff'),
        qa('/classes', 'mortarboard', 'Classes'),
        qa('/subjects', 'book', 'Subjects'),
        qa('/bulk-upload', 'upload', 'Bulk Upload'),
        qa('/timetable', 'calendar-week', 'Timetable'),
        qa('/leave', 'file-text', 'Leave'),
        qa('/lesson-plans', 'journal-text', 'Lesson Plan'),
        qa('/audit-log', 'clock-history', 'Audit Log'),
        qa('/login-attempts', 'shield-lock', 'Login Attempts'),
        qa('/workload', 'bar-chart', 'Workload'),
    ],
    admin: [
        qa('/departments', 'building', 'Departments'),
        qa('/employees', 'people', 'Staff'),
        qa('/classes', 'mortarboard', 'Classes'),
        qa('/subjects', 'book', 'Subjects'),
        qa('/bulk-upload', 'upload', 'Bulk Upload'),
        qa('/timetable', 'calendar-week', 'Timetable'),
        qa('/leave', 'file-text', 'Leave'),
        qa('/lesson-plans', 'journal-text', 'Lesson Plan'),
        qa('/audit-log', 'clock-history', 'Audit Log'),
        qa('/login-attempts', 'shield-lock', 'Login Attempts'),
        qa('/workload', 'bar-chart', 'Workload'),
    ],
    principal: [
        qa('/employees', 'people', 'Staff'),
        qa('/classes', 'mortarboard', 'Classes'),
        qa('/subjects', 'book', 'Subjects'),
        qa('/common-papers', 'globe2', 'Common Papers'),
        qa('/timetable', 'calendar-week', 'Timetable'),
        qa('/leave', 'file-text', 'Leave'),
        qa('/substitution', 'arrow-repeat', 'Substitution'),
        qa('/lesson-plans', 'journal-text', 'Lesson Plan'),
        qa('/lesson-reports', 'clipboard-data', 'Lesson Report'),
        qa('/workload', 'bar-chart', 'Workload'),
    ],
    vice_principal: [
        qa('/employees', 'people', 'Staff'),
        qa('/classes', 'mortarboard', 'Classes'),
        qa('/subjects', 'book', 'Subjects'),
        qa('/timetable', 'calendar-week', 'Timetable'),
        qa('/leave', 'file-text', 'Leave'),
        qa('/substitution', 'arrow-repeat', 'Substitution'),
        qa('/compensations', 'arrow-left-right', 'Compensation'),
        qa('/lesson-plans', 'journal-text', 'Lesson Plan'),
        qa('/lesson-reports', 'clipboard-data', 'Lesson Report'),
    ],
    hod: [
        qa('/employees', 'people', 'Staff'),
        qa('/subjects', 'book', 'Subjects'),
        qa('/staff-subjects', 'diagram-3', 'Staff Subjects'),
        qa('/timetable', 'calendar-week', 'Timetable'),
        qa('/leave', 'file-text', 'Leave'),
        qa('/substitution', 'arrow-repeat', 'Substitution'),
        qa('/lesson-plans', 'journal-text', 'Lesson Plan'),
        qa('/lesson-reports', 'clipboard-data', 'Lesson Report'),
        qa('/workload', 'bar-chart', 'Workload'),
    ],
    staff: [
        qa('/staff-subjects', 'diagram-3', 'My Subjects'),
        qa('/timetable', 'calendar-week', 'Timetable'),
        qa('/leave', 'file-text', 'Leave'),
        qa('/substitution', 'arrow-repeat', 'Substitution'),
        qa('/compensations', 'arrow-left-right', 'Compensation'),
        qa('/lesson-plans', 'journal-text', 'Lesson Plan'),
        qa('/lesson-reports', 'clipboard-data', 'Lesson Report'),
    ],
}

const defaultQuickAccess = [
    qa('/timetable', 'calendar-week', 'Timetable'),
    qa('/leave', 'file-text', 'Leave'),
    qa('/lesson-plans', 'journal-text', 'Lesson Plan'),
]

function getGreeting() {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 17) return 'Good afternoon'
    return 'Good evening'
}

function formatToday() {
    return new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
}

function WelcomeHero({ user, heroStats, deptName }) {
    const roleLabel = user?.role?.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    const userInitial = user?.name ? user.name.charAt(0).toUpperCase() : '?'
    const firstName = user?.name?.split(' ')[0] || 'there'

    return (
        <div className="welcome-hero mb-4">
            <div className="welcome-hero-grid" aria-hidden="true"></div>
            <div className="welcome-hero-orb welcome-hero-orb-1" aria-hidden="true"></div>
            <div className="welcome-hero-orb welcome-hero-orb-2" aria-hidden="true"></div>
            <div className="welcome-hero-content">
                <div className="welcome-hero-main">
                    <div className="welcome-eyebrow">
                        <i className="bi bi-calendar3 me-2"></i>{formatToday()}
                    </div>
                    <h2 className="welcome-greeting">
                        {getGreeting()}, {firstName}!
                    </h2>
                    <p className="welcome-subtitle">
                        Welcome back to your <span className="welcome-role-chip"><i className="bi bi-shield-check me-1"></i>{roleLabel}</span> workspace.
                    </p>

                    {heroStats.length > 0 && (
                        <div className="welcome-stats">
                            {heroStats.map((s, i) => (
                                <div key={i} className="welcome-stat">
                                    <span className="welcome-stat-icon" style={{ background: s.style.bg, color: s.style.color }}>
                                        <i className={`bi bi-${s.style.icon}`}></i>
                                    </span>
                                    <div className="welcome-stat-body">
                                        <div className="welcome-stat-value">{s.value}</div>
                                        <div className="welcome-stat-label">{s.label}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="welcome-hero-card">
                    <div className="hero-avatar-ring">
                        <div className="hero-avatar">{userInitial}</div>
                    </div>
                    <div className="hero-card-info">
                        <div className="hero-card-name">{user?.name}</div>
                        <div className="hero-card-role">{roleLabel}</div>
                        <div className="hero-card-dept"><i className="bi bi-building me-1"></i>{deptName || user?.dept_name || '—'}</div>
                    </div>
                    <div className="hero-card-secure">
                        <i className="bi bi-shield-lock-fill me-1"></i>Secure session
                    </div>
                </div>
            </div>
        </div>
    )
}

function QuickAccess({ user }) {
    const available = quickAccessByRole[user?.role] || defaultQuickAccess

    return (
        <div className="quick-access mb-4">
            <div className="quick-access-header">
                <h6 className="mb-0">
                    <i className="bi bi-lightning-charge-fill me-2"></i>Quick Access
                </h6>
            </div>
            <div className="quick-access-grid">
                {available.map((a, i) => (
                    <Link key={i} href={a.href} className="quick-access-tile">
                        <span className="quick-access-icon">
                            <i className={`bi bi-${a.icon}`}></i>
                        </span>
                        <span className="quick-access-label">{a.label}</span>
                    </Link>
                ))}
            </div>
        </div>
    )
}

function AlertsSection({ alerts }) {
    if (!alerts || alerts.length === 0) return null

    const variantStyles = {
        warning: { border: '#f59e0b', bg: '#fffbeb', text: '#92400e', badge: 'warning' },
        danger: { border: '#ef4444', bg: '#fef2f2', text: '#991b1b', badge: 'danger' },
        info: { border: '#06b6d4', bg: '#ecfeff', text: '#155e75', badge: 'info' },
    }

    return (
        <Row className="g-3 mb-4">
            {alerts.map((a, i) => {
                const st = variantStyles[a.type] || variantStyles.info
                return (
                    <Col md={alerts.length === 1 ? 12 : 6} key={i}>
                        <div
                            className="p-3 rounded-3 d-flex align-items-center justify-content-between gap-3 h-100"
                            style={{
                                background: st.bg,
                                border: `1px solid ${st.border}33`,
                                borderLeft: `4px solid ${st.border}`,
                            }}
                        >
                            <div className="d-flex align-items-start gap-2.5">
                                <span
                                    className="d-inline-flex align-items-center justify-content-center rounded-2 flex-shrink-0"
                                    style={{ width: 34, height: 34, background: `${st.border}1a`, color: st.border }}
                                >
                                    <i className={`bi bi-${a.icon}`}></i>
                                </span>
                                <div>
                                    <div className="fw-semibold d-flex align-items-center gap-2" style={{ fontSize: '0.875rem', color: st.text }}>
                                        <span>{a.title}</span>
                                        <Badge bg={st.badge} pill>{a.count}</Badge>
                                    </div>
                                    <div className="text-muted" style={{ fontSize: '0.78rem' }}>{a.message}</div>
                                </div>
                            </div>
                            <Link href={a.href} className="btn btn-sm btn-outline-dark text-nowrap">
                                {a.cta} <i className="bi bi-arrow-right ms-1"></i>
                            </Link>
                        </div>
                    </Col>
                )
            })}
        </Row>
    )
}

function TimetableBarChart({ data = [], scopeLabel }) {
    const total = data.reduce((sum, d) => sum + (d.count || 0), 0)
    const max = Math.max(...data.map((d) => d.count || 0), 1)
    const peak = data.reduce((best, d) => (d.count > (best?.count ?? -1) ? d : best), null)

    return (
        <Card className="h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
                <div>
                    <h6 className="mb-0"><i className="bi bi-bar-chart-fill me-2 text-primary"></i>Weekly Timetable Load</h6>
                    <span className="text-muted" style={{ fontSize: '0.75rem' }}>{scopeLabel} · Active semester</span>
                </div>
                <Badge bg="primary" pill>{total} slots</Badge>
            </div>

            {total === 0 ? (
                <div className="text-center text-muted py-5" style={{ fontSize: '0.85rem' }}>
                    <i className="bi bi-calendar-x d-block fs-3 mb-2 opacity-50"></i>
                    No timetable slots scheduled for the active semester.
                </div>
            ) : (
                <>
                    <div
                        className="d-flex align-items-end justify-content-between gap-2 px-2 pt-3 pb-1"
                        style={{ height: 190, borderBottom: '1px solid #e2e8f0' }}
                    >
                        {data.map((d) => {
                            const pct = Math.round(((d.count || 0) / max) * 100)
                            const isPeak = peak && d.day === peak.day && d.count > 0
                            return (
                                <div key={d.day} className="d-flex flex-column align-items-center flex-fill h-100 justify-content-end">
                                    <span
                                        className="fw-semibold mb-1"
                                        style={{ fontSize: '0.72rem', color: isPeak ? '#4f46e5' : '#475569' }}
                                    >
                                        {d.count}
                                    </span>
                                    <div
                                        title={`${d.day}: ${d.count} slot(s)`}
                                        style={{
                                            width: '100%',
                                            maxWidth: 38,
                                            height: `${Math.max(pct, d.count > 0 ? 8 : 2)}%`,
                                            borderRadius: '6px 6px 2px 2px',
                                            background: d.count === 0
                                                ? '#e2e8f0'
                                                : isPeak
                                                  ? 'linear-gradient(180deg, #4f46e5 0%, #6366f1 100%)'
                                                  : 'linear-gradient(180deg, #818cf8 0%, #a5b4fc 100%)',
                                            transition: 'height 0.35s ease',
                                        }}
                                    />
                                </div>
                            )
                        })}
                    </div>
                    <div className="d-flex justify-content-between gap-2 px-2 pt-2">
                        {data.map((d) => (
                            <div key={d.day} className="text-center flex-fill text-muted fw-semibold" style={{ fontSize: '0.75rem' }}>
                                {d.day}
                            </div>
                        ))}
                    </div>
                    {peak && peak.count > 0 && (
                        <div className="mt-3 pt-2 border-top d-flex justify-content-between text-muted" style={{ fontSize: '0.75rem' }}>
                            <span>Busiest day: <strong className="text-dark">{peak.day}</strong> ({peak.count} slots)</span>
                            <span>Avg: <strong className="text-dark">{(total / Math.max(data.length, 1)).toFixed(1)}</strong> / day</span>
                        </div>
                    )}
                </>
            )}
        </Card>
    )
}

function StatusDonutChart({ title, icon, iconColor = '#4f46e5', subtitle, items = [], emptyText = 'No records yet.' }) {
    const total = items.reduce((sum, item) => sum + (item.value || 0), 0)
    const size = 132
    const strokeWidth = 18
    const radius = (size - strokeWidth) / 2
    const circumference = 2 * Math.PI * radius

    let offset = 0
    const segments = total > 0
        ? items.filter((i) => i.value > 0).map((item) => {
            const len = (item.value / total) * circumference
            const seg = { ...item, len, offset }
            offset += len
            return seg
        })
        : []

    return (
        <Card className="h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
                <div>
                    <h6 className="mb-0"><i className={`bi bi-${icon} me-2`} style={{ color: iconColor }}></i>{title}</h6>
                    <span className="text-muted" style={{ fontSize: '0.75rem' }}>{subtitle}</span>
                </div>
                <Badge bg="secondary" pill>{total} total</Badge>
            </div>

            {total === 0 ? (
                <div className="text-center text-muted py-4" style={{ fontSize: '0.85rem' }}>
                    <i className="bi bi-pie-chart d-block fs-3 mb-2 opacity-50"></i>
                    {emptyText}
                </div>
            ) : (
                <div className="d-flex flex-column flex-sm-row align-items-center gap-4">
                    <div className="position-relative flex-shrink-0" style={{ width: size, height: size }}>
                        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                            <circle
                                cx={size / 2}
                                cy={size / 2}
                                r={radius}
                                fill="none"
                                stroke="#f1f5f9"
                                strokeWidth={strokeWidth}
                            />
                            {segments.map((seg) => (
                                <circle
                                    key={seg.label}
                                    cx={size / 2}
                                    cy={size / 2}
                                    r={radius}
                                    fill="none"
                                    stroke={seg.color}
                                    strokeWidth={strokeWidth}
                                    strokeDasharray={`${seg.len} ${circumference - seg.len}`}
                                    strokeDashoffset={-seg.offset}
                                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                                />
                            ))}
                        </svg>
                        <div
                            className="position-absolute top-50 start-50 translate-middle text-center"
                            style={{ pointerEvents: 'none' }}
                        >
                            <div className="fw-bold" style={{ fontSize: '1.25rem', lineHeight: 1.1 }}>{total}</div>
                            <div className="text-muted" style={{ fontSize: '0.68rem' }}>Total</div>
                        </div>
                    </div>

                    <div className="flex-grow-1 w-100">
                        {items.map((item) => {
                            const pct = total > 0 ? Math.round((item.value / total) * 100) : 0
                            return (
                                <div key={item.label} className="d-flex align-items-center justify-content-between py-1">
                                    <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.8rem' }}>
                                        <span
                                            className="d-inline-block rounded-circle"
                                            style={{ width: 9, height: 9, background: item.color }}
                                        />
                                        <span className="text-secondary">{item.label}</span>
                                    </div>
                                    <div className="fw-semibold" style={{ fontSize: '0.8rem' }}>
                                        {item.value} <span className="text-muted fw-normal" style={{ fontSize: '0.72rem' }}>({pct}%)</span>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>
            )}
        </Card>
    )
}

function LeaveBalanceCard({ items = [] }) {
    if (!items || items.length === 0) return null

    return (
        <Card className="h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
                <div>
                    <h6 className="mb-0"><i className="bi bi-wallet2 me-2 text-success"></i>Leave &amp; Permission Balance</h6>
                    <span className="text-muted" style={{ fontSize: '0.75rem' }}>Availed vs annual allowance</span>
                </div>
                <Link href="/leave-balance" className="text-decoration-none" style={{ fontSize: '0.78rem' }}>
                    Details <i className="bi bi-arrow-right"></i>
                </Link>
            </div>
            <div className="d-flex flex-column gap-3">
                {items.map((b) => {
                    const pct = b.limit > 0 ? Math.min(100, Math.round((b.availed / b.limit) * 100)) : 0
                    const remaining = Math.max(0, b.limit - b.availed)
                    const variant = pct >= 90 ? 'danger' : pct >= 70 ? 'warning' : 'primary'
                    return (
                        <div key={b.label}>
                            <div className="d-flex justify-content-between align-items-center mb-1" style={{ fontSize: '0.8rem' }}>
                                <span className="fw-semibold text-dark">{b.label}</span>
                                <span className="text-muted">
                                    <strong className="text-dark">{b.availed}</strong> / {b.limit} used
                                    <span className="ms-2 text-success fw-semibold">({remaining} left)</span>
                                </span>
                            </div>
                            <ProgressBar now={pct} variant={variant} style={{ height: 7 }} />
                        </div>
                    )
                })}
            </div>
        </Card>
    )
}

export default function Dashboard({ stats = {}, pendingLeaves, recentPlans, todaySlots, alerts = [], charts = {}, deptName }) {
    const { auth } = usePage().props
    const user = auth?.user
    const isStaff = stats.my_leave_count !== undefined
    const isHod = user?.role === 'hod'
    const scopeLabel = isStaff ? 'Your schedule' : isHod ? 'Department schedule' : 'Institution-wide'

    const adminStats = stats.departments_count !== undefined ? [
        { value: stats.departments_count, label: isHod ? 'Department' : 'Departments', style: statStyles[0] },
        { value: stats.employees_count, label: 'Active Staff', style: statStyles[1] },
        { value: stats.classes_count, label: 'Classes', style: statStyles[2] },
        { value: stats.subjects_count, label: 'Subjects', style: statStyles[3] },
    ] : []

    const staffStats = isStaff ? [
        { value: stats.my_leave_count, label: 'Total Leaves', style: staffStatStyles[0] },
        { value: stats.my_pending_leave, label: 'Pending Leaves', style: staffStatStyles[1] },
        { value: stats.my_plans_count, label: 'Lesson Plans', style: staffStatStyles[2] },
        { value: stats.my_classes_today, label: 'Classes Today', style: staffStatStyles[3] },
    ] : []

    const heroStats = adminStats.length > 0 ? adminStats : staffStats

    const weeklySlotsTotal = (charts.timetableByDay || []).reduce((s, d) => s + (d.count || 0), 0)
    const leaveItems = charts.leaveByStatus || []
    const leaveTotal = leaveItems.reduce((s, i) => s + (i.value || 0), 0)
    const leaveApproved = leaveItems.find((i) => i.label === 'Approved')?.value || 0
    const planItems = charts.lessonPlanByStatus || []
    const planTotal = planItems.reduce((s, i) => s + (i.value || 0), 0)
    const planApproved = planItems.find((i) => i.label === 'Approved')?.value || 0
    const pendingActionTotal = alerts.reduce((s, a) => s + (a.count || 0), 0)

    return (
        <AuthenticatedLayout>
            <Head title="Dashboard - Master Timetable" />

            <WelcomeHero user={user} heroStats={heroStats} deptName={deptName} />

            <AlertsSection alerts={alerts} />

            <Row className="g-3 mb-4">
                <Col sm={6} lg={3}>
                    <Card className="h-100">
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted text-uppercase fw-semibold" style={{ fontSize: '0.7rem', letterSpacing: '0.4px' }}>Weekly Timetable</div>
                                <div className="fw-bold fs-4 mt-1">{weeklySlotsTotal}</div>
                                <div className="text-muted" style={{ fontSize: '0.75rem' }}>{scopeLabel} slots</div>
                            </div>
                            <span className="rounded-3 d-inline-flex align-items-center justify-content-center" style={{ width: 42, height: 42, background: '#eef2ff', color: '#4f46e5' }}>
                                <i className="bi bi-calendar3-week fs-5"></i>
                            </span>
                        </div>
                    </Card>
                </Col>
                <Col sm={6} lg={3}>
                    <Card className="h-100">
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted text-uppercase fw-semibold" style={{ fontSize: '0.7rem', letterSpacing: '0.4px' }}>Leave Approval</div>
                                <div className="fw-bold fs-4 mt-1">{leaveTotal > 0 ? `${Math.round((leaveApproved / leaveTotal) * 100)}%` : '—'}</div>
                                <div className="text-muted" style={{ fontSize: '0.75rem' }}>{leaveApproved} of {leaveTotal} approved</div>
                            </div>
                            <span className="rounded-3 d-inline-flex align-items-center justify-content-center" style={{ width: 42, height: 42, background: '#ecfdf5', color: '#10b981' }}>
                                <i className="bi bi-check2-circle fs-5"></i>
                            </span>
                        </div>
                    </Card>
                </Col>
                <Col sm={6} lg={3}>
                    <Card className="h-100">
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted text-uppercase fw-semibold" style={{ fontSize: '0.7rem', letterSpacing: '0.4px' }}>Lesson Plans</div>
                                <div className="fw-bold fs-4 mt-1">{planTotal > 0 ? `${Math.round((planApproved / planTotal) * 100)}%` : '—'}</div>
                                <div className="text-muted" style={{ fontSize: '0.75rem' }}>{planApproved} of {planTotal} approved</div>
                            </div>
                            <span className="rounded-3 d-inline-flex align-items-center justify-content-center" style={{ width: 42, height: 42, background: '#f5f3ff', color: '#7c3aed' }}>
                                <i className="bi bi-journal-check fs-5"></i>
                            </span>
                        </div>
                    </Card>
                </Col>
                <Col sm={6} lg={3}>
                    <Card className="h-100">
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted text-uppercase fw-semibold" style={{ fontSize: '0.7rem', letterSpacing: '0.4px' }}>Pending Actions</div>
                                <div className="fw-bold fs-4 mt-1">{pendingActionTotal}</div>
                                <div className="text-muted" style={{ fontSize: '0.75rem' }}>{pendingActionTotal === 0 ? 'All caught up' : `${alerts.length} category alert(s)`}</div>
                            </div>
                            <span className="rounded-3 d-inline-flex align-items-center justify-content-center" style={{ width: 42, height: 42, background: pendingActionTotal > 0 ? '#fef3c7' : '#f1f5f9', color: pendingActionTotal > 0 ? '#d97706' : '#64748b' }}>
                                <i className="bi bi-bell fs-5"></i>
                            </span>
                        </div>
                    </Card>
                </Col>
            </Row>

            <Row className="g-3 mb-4">
                <Col lg={6}>
                    <TimetableBarChart data={charts.timetableByDay || []} scopeLabel={scopeLabel} />
                </Col>
                <Col lg={6}>
                    {isStaff && charts.leaveBalance ? (
                        <LeaveBalanceCard items={charts.leaveBalance} />
                    ) : (
                        <StatusDonutChart
                            title="Leave Requests Status"
                            icon="calendar2-check"
                            iconColor="#10b981"
                            subtitle={`${scopeLabel} leave distribution`}
                            items={leaveItems}
                            emptyText="No leave requests recorded."
                        />
                    )}
                </Col>
                <Col lg={6}>
                    <StatusDonutChart
                        title="Lesson Plans Status"
                        icon="journal-richtext"
                        iconColor="#7c3aed"
                        subtitle={`${scopeLabel} · Active semester`}
                        items={planItems}
                        emptyText="No lesson plans submitted for this semester."
                    />
                </Col>
                {isStaff && (
                    <Col lg={6}>
                        <StatusDonutChart
                            title="My Leave Requests"
                            icon="calendar2-check"
                            iconColor="#10b981"
                            subtitle="Leave request status breakdown"
                            items={leaveItems}
                            emptyText="You have not submitted any leave requests."
                        />
                    </Col>
                )}
            </Row>

            <QuickAccess user={user} />

            {isStaff && todaySlots?.length > 0 && (
                <Card className="mb-4">
                    <h6><i className="bi bi-calendar-check me-2"></i>Today's Schedule</h6>
                    <DataTable data={todaySlots} columns={[
                        { header: 'Period', accessorKey: 'period_no' },
                        { header: 'Subject', cell: ({ row }) => `${row.original.subject?.name} (${row.original.subject?.code})` },
                        {
                            header: 'Class', cell: ({ row }) => (
                                <>
                                    {row.original.class?.name}
                                    {row.original.is_combined && <Badge bg="dark" className="ms-2" style={{ fontSize: '10px' }}><i className="bi bi-link-45deg me-1"></i>Combined</Badge>}
                                </>
                            )
                        },
                        { header: 'Room', accessorKey: 'room_no', cell: ({ getValue }) => getValue() || '-' },
                    ]} pageSize={20} />
                </Card>
            )}

            {isStaff && recentPlans?.length > 0 && (
                <Card className="mb-4">
                    <h6><i className="bi bi-journal-text me-2"></i>Recent Lesson Plans</h6>
                    <DataTable data={recentPlans} columns={[
                        { header: 'Date', accessorKey: 'plan_date' },
                        { header: 'Topic', accessorKey: 'topic' },
                        { header: 'Subject', accessorKey: 'subject.name' },
                        { header: 'Class', accessorKey: 'class.name' },
                        { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => (
                            <Badge bg={statusColors[getValue()] || 'secondary'}>{statusLabels[getValue()] || getValue()}</Badge>
                        )},
                    ]} pageSize={20} />
                </Card>
            )}

            {pendingLeaves?.length > 0 && (
                <Card className="mb-4">
                    <h6><i className="bi bi-bell me-2"></i>Pending Leave Requests</h6>
                    <DataTable data={pendingLeaves} columns={[
                        { header: 'Employee', accessorKey: 'employee.name' },
                        { header: 'Nature', accessorKey: 'nature' },
                        { header: 'Date', accessorKey: 'leave_date' },
                        { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => (
                            <Badge bg={statusColors[getValue()] || 'secondary'}>{statusLabels[getValue()] || getValue()?.replace(/_/g, ' ')}</Badge>
                        )},
                    ]} pageSize={20} />
                    <Link href="/leave" className="text-decoration-none small mt-2 d-inline-block">
                        View all leaves <i className="bi bi-arrow-right"></i>
                    </Link>
                </Card>
            )}

            {!stats.departments_count && !isStaff && (
                <Card>
                    <div className="empty-state">
                        <i className="bi bi-speedometer2"></i>
                        <p>Welcome to Master Timetable</p>
                    </div>
                </Card>
            )}
        </AuthenticatedLayout>
    )
}
