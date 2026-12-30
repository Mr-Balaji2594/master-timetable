import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Modal, Form, Row, Col, Badge, Alert } from 'react-bootstrap'
import { useState, useEffect, useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { formatTime12 } from '../../Helpers/timeFormat'
import { Time12Field } from '../../Components/Time12Input'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Select2 from '../../Components/Select2'
import Select2Field from '../../Components/Select2Field'
import FormField from '../../Components/FormField'
import DataTable from '../../Components/DataTable'
import FormErrors from '../../Components/FormErrors'
import FlashAlert from '../../Components/FlashAlert'
import ActionGroup from '../../Components/ActionGroup'
import Swal from 'sweetalert2'
import AuthenticatedLayout from '../../Layouts/Authenticated'

const statusColors = { pending_hod: 'warning', pending_principal: 'info', approved: 'success', rejected: 'danger' }
const statusLabels = { pending_hod: 'Pending HOD', pending_principal: 'Pending Principal', approved: 'Approved', rejected: 'Rejected' }

const natureOptions = [
    { value: 'casual', label: 'Casual' }, { value: 'medical', label: 'Medical' },
    { value: 'onduty', label: 'On Duty' }, { value: 'early_permission', label: 'Early Permission' },
    { value: 'late_permission', label: 'Late Permission' }, { value: 'deputation', label: 'Deputation' },
    { value: 'earned', label: 'Earned (EL)' },
    { value: 'loss_of_pay', label: 'LP (Loss of Pay)' }
]

const balanceKeys = {
    casual: { limitKey: 'casual_leave_limit', availedKey: 'casual_leave_availed' },
    medical: { limitKey: 'medical_leave_limit', availedKey: 'medical_leave_availed' },
    onduty: { limitKey: 'onduty_leave_limit', availedKey: 'onduty_leave_availed' },
    early_permission: { limitKey: 'early_permission_limit', availedKey: 'early_permission_availed' },
    late_permission: { limitKey: 'late_permission_limit', availedKey: 'late_permission_availed' },
    deputation: { limitKey: 'deputation_limit', availedKey: 'deputation_availed' },
    earned: { limitKey: 'earned_leave_limit', availedKey: 'earned_leave_availed' },
    loss_of_pay: { limitKey: null, availedKey: 'loss_of_pay_availed' },
}

const PERMISSION_NATURES = ['early_permission', 'late_permission']
const HALF_DAY_NATURES = ['casual', 'medical', 'earned', 'loss_of_pay']

const schema = z.object({
    employee_id: z.string().min(1),
    leave_date: z.string().min(1, 'Leave date is required'),
    due_date: z.string().optional(),
    nature: z.string().min(1, 'Nature is required'),
    days: z.string().min(1, 'Duration is required'),
    reason: z.string().optional(),
    half_day: z.boolean().optional(),
    start_time: z.string().optional(),
    due_time: z.string().optional(),
}).superRefine((data, ctx) => {
    if (data.nature !== 'loss_of_pay' && !data.reason) {
        ctx.addIssue({ code: 'custom', message: 'Reason is required', path: ['reason'] })
    }
    if (PERMISSION_NATURES.includes(data.nature)) {
        if (!data.start_time) ctx.addIssue({ code: 'custom', message: 'Start time is required', path: ['start_time'] })
        if (!data.due_time) ctx.addIssue({ code: 'custom', message: 'Due time is required', path: ['due_time'] })
        if (data.start_time && data.due_time && data.due_time <= data.start_time) {
            ctx.addIssue({ code: 'custom', message: 'Due time must be after start time', path: ['due_time'] })
        }
    } else {
        if (!data.due_date) {
            ctx.addIssue({ code: 'custom', message: 'Due date is required', path: ['due_date'] })
        } else if (data.leave_date && data.due_date < data.leave_date) {
            ctx.addIssue({ code: 'custom', message: 'Due date must be on or after leave date', path: ['due_date'] })
        }
    }
})

function calcDays(start, end) {
    if (!start || !end) return '1'
    const s = new Date(start), e = new Date(end)
    if (e < s) return '1'
    const diff = Math.floor((e - s) / (1000 * 60 * 60 * 24)) + 1
    return String(diff)
}

export default function Index({ leaves, employees, leaveBalance, monthlyPermissionCounts = {}, impactContext = {} }) {
    const { auth, flash, settings } = usePage().props
    const user = auth?.user
    const [show, setShow] = useState(false)
    const [showDetail, setShowDetail] = useState(false)
    const [detail, setDetail] = useState(null)
    const [edit, setEdit] = useState(null)
    const [autoHalfDayNotice, setAutoHalfDayNotice] = useState('')
    const [filter, setFilter] = useState({ status: '', employee_id: '', nature: '' })
    const [selected, setSelected] = useState(() => new Set())

    const isStaff = !['admin', 'principal', 'vice_principal', 'hod'].includes(user?.role)
    const windowEnabled = settings?.leave_entry_window_enabled ?? true
    const windowDays = Math.max(1, Number(settings?.leave_entry_window_days ?? 3))
    const monthlyPermissionLimit = Math.max(0, Number(settings?.monthly_permission_limit ?? 2))
    const permissionAutoHalfDay = settings?.permission_auto_half_day_enabled ?? true
    const canEnterOldDates = ['admin'].includes(user?.role) || !windowEnabled
    const formatLocalDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const todayDate = formatLocalDate(new Date())
    const minLeaveDate = (() => {
        if (canEnterOldDates) return undefined
        const d = new Date()
        d.setDate(d.getDate() - (windowDays - 1))
        return formatLocalDate(d)
    })()
    const isHod = Boolean(user?.acts_as_hod || user?.role === 'hod')
    const isPrincipalAdmin = ['principal', 'admin'].includes(user?.role)
    const isApprover = isHod || isPrincipalAdmin

    const defaults = { employee_id: String(user?.id ?? ''), leave_date: '', due_date: '', start_time: '', due_time: '', nature: 'casual', days: '1', reason: '', half_day: false }
    const [attachmentFile, setAttachmentFile] = useState(null)
    const { control, handleSubmit, reset, setError, setValue, register, formState: { errors } } = useForm({
        resolver: zodResolver(schema), defaultValues: defaults
    })

    const leaveDate = useWatch({ control, name: 'leave_date' })
    const dueDate = useWatch({ control, name: 'due_date' })
    const nature = useWatch({ control, name: 'nature' })
    const halfDay = useWatch({ control, name: 'half_day' })
    const startTime = useWatch({ control, name: 'start_time' })
    const dueTime = useWatch({ control, name: 'due_time' })

    const isPermission = PERMISSION_NATURES.includes(nature)

    const visibleNatureOptions = natureOptions.filter((opt) => {
        if (opt.value === 'casual' && leaveBalance && Number(leaveBalance.casual_leave_limit) === 0 && nature !== 'casual') {
            return false
        }
        if (opt.value === 'medical' && leaveBalance && Number(leaveBalance.medical_leave_limit) === 0 && nature !== 'medical') {
            return false
        }
        return true
    })

    function calcHours(start, end) {
        if (!start || !end) return '0'
        const [sh, sm] = start.split(':').map(Number)
        const [eh, em] = end.split(':').map(Number)
        const mins = (eh * 60 + em) - (sh * 60 + sm)
        return mins > 0 ? String(mins / 60) : '0'
    }

    useEffect(() => {
        if (leaveDate && (!dueDate || dueDate < leaveDate)) {
            setValue('due_date', leaveDate)
        }
    }, [leaveDate, dueDate, setValue])

    useEffect(() => {
        if (isPermission) {
            setValue('days', calcHours(startTime, dueTime))
        } else if (halfDay) {
            if (leaveDate && dueDate !== leaveDate) {
                setValue('due_date', leaveDate)
            }
            setValue('days', '0.5')
        } else {
            setValue('days', calcDays(leaveDate, dueDate))
        }
    }, [isPermission, startTime, dueTime, leaveDate, dueDate, halfDay, setValue])

    useEffect(() => {
        if (!HALF_DAY_NATURES.includes(nature) && halfDay) {
            setValue('half_day', false)
        }
    }, [nature, halfDay, setValue])

    const casualExhausted = !!leaveBalance && (Number(leaveBalance.casual_leave_limit ?? 0) - Number(leaveBalance.casual_leave_availed ?? 0)) <= 0
    const medicalExhausted = !!leaveBalance && (Number(leaveBalance.medical_leave_limit ?? 0) - Number(leaveBalance.medical_leave_availed ?? 0)) <= 0

    const selectedMonth = leaveDate ? String(leaveDate).slice(0, 7) : ''
    const editingSameMonthPermission = Boolean(
        edit &&
        PERMISSION_NATURES.includes(edit.nature) &&
        edit.status !== 'rejected' &&
        String(edit.leave_date || '').slice(0, 7) === selectedMonth
    )
    const permissionsUsedInMonth = selectedMonth
        ? Math.max(0, Number(monthlyPermissionCounts[selectedMonth] ?? 0) - (editingSameMonthPermission ? 1 : 0))
        : 0
    const monthlyPermissionReached = Boolean(selectedMonth) && permissionsUsedInMonth >= monthlyPermissionLimit
    const blockedByMonthlyPermission = isPermission && monthlyPermissionReached && !permissionAutoHalfDay

    useEffect(() => {
        if (!show || !isPermission || !monthlyPermissionReached || !permissionAutoHalfDay) return

        const candidates = [
            { key: 'casual', limitKey: 'casual_leave_limit', availedKey: 'casual_leave_availed' },
            { key: 'medical', limitKey: 'medical_leave_limit', availedKey: 'medical_leave_availed' },
            { key: 'earned', limitKey: 'earned_leave_limit', availedKey: 'earned_leave_availed' },
        ]
        let targetNature = 'loss_of_pay'
        for (const c of candidates) {
            const rem = leaveBalance ? Number(leaveBalance[c.limitKey] ?? 0) - Number(leaveBalance[c.availedKey] ?? 0) : 0
            if (rem >= 0.5) {
                targetNature = c.key
                break
            }
        }

        setValue('nature', targetNature)
        setValue('half_day', true)
        setValue('days', '0.5')
        if (leaveDate) setValue('due_date', leaveDate)
        setValue('start_time', '')
        setValue('due_time', '')
        setAutoHalfDayNotice(
            `You have already used ${permissionsUsedInMonth}/${monthlyPermissionLimit} permission(s) in ${selectedMonth}. Automatically toggled Half Day Leave.`
        )
    }, [show, isPermission, monthlyPermissionReached, permissionAutoHalfDay, permissionsUsedInMonth, monthlyPermissionLimit, selectedMonth, leaveDate, leaveBalance, setValue])

    useEffect(() => {
        if (edit) return
        if (casualExhausted && nature === 'casual') {
            setValue('nature', 'loss_of_pay')
        }
        if (medicalExhausted && nature === 'medical') {
            setValue('nature', 'loss_of_pay')
        }
    }, [edit, nature, casualExhausted, medicalExhausted, setValue])

    const bk = balanceKeys[nature] || {}
    const isLP = nature === 'loss_of_pay'
    const limit = isLP ? null : (bk.limitKey && leaveBalance ? (leaveBalance[bk.limitKey] ?? 0) : 0)
    const availed = bk.availedKey && leaveBalance ? (leaveBalance[bk.availedKey] ?? 0) : 0
    const availableNum = isLP ? 1 : Number(limit) - Number(availed)
    const available = isLP ? String(availed) : availableNum.toFixed(1).replace(/\.0$/, '')
    const natureLabel = natureOptions.find(o => o.value === nature)?.label || nature
    const monthlyPermissionRemaining = Math.max(0, monthlyPermissionLimit - permissionsUsedInMonth)
    const noBalance = (isLP || isPermission) ? false : availableNum <= 0

    const openApply = () => {
        const preferred = !casualExhausted
            ? 'casual'
            : (!medicalExhausted ? 'medical' : 'loss_of_pay')
        reset({ ...defaults, leave_date: todayDate, due_date: todayDate, nature: preferred })
        setAutoHalfDayNotice('')
        setEdit(null)
        setShow(true)
    }

    const openEdit = (l) => {
        reset({
            ...defaults,
            employee_id: String(l.employee_id ?? user.id),
            leave_date: l.leave_date ? String(l.leave_date).slice(0, 10) : '',
            due_date: l.due_date ? String(l.due_date).slice(0, 10) : '',
            start_time: l.start_time ? l.start_time.slice(0, 5) : '',
            due_time: l.due_time ? l.due_time.slice(0, 5) : '',
            nature: l.nature || 'casual',
            days: String(l.days ?? '1'),
            half_day: HALF_DAY_NATURES.includes(l.nature) && Number(l.days) === 0.5,
            reason: l.reason || '',
        })
        setAutoHalfDayNotice('')
        setEdit(l)
        setAttachmentFile(null)
        setShow(true)
    }

    const canManageRequest = (l) => {
        if (user?.role === 'admin') return true
        const s = l.status || 'pending_hod'
        if (['approved', 'rejected'].includes(s)) return false
        if (user?.id != l.employee_id) return false
        return user?.role === 'staff' ? s === 'pending_hod' : true
    }

    const submit = handleSubmit((formData) => {
        const checkingOwnBalance = !edit || edit.employee_id == user?.id
        if (checkingOwnBalance && (noBalance || blockedByMonthlyPermission)) return
        const done = () => { setShow(false); setEdit(null); setAttachmentFile(null); reset(defaults) }
        const onError = (serverErrors) => Object.entries(serverErrors).forEach(([k, msgs]) => setError(k, { message: Array.isArray(msgs) ? msgs[0] : msgs }))
        const url = edit ? `/leave/${edit.id}` : '/leave'
        if (attachmentFile) {
            const payload = edit ? { ...formData, attachment: attachmentFile, _method: 'put' } : { ...formData, attachment: attachmentFile }
            router.post(url, payload, { onSuccess: done, onError, preserveState: true, forceFormData: true })
        } else {
            const method = edit ? 'put' : 'post'
            router[method](url, formData, { onSuccess: done, onError, preserveState: true })
        }
    })

    const handleDelete = (l) => {
        const r = Swal.fire({
            title: 'Delete Request?',
            text: 'This leave request will be permanently removed.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc3545',
            cancelButtonColor: '#6c757d',
            confirmButtonText: 'Delete',
            cancelButtonText: 'Cancel',
        })
        r.then(res => { if (res.isConfirmed) router.delete(`/leave/${l.id}`, { preserveState: true }) })
    }

    const stats = useMemo(() => {
        const list = leaves || []
        return {
            total: list.length,
            pending_hod: list.filter(l => (l.status || 'pending_hod') === 'pending_hod').length,
            pending_principal: list.filter(l => l.status === 'pending_principal').length,
            approved: list.filter(l => l.status === 'approved').length,
            rejected: list.filter(l => l.status === 'rejected').length,
        }
    }, [leaves])

    const filtered = leaves.filter(l =>
        (!filter.status || (l.status || 'pending_hod') === filter.status) &&
        (!filter.employee_id || l.employee_id == filter.employee_id) &&
        (!filter.nature || l.nature === filter.nature)
    )

    const canBulkSelect = (l) => {
        const s = l.status || 'pending_hod'
        if (isPrincipalAdmin) return ['pending_hod', 'pending_principal'].includes(s)
        if (isHod) return s === 'pending_hod'
        return false
    }

    const selectable = filtered.filter(canBulkSelect)
    const allSelected = selectable.length > 0 && selectable.every(l => selected.has(l.id))

    const toggleSelect = (id) => {
        setSelected(prev => {
            const next = new Set(prev)
            next.has(id) ? next.delete(id) : next.add(id)
            return next
        })
    }

    const toggleSelectAll = () => {
        if (allSelected) setSelected(new Set())
        else setSelected(new Set(selectable.map(l => l.id)))
    }

    const clearSelection = () => setSelected(new Set())

    const bulkConfirm = (title, text, url, color = '#198754', confirmText = 'Yes') => {
        Swal.fire({ title, text, icon: 'question', showCancelButton: true, confirmButtonColor: color, cancelButtonColor: '#6c757d', confirmButtonText: confirmText, cancelButtonText: 'Cancel' })
            .then(r => {
                if (r.isConfirmed) {
                    router.post(url, { ids: [...selected] }, { preserveState: true, onSuccess: clearSelection })
                }
            })
    }

    return (
        <AuthenticatedLayout>
            <Head title="Leave - Master Timetable" />
            <FlashAlert message={flash?.success} />

            <FlashAlert message={flash?.error} variant="danger" />

            <Card className="mb-3">
                <Card.Body className="py-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div>
                            <h5 className="mb-1">Leave Requests</h5>
                            <div className="text-muted small">
                                Apply for leave or permissions, track approvals, and review remaining balances.
                            </div>
                        </div>
                        <Button onClick={openApply}><i className="bi bi-plus-lg me-1"></i>Apply Leave</Button>
                    </div>

                    <div className="d-flex flex-wrap align-items-center gap-2 p-2 rounded bg-light border mb-3 small">
                        <span className="fw-semibold text-dark me-1">
                            <i className="bi bi-diagram-3 me-1 text-primary"></i>Approval Flow:
                        </span>
                        <Badge bg="warning" text="dark">1. Pending HOD</Badge>
                        <i className="bi bi-arrow-right text-muted"></i>
                        <Badge bg="info">2. Pending Principal</Badge>
                        <i className="bi bi-arrow-right text-muted"></i>
                        <Badge bg="success">3. Approved</Badge>
                        <span className="text-muted ms-auto">LP (Loss of Pay) is auto-selected if Casual/Medical balance is 0</span>
                    </div>

                    {leaveBalance && (
                        <Row className="g-2 mb-3">
                            {[
                                { label: 'Casual Remaining', rem: Number(leaveBalance.casual_leave_limit ?? 0) - Number(leaveBalance.casual_leave_availed ?? 0), limit: leaveBalance.casual_leave_limit ?? 0, unit: 'days', color: 'primary' },
                                { label: 'Medical Remaining', rem: Number(leaveBalance.medical_leave_limit ?? 0) - Number(leaveBalance.medical_leave_availed ?? 0), limit: leaveBalance.medical_leave_limit ?? 0, unit: 'days', color: 'info' },
                                { label: 'Earned (EL) Remaining', rem: Number(leaveBalance.earned_leave_limit ?? 0) - Number(leaveBalance.earned_leave_availed ?? 0), limit: leaveBalance.earned_leave_limit ?? 0, unit: 'days', color: 'success' },
                                { label: 'LP Used', rem: Number(leaveBalance.loss_of_pay_availed ?? 0), limit: null, unit: 'days', color: 'secondary' },
                            ].map((b) => (
                                <Col xs={6} md={3} key={b.label}>
                                    <div className="p-2 rounded border bg-light">
                                        <div className="text-muted small">{b.label}</div>
                                        <div className={`fw-bold fs-6 text-${b.rem <= 0 && b.limit !== null ? 'danger' : b.color}`}>
                                            {Number(b.rem).toFixed(1).replace(/\.0$/, '')}
                                            {b.limit !== null ? <span className="text-muted fw-normal small"> / {b.limit} {b.unit}</span> : <span className="text-muted fw-normal small"> {b.unit}</span>}
                                        </div>
                                    </div>
                                </Col>
                            ))}
                        </Row>
                    )}

                    <Row className="g-2 mb-3">
                        {[
                            { key: '', label: 'Total', count: stats.total, color: 'primary' },
                            { key: 'pending_hod', label: 'Pending HOD', count: stats.pending_hod, color: 'warning' },
                            { key: 'pending_principal', label: 'Pending Principal', count: stats.pending_principal, color: 'info' },
                            { key: 'approved', label: 'Approved', count: stats.approved, color: 'success' },
                            { key: 'rejected', label: 'Rejected', count: stats.rejected, color: 'danger' },
                        ].filter(c => !(user?.role === 'principal' && c.key === 'pending_hod')).map((card) => (
                            <Col xs={6} md key={card.key || 'all'}>
                                <div
                                    role="button"
                                    onClick={() => setFilter(f => ({ ...f, status: card.key }))}
                                    className={`p-2 rounded border ${filter.status === card.key ? `border-${card.color} bg-${card.color} bg-opacity-10` : 'bg-white'}`}
                                >
                                    <div className="text-muted small">{card.label}</div>
                                    <div className={`fs-5 fw-bold text-${card.color === 'primary' ? 'dark' : card.color}`}>{card.count}</div>
                                </div>
                            </Col>
                        ))}
                    </Row>

                    <Row className="mb-3 g-2">
                        <Col md={3}><Select2 value={filter.status} onChange={v => setFilter(f => ({ ...f, status: v }))}
                            options={[
                                { value: 'pending_hod', label: 'Pending HOD' },
                                { value: 'pending_principal', label: 'Pending Principal' },
                                { value: 'approved', label: 'Approved' },
                                { value: 'rejected', label: 'Rejected' },
                            ].filter(o => !(user?.role === 'principal' && o.value === 'pending_hod'))} placeholder="All Status" /></Col>
                        <Col md={3}><Select2 value={filter.nature} onChange={v => setFilter(f => ({ ...f, nature: v }))}
                            options={natureOptions} placeholder="All Leave Types" /></Col>
                        {!isStaff && <Col md={3}><Select2 value={filter.employee_id} onChange={v => setFilter(f => ({ ...f, employee_id: v }))}
                            options={employees?.map(e => ({ value: e.id, label: e.name }))} placeholder="All Employees" /></Col>}
                    </Row>
                    {isApprover && selected.size > 0 && (
                        <Row className="mb-3 g-2 align-items-center p-2 bg-light rounded border">
                            <Col md={4}>
                                <strong>{selected.size}</strong> selected
                                <Button size="sm" variant="link" className="ms-2 p-0" onClick={clearSelection}>Clear</Button>
                            </Col>
                            <Col md={8} className="text-md-end">
                                {isHod && (
                                    <Button size="sm" variant="success" className="me-2" onClick={() => bulkConfirm('Forward Selected?', `Forward ${selected.size} leave request(s) to the principal?`, '/leave/bulk-approve-hod', '#198754', 'Forward')}>
                                        <i className="bi bi-check2-all me-1"></i>Forward Selected
                                    </Button>
                                )}
                                {isPrincipalAdmin && (
                                    <Button size="sm" variant="success" className="me-2" onClick={() => bulkConfirm('Approve Selected?', `Approve ${selected.size} leave request(s)?`, '/leave/bulk-approve-principal', '#198754', 'Approve')}>
                                        <i className="bi bi-check2-all me-1"></i>Approve Selected
                                    </Button>
                                )}
                                <Button size="sm" variant="danger" onClick={() => bulkConfirm('Reject Selected?', `Reject ${selected.size} leave request(s)?`, '/leave/bulk-reject', '#dc3545', 'Reject')}>
                                    <i className="bi bi-x-lg me-1"></i>Reject Selected
                                </Button>
                            </Col>
                        </Row>
                    )}
                    <DataTable data={filtered} columns={[
                        ...(isApprover ? [{
                            id: 'select',
                            enableSorting: false,
                            enableColumnFilter: false,
                            header: () => <Form.Check type="checkbox" aria-label="Select all" checked={allSelected} onChange={toggleSelectAll} />,
                            cell: ({ row }) => {
                                const l = row.original
                                const eligible = canBulkSelect(l)
                                return <Form.Check type="checkbox" aria-label="Select" disabled={!eligible} checked={eligible && selected.has(l.id)} onChange={() => toggleSelect(l.id)} />
                            }
                        }] : []),
                        { header: 'Employee', accessorKey: 'employee.name' },
                        { header: 'Leave Date', accessorKey: 'leave_date', cell: ({ row }) => { const d = row.original.leave_date; if (!d) return '-'; const [y, m, day] = String(d).slice(0, 10).split('-'); return `${day}/${m}/${y}` } },
                        { header: 'Due Date', accessorKey: 'due_date', cell: ({ row }) => { const d = row.original.due_date; if (!d) return '-'; const [y, m, day] = String(d).slice(0, 10).split('-'); return `${day}/${m}/${y}` } },
                        {
                            header: 'Time',
                            id: 'time',
                            cell: ({ row }) => {
                                const s = row.original.start_time
                                const e = row.original.due_time
                                return s && e ? `${formatTime12(s)} - ${formatTime12(e)}` : '—'
                            }
                        },
                        { header: 'Nature', accessorKey: 'nature', cell: ({ row }) => natureOptions.find(o => o.value === row.original.nature)?.label || row.original.nature },
                        {
                            header: 'Days / Hours',
                            id: 'duration',
                            cell: ({ row }) => PERMISSION_NATURES.includes(row.original.nature)
                                ? `${row.original.days} hr`
                                : row.original.days || 1
                        },
                        { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => { const s = getValue() || 'pending_hod'; return <Badge bg={statusColors[s] || 'secondary'}>{statusLabels[s] || s}</Badge> } },
                        { header: 'Actions', id: 'actions', enableSorting: false, cell: ({ row }) => {
                            const id = row.original.id
                            const status = row.original.status || 'pending_hod'
                            const confirm = (opts) => Swal.fire({ title: opts.title, text: opts.text, icon: 'question', showCancelButton: true, confirmButtonColor: opts.color || '#198754', cancelButtonColor: '#6c757d', confirmButtonText: opts.confirmText || 'Yes', cancelButtonText: 'Cancel' })
                            return (
                                <ActionGroup
                                    maxVisible={2}
                                    actions={[
                                        {
                                            key: 'view',
                                            label: 'View details',
                                            icon: 'bi-eye',
                                            variant: 'outline-secondary',
                                            onClick: () => { setDetail(row.original); setShowDetail(true) },
                                        },
                                        canManageRequest(row.original) && {
                                            key: 'edit',
                                            label: 'Edit',
                                            icon: 'bi-pencil-square',
                                            variant: 'outline-primary',
                                            onClick: () => openEdit(row.original),
                                        },
                                        canManageRequest(row.original) && {
                                            key: 'delete',
                                            label: 'Delete',
                                            icon: 'bi-trash',
                                            variant: 'outline-danger',
                                            onClick: () => handleDelete(row.original),
                                        },
                                        isHod && status === 'pending_hod' && Number(row.original.employee_id) !== Number(user?.id) && {
                                            key: 'forward',
                                            label: 'Forward',
                                            icon: 'bi-check',
                                            variant: 'outline-success',
                                            onClick: () => confirm({ title: 'Forward Leave?', text: 'Forward this leave request to principal?', confirmText: 'Forward' }).then(r => r.isConfirmed && router.post(`/leave/${id}/approve-hod`, {}, { preserveState: true })),
                                        },
                                        ['principal', 'admin'].includes(user?.role) && ['pending_hod', 'pending_principal'].includes(status) && {
                                            key: 'approve',
                                            label: 'Approve',
                                            icon: 'bi-check',
                                            variant: 'outline-success',
                                            onClick: () => confirm({ title: 'Approve Leave?', text: 'Approve this leave request?', confirmText: 'Approve', color: '#198754' }).then(r => r.isConfirmed && router.post(`/leave/${id}/approve-principal`, {}, { preserveState: true })),
                                        },
                                        ['hod', 'principal', 'admin'].includes(user?.role) && status === 'approved' && {
                                            key: 'assign_sub',
                                            label: 'Assign Substitute',
                                            icon: 'bi-arrow-repeat',
                                            variant: 'outline-primary',
                                            onClick: () => router.visit(`/substitution?original_employee_id=${row.original.employee_id}&leave_date=${row.original.leave_date || ''}&from_leave=1`),
                                        },
                                        ['hod', 'principal', 'admin'].includes(user?.role) && !['approved', 'rejected'].includes(status) && {
                                            key: 'reject',
                                            label: 'Reject',
                                            icon: 'bi-x',
                                            variant: 'outline-danger',
                                            onClick: () => confirm({ title: 'Reject Leave?', text: 'Reject this leave request?', confirmText: 'Reject', color: '#dc3545' }).then(r => r.isConfirmed && router.post(`/leave/${id}/reject`, {}, { preserveState: true })),
                                        },
                                    ]}
                                />
                            )
                        }},
                    ]} searchable />
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => setShow(false)} size="lg">
                <Modal.Header closeButton><Modal.Title>{edit ? 'Edit Leave Request' : 'Apply Leave'}</Modal.Title></Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        {leaveBalance && (
                            <div className="mb-3 p-2 bg-light rounded border">
                                <div className="d-flex flex-wrap gap-2 mb-2 pb-2 border-bottom small">
                                    {[
                                        { label: 'CL', title: 'Casual Leave', rem: Math.max(0, Number(leaveBalance.casual_leave_limit ?? 0) - Number(leaveBalance.casual_leave_availed ?? 0)), limit: Number(leaveBalance.casual_leave_limit ?? 0) },
                                        { label: 'ML', title: 'Medical Leave', rem: Math.max(0, Number(leaveBalance.medical_leave_limit ?? 0) - Number(leaveBalance.medical_leave_availed ?? 0)), limit: Number(leaveBalance.medical_leave_limit ?? 0) },
                                        { label: 'OD', title: 'On Duty', rem: Math.max(0, Number(leaveBalance.onduty_leave_limit ?? 0) - Number(leaveBalance.onduty_leave_availed ?? 0)), limit: Number(leaveBalance.onduty_leave_limit ?? 0) },
                                        { label: 'EL', title: 'Earned Leave', rem: Math.max(0, Number(leaveBalance.earned_leave_limit ?? 0) - Number(leaveBalance.earned_leave_availed ?? 0)), limit: Number(leaveBalance.earned_leave_limit ?? 0) },
                                    ].map((b) => (
                                        <span key={b.label} title={b.title} className={`badge ${b.rem > 0 ? 'bg-white text-dark border' : 'bg-danger-subtle text-danger border border-danger-subtle'}`}>
                                            {b.label}: <strong>{b.rem}</strong>/{b.limit}
                                        </span>
                                    ))}
                                    <span title="Loss of Pay days used" className="badge bg-white text-muted border">
                                        LP used: <strong>{Number(leaveBalance.loss_of_pay_availed ?? 0)}</strong>
                                    </span>
                                </div>
                                {isPermission ? (
                                    selectedMonth ? (
                                        <>
                                            <small className="text-muted">Monthly Permission Balance (Early / Late for {selectedMonth}): </small>
                                            <strong>{monthlyPermissionRemaining}</strong>
                                            <small className="text-muted"> / {monthlyPermissionLimit} remaining</small>
                                        </>
                                    ) : (
                                        <>
                                            <small className="text-muted">Monthly Permission Limit (Early / Late): </small>
                                            <strong>{monthlyPermissionLimit}</strong>
                                            <small className="text-muted"> per month</small>
                                        </>
                                    )
                                ) : (
                                    <>
                                        <small className="text-muted">
                                            {isLP ? 'LP days used: ' : 'Available Balance: '}
                                        </small>
                                        <strong>{available}</strong>
                                        {!isLP && <small className="text-muted"> / {limit} days</small>}
                                    </>
                                )}
                            </div>
                        )}
                        {leaveBalance && isLP && (casualExhausted || medicalExhausted) && !edit && (
                            <Alert variant="info" className="py-2 small">
                                <i className="bi bi-info-circle-fill me-1"></i>
                                {casualExhausted && medicalExhausted
                                    ? 'No Casual or Medical leave balance remaining — LP (Loss of Pay) has been selected automatically.'
                                    : `${casualExhausted ? 'Casual' : 'Medical'} leave balance is 0 — LP (Loss of Pay) has been selected automatically.`}
                            </Alert>
                        )}
                        {autoHalfDayNotice && (
                            <Alert variant="warning" className="py-2 small">
                                <i className="bi bi-info-circle-fill me-1"></i>
                                {autoHalfDayNotice}
                            </Alert>
                        )}
                        {blockedByMonthlyPermission && (
                            <Alert variant="danger" className="py-2 small">
                                <i className="bi bi-exclamation-octagon-fill me-1"></i>
                                Monthly permission limit ({monthlyPermissionLimit}) reached for {selectedMonth}. You cannot apply for another permission this month.
                            </Alert>
                        )}
                        {leaveBalance && noBalance && (
                            <Alert variant={availableNum < 0 ? 'danger' : 'warning'} className="py-2">
                                <i className={`bi ${availableNum < 0 ? 'bi-exclamation-octagon-fill' : 'bi-exclamation-triangle-fill'} me-1`}></i>
                                {isPermission
                                    ? `You have no ${natureLabel} hours remaining (${availableNum}). You cannot apply for this permission type.`
                                    : `You have no ${natureLabel} leave balance remaining (${availableNum}). You cannot apply for this leave type.`}
                            </Alert>
                        )}
                        {isPermission ? (
                            <>
                                <Row>
                                    <Col md={6}><FormField name="leave_date" 
label={nature === 'early_permission' ? 'Early Leave Date' : 'Late Arrival Date'} type="date" control={control} 
errors={errors} min={minLeaveDate} /></Col>
                                </Row>
                                <Row>
                                    <Col md={6}><Time12Field name="start_time" label="Start Time" control={control} errors={errors} /></Col>
                                    <Col md={6}><Time12Field name="due_time" label="Due Time" control={control} errors={errors} /></Col>
                                </Row>
                                <div className="mb-3 p-2 bg-light rounded border">
                                    <small className="text-muted">Duration: </small>
                                    <strong>{calcHours(startTime, dueTime)}</strong>
                                    <small className="text-muted"> hour(s)</small>
                                </div>
                                <input type="hidden" {...register('days')} />
                            </>
                        ) : (
                            <>
                                <Row>
                                    <Col md={6}><FormField name="leave_date" label="Leave Date" type="date" control={control} errors={errors} min={minLeaveDate} /></Col>
                                    <Col md={6}><FormField name="due_date" label="Due Date" type="date" control={control} errors={errors} min={leaveDate || minLeaveDate} /></Col>
                                </Row>
                            </>
                        )}
                        <Row>
                            <Col md={6}><Select2Field name="nature" label="Nature" control={control} errors={errors}
                                options={visibleNatureOptions} isClearable={false} /></Col>
                            {!isPermission && <Col md={6}><FormField name="days" label="Days" type="number" step="0.5" control={control} errors={errors} /></Col>}
                        </Row>
                        {HALF_DAY_NATURES.includes(nature) && (
                            <div className="mb-3">
                                <Form.Check
                                    type="switch"
                                    id="half_day"
                                    label="Half Day Leave"
                                    checked={!!halfDay}
                                    onChange={e => setValue('half_day', e.target.checked)}
                                />
                                <small className="text-muted">Half day deducts 0.5 day from your {natureLabel} balance.</small>
                            </div>
                        )}
                        <FormField name="reason" label="Reason" as="textarea" rows={3} control={control} errors={errors} />
                        {settings?.field_leave_attachment_enabled !== false && (
                            <Form.Group className="mt-3">
                                <Form.Label className="small fw-semibold">
                                    <i className="bi bi-paperclip me-1"></i>
                                    Supporting Document (optional)
                                </Form.Label>
                                <Form.Control
                                    type="file"
                                    size="sm"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                                    onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                                />
                                <Form.Text className="text-muted">
                                    Medical certificate, OD letter, or deputation order (PDF/JPG/PNG/DOC, max 5 MB).
                                </Form.Text>
                                {edit?.has_attachment && !attachmentFile && (
                                    <div className="small mt-1">
                                        Current:{" "}
                                        <a href={`/leave/${edit.id}/attachment`} target="_blank" rel="noopener noreferrer">
                                            {edit.attachment_name || 'View attachment'}
                                        </a>
                                    </div>
                                )}
                                {errors.attachment && <div className="text-danger small mt-1">{errors.attachment.message}</div>}
                            </Form.Group>
                        )}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setShow(false)}>Cancel</Button>
                        <Button type="submit" variant="primary" disabled={(!!leaveBalance && noBalance) || blockedByMonthlyPermission} title={noBalance ? 'No balance remaining for this leave type' : (blockedByMonthlyPermission ? 'Monthly permission limit reached' : '')}>Submit</Button>
                    </Modal.Footer>
                </Form>
            </Modal>
            <Modal show={showDetail} onHide={() => setShowDetail(false)}>
                <Modal.Header closeButton><Modal.Title>Leave Request Details</Modal.Title></Modal.Header>
                <Modal.Body>
                    {detail && (
                        <>
                            <div className="d-flex justify-content-between align-items-center mb-3">
                                <Badge bg={statusColors[detail.status || 'pending_hod'] || 'secondary'}>
                                    {statusLabels[detail.status || 'pending_hod'] || detail.status}
                                </Badge>
                                <span className="text-muted small">
                                    {natureOptions.find(o => o.value === detail.nature)?.label || detail.nature}
                                </span>
                            </div>
                            <Row className="g-2 mb-3">
                                <Col xs={6}>
                                    <div className="text-muted small">Employee</div>
                                    <div className="fw-semibold">{detail.employee?.name || '-'}</div>
                                </Col>
                                <Col xs={6}>
                                    <div className="text-muted small">Duration</div>
                                    <div className="fw-semibold">
                                        {PERMISSION_NATURES.includes(detail.nature) ? `${detail.days} hr` : `${detail.days || 1} day(s)`}
                                    </div>
                                </Col>
                                <Col xs={6}>
                                    <div className="text-muted small">From Date</div>
                                    <div className="fw-semibold">{detail.leave_date ? String(detail.leave_date).slice(0, 10) : '-'}</div>
                                </Col>
                                <Col xs={6}>
                                    <div className="text-muted small">To Date</div>
                                    <div className="fw-semibold">{detail.due_date ? String(detail.due_date).slice(0, 10) : '-'}</div>
                                </Col>
                                {detail.start_time && detail.due_time && (
                                    <Col xs={12}>
                                        <div className="text-muted small">Time</div>
                                        <div className="fw-semibold">{formatTime12(detail.start_time)} - {formatTime12(detail.due_time)}</div>
                                    </Col>
                                )}
                            </Row>
                            <div className="p-2 rounded bg-light border">
                                <div className="text-muted small mb-1">Reason</div>
                                <div>{detail.reason || 'No reason provided.'}</div>
                            </div>
                            {detail.has_attachment && (
                                <div className="mt-3">
                                    <a
                                        href={`/leave/${detail.id}/attachment`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="btn btn-sm btn-outline-primary"
                                    >
                                        <i className="bi bi-paperclip me-1"></i>
                                        {detail.attachment_name || 'View Attachment'}
                                    </a>
                                </div>
                            )}
                            {isApprover && impactContext[detail.id] && (
                                <div className="mt-3 p-2 rounded border bg-warning-subtle small d-flex flex-wrap justify-content-between align-items-center gap-2">
                                    <div>
                                        <i className="bi bi-exclamation-triangle me-1 text-warning-emphasis"></i>
                                        <strong>{impactContext[detail.id].overlapping_dept_leaves}</strong> overlapping dept leave(s)
                                        <span className="mx-1">·</span>
                                        <strong>{impactContext[detail.id].classes_on_start_date}</strong> scheduled class(es) on {String(detail.leave_date || '').slice(0, 10)}
                                    </div>
                                    {impactContext[detail.id].classes_on_start_date > 0 && (
                                        <a
                                            href={`/substitution?original_employee_id=${encodeURIComponent(detail.employee_id)}&leave_date=${encodeURIComponent(String(detail.leave_date || '').slice(0, 10))}&from_leave=1`}
                                            className="btn btn-sm btn-outline-dark py-0 px-2"
                                        >
                                            <i className="bi bi-arrow-left-right me-1"></i>Assign Substitute
                                        </a>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={() => setShowDetail(false)}>Close</Button>
                </Modal.Footer>
            </Modal>
        </AuthenticatedLayout>
    )
}
