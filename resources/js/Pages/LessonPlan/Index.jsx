import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Modal, Form, Row, Col, Badge } from 'react-bootstrap'
import { useState, useMemo, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Select2 from '../../Components/Select2'
import Select2Field from '../../Components/Select2Field'
import FormField from '../../Components/FormField'
import DataTable, { formatDate } from '../../Components/DataTable'
import FormErrors from '../../Components/FormErrors'
import FlashAlert from '../../Components/FlashAlert'
import ActionGroup from '../../Components/ActionGroup'
import { showConfirmCustom, showError } from '../../Helpers/sweetAlert'
import AuthenticatedLayout from '../../Layouts/Authenticated'

const romanNumerals = ['I', 'II', 'III', 'IV', 'V', 'VI']

const today = () => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const dayOptions = romanNumerals.map((r, i) => ({ value: String(i + 1), label: r }))

const periodOptions = romanNumerals.map((r, i) => ({ value: String(i + 1), label: r }))

const unitOptions = ['I', 'II', 'III', 'IV', 'V'].map(r => ({ value: r, label: r }))
const bloomOptions = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'].map(l => ({ value: l, label: l }))
const coOptions = ['CO1', 'CO2', 'CO3', 'CO4', 'CO5', 'CO6'].map(c => ({ value: c, label: c }))

const semesterOptions = [
    { value: 'Odd', label: 'Odd' },
    { value: 'Even', label: 'Even' },
]

const statusColors = { pending_hod: 'warning', pending_principal: 'info', approved: 'success', rejected: 'danger' }
const statusLabels = {
    pending_hod: 'Pending HOD',
    pending_principal: 'Pending Principal',
    approved: 'Approved',
    rejected: 'Rejected',
}

const renderStatusBadge = (status) => {
    const key = status || 'pending_hod'
    return (
        <Badge bg={statusColors[key] || 'secondary'} text={key === 'pending_hod' ? 'dark' : undefined}>
            {statusLabels[key] || key}
        </Badge>
    )
}

const schema = z.object({
    plan_date: z.string().min(1, 'Date is required'),
    class_id: z.string().min(1, 'Class is required'),
    subject_id: z.string().min(1, 'Subject is required'),
    day: z.string().optional(),
    period: z.string().optional(),
    period_to: z.string().optional(),
    semester: z.string().optional(),
    topic: z.string().min(1, 'Topic is required'),
    unit: z.string().optional(),
    description: z.string().optional(),
    co_code: z.string().optional(),
    bloom_level: z.string().optional(),
    resource_url: z.string().optional(),
    employee_id: z.union([z.string(), z.number()])
}).superRefine((data, ctx) => {
    if (data.period_to) {
        if (!data.period) {
            ctx.addIssue({ code: 'custom', message: 'Start period is required', path: ['period'] })
        } else if (Number(data.period_to) <= Number(data.period)) {
            ctx.addIssue({ code: 'custom', message: 'End period must be after start period', path: ['period_to'] })
        }
    }
})

const periodLabel = (p) => {
    const start = p?.period ? romanNumerals[p.period - 1] : null
    if (start && p.period_to) return `${start} – ${romanNumerals[p.period_to - 1]}`
    return start || '-'
}

export default function Index({ plans, classes, subjects, myClasses, mySubjects, myTimetable, academicDays }) {
    const { auth, flash, settings } = usePage().props
    const user = auth?.user
    const isHod = Boolean(user?.acts_as_hod || user?.role === 'hod')
    const isPrincipalAdmin = ['principal', 'admin'].includes(user?.role)
    const isApprover = isHod || isPrincipalAdmin
    const windowEnabled = settings?.lesson_plan_entry_window_enabled ?? true
    const windowDays = Math.max(1, Number(settings?.lesson_plan_entry_window_days ?? 3))
    const canEnterOldDates = ['admin'].includes(user?.role) || !windowEnabled
    const minPlanDate = (() => {
        if (canEnterOldDates) return undefined
        const d = new Date()
        d.setDate(d.getDate() - (windowDays - 1))
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    })()
    const [show, setShow] = useState(false)
    const [showMulti, setShowMulti] = useState(false)
    const [showDetail, setShowDetail] = useState(false)
    const [detail, setDetail] = useState(null)
    const [filter, setFilter] = useState({ class_id: '', subject_id: '', status: '' })
    const [selected, setSelected] = useState(() => new Set())
    const [edit, setEdit] = useState(null)
    const [combined, setCombined] = useState([])
    const [addPick, setAddPick] = useState('')
    const [multiSaving, setMultiSaving] = useState(false)
    const [multiErrors, setMultiErrors] = useState({})
    const [multiDate, setMultiDate] = useState(today())

    const getAutoPickForDate = (dateStr) => {
        const dayOrder = dateStr && academicDays?.[dateStr] ? String(academicDays[dateStr]) : ''
        if (!dayOrder) {
            return {
                day: '',
                period: '',
                class_id: '',
                subject_id: '',
                semester: settings?.academic_semester || '',
            }
        }
        const periods = [...new Set(
            (myTimetable || [])
                .filter(s => String(s.day) === String(dayOrder))
                .map(s => Number(s.period))
                .filter(p => p >= 1)
        )].sort((a, b) => a - b)
        const period = periods.length > 0 ? String(periods[0]) : ''
        const slot = period
            ? (myTimetable || []).find(s => String(s.day) === String(dayOrder) && String(s.period) === String(period))
            : null
        return {
            day: dayOrder,
            period,
            class_id: slot?.class_id ? String(slot.class_id) : '',
            subject_id: slot?.subject_id ? String(slot.subject_id) : '',
            semester: slot?.semester || settings?.academic_semester || '',
        }
    }

    const makeMultiRow = (dateStr = today(), overrides = {}) => {
        return {
            plan_date: dateStr,
            ...getAutoPickForDate(dateStr),
            period_to: '',
            topic: '',
            unit: '',
            description: '',
            ...overrides,
        }
    }
    const [multiRows, setMultiRows] = useState(() => [makeMultiRow(today()), makeMultiRow(today())])

    const defaults = { plan_date: today(), class_id: '', subject_id: '', day: '', period: '', period_to: '', semester: settings?.academic_semester || '', topic: '', unit: '', co_code: '', bloom_level: '', description: '', resource_url: '', employee_id: String(user.id) }
    const [attachmentFile, setAttachmentFile] = useState(null)
    const { control, handleSubmit, reset, setError, setValue, watch, formState: { errors } } = useForm({
        resolver: zodResolver(schema), defaultValues: defaults
    })

    const watchPeriod = watch('period')
    const watchPeriodTo = watch('period_to')
    const watchPlanDate = watch('plan_date')
    const watchDay = watch('day')
    const combinedPeriod = !!watchPeriodTo
    const periodToOptions = romanNumerals
        .map((r, i) => ({ value: String(i + 1), label: r }))
        .filter(o => Number(o.value) > (Number(watchPeriod) || 0))

    // Day comes from the academic calendar's day order for the selected date.
    useEffect(() => {
        if (edit || !watchPlanDate) return
        const dayOrder = academicDays?.[watchPlanDate]
        setValue('day', dayOrder ? String(dayOrder) : '', { shouldValidate: false })
    }, [watchPlanDate, academicDays, setValue, edit])

    // Period options are limited to the periods the teacher actually teaches
    // on the selected day (from their own timetable).
    const dayPeriodOptions = useMemo(() => {
        if (!watchDay) return periodOptions
        const periods = [...new Set(
            (myTimetable || [])
                .filter(s => String(s.day) === String(watchDay))
                .map(s => Number(s.period))
                .filter(p => p >= 1)
        )].sort((a, b) => a - b)

        if (periods.length === 0) return periodOptions
        return periods.map(p => ({ value: String(p), label: romanNumerals[p - 1] || String(p) }))
    }, [watchDay, myTimetable])

    // Select the first scheduled period for the day when none is chosen yet
    // (or the current one is not in the teacher's timetable for that day).
    useEffect(() => {
        if (edit || !watchDay) return
        const periods = [...new Set(
            (myTimetable || [])
                .filter(s => String(s.day) === String(watchDay))
                .map(s => Number(s.period))
        )].sort((a, b) => a - b)
        if (periods.length === 0) return
        const current = String(watchPeriod || '')
        if (!current || !periods.map(String).includes(current)) {
            setValue('period', String(periods[0]), { shouldValidate: false })
        }
    }, [watchDay, myTimetable, edit])

    // Auto-fill Class/Subject (and semester) from the timetable slot that
    // matches the selected day + period.
    useEffect(() => {
        if (edit || !watchDay || !watchPeriod) return
        const slot = (myTimetable || []).find(
            s => String(s.day) === String(watchDay) && String(s.period) === String(watchPeriod)
        )
        if (!slot) return
        setValue('class_id', String(slot.class_id), { shouldValidate: false })
        setValue('subject_id', String(slot.subject_id), { shouldValidate: false })
        if (slot.semester) setValue('semester', slot.semester, { shouldValidate: false })
    }, [watchDay, watchPeriod, myTimetable, edit])

    const watchClass = watch('class_id')
    const combinedClassIds = combined.map(c => String(c))

    useEffect(() => {
        if (watchClass) {
            setCombined(prev => prev.filter(c => String(c) !== String(watchClass)))
        }
    }, [watchClass])

    const combinedClassOptions = useMemo(() => {
        return (classes || [])
            .filter(c => String(c.id) !== String(watchClass) && !combinedClassIds.includes(String(c.id)))
            .map(c => ({ value: c.id, label: `${c.name} - ${c.department?.name || ''} - ${c.year || ''}` }))
    }, [classes, watchClass, combinedClassIds])

    const getClassLabel = (id) => {
        const c = classes?.find(c => String(c.id) === String(id))
        return c ? `${c.name} - ${c.department?.name || ''} - ${c.year || ''}` : `Class #${id}`
    }

    const addCombinedClass = (classId) => {
        if (!classId) return
        setCombined(prev => [...prev, classId])
        setAddPick('')
    }

    const removeCombinedClass = (index) => {
        setCombined(prev => prev.filter((_, i) => i !== index))
    }

    const toggleCombined = (checked) => {
        setValue('period_to', checked ? String((Number(watchPeriod) || 0) + 1) : '', { shouldValidate: true })
    }

    const openCreate = () => {
        const d = today()
        reset({ ...defaults, plan_date: d, ...getAutoPickForDate(d) })
        setCombined([])
        setShow(true)
        setEdit(null)
    }
    const openMulti = () => {
        const d = today()
        setMultiDate(d)
        setMultiRows([makeMultiRow(d), makeMultiRow(d)])
        setMultiErrors({})
        setShowMulti(true)
    }

    const updateMultiRow = (idx, field, value) => {
        setMultiRows(prev => prev.map((row, i) => {
            if (i !== idx) return row
            const next = { ...row, [field]: value }
            if (field === 'plan_date') {
                next.day = value && academicDays?.[value] ? String(academicDays[value]) : ''
            }
            if ((field === 'plan_date' || field === 'day') && next.day) {
                const periods = [...new Set(
                    (myTimetable || [])
                        .filter(s => String(s.day) === String(next.day))
                        .map(s => Number(s.period))
                        .filter(p => p >= 1)
                )].sort((a, b) => a - b)
                if (periods.length > 0 && (!next.period || !periods.map(String).includes(String(next.period)))) {
                    next.period = String(periods[0])
                }
            }
            if ((field === 'day' || field === 'period' || field === 'plan_date') && next.day && next.period) {
                const slot = (myTimetable || []).find(
                    s => String(s.day) === String(next.day) && String(s.period) === String(next.period)
                )
                if (slot) {
                    next.class_id = String(slot.class_id)
                    next.subject_id = String(slot.subject_id)
                    if (slot.semester) next.semester = slot.semester
                }
            }
            if (field === 'period' && next.period_to && Number(next.period_to) <= Number(value)) {
                next.period_to = ''
            }
            return next
        }))
        setMultiErrors(prev => {
            const copy = { ...prev }
            delete copy[`entries.${idx}.${field}`]
            return copy
        })
    }

    const addMultiRow = () => {
        setMultiRows(prev => [...prev, makeMultiRow(multiDate || today())])
    }

    const duplicateMultiRow = (idx) => {
        setMultiRows(prev => {
            const src = prev[idx]
            const nextPeriod = src.period && Number(src.period) < 6 ? String(Number(src.period) + 1) : ''
            const copy = { ...src, period: nextPeriod, period_to: '', topic: '', description: '' }
            if (copy.day && nextPeriod) {
                const slot = (myTimetable || []).find(
                    s => String(s.day) === String(copy.day) && String(s.period) === String(nextPeriod)
                )
                if (slot) {
                    copy.class_id = String(slot.class_id)
                    copy.subject_id = String(slot.subject_id)
                    if (slot.semester) copy.semester = slot.semester
                }
            }
            const next = [...prev]
            next.splice(idx + 1, 0, copy)
            return next
        })
    }

    const removeMultiRow = (idx) => {
        setMultiRows(prev => prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev)
    }

    const loadTimetableForDate = () => {
        const d = multiDate || today()
        const dayOrder = academicDays?.[d]
        if (!dayOrder) return
        const slots = (myTimetable || [])
            .filter(s => String(s.day) === String(dayOrder))
            .sort((a, b) => Number(a.period) - Number(b.period))
        if (slots.length === 0) return
        setMultiRows(slots.map(slot => makeMultiRow(d, {
            day: String(dayOrder),
            period: String(slot.period),
            class_id: String(slot.class_id),
            subject_id: String(slot.subject_id),
            semester: slot.semester || settings?.academic_semester || '',
        })))
        setMultiErrors({})
    }

    const submitMulti = (e) => {
        e.preventDefault()
        const errs = {}
        multiRows.forEach((row, idx) => {
            if (!row.plan_date) errs[`entries.${idx}.plan_date`] = 'Date is required'
            if (!row.class_id) errs[`entries.${idx}.class_id`] = 'Class is required'
            if (!row.subject_id) errs[`entries.${idx}.subject_id`] = 'Subject is required'
            if (!row.topic || !String(row.topic).trim()) errs[`entries.${idx}.topic`] = 'Topic is required'
            if (row.period_to) {
                if (!row.period) errs[`entries.${idx}.period`] = 'Start period is required'
                else if (Number(row.period_to) <= Number(row.period)) errs[`entries.${idx}.period_to`] = 'End period must be after start period'
            }
        })
        if (Object.keys(errs).length > 0) {
            setMultiErrors(errs)
            return
        }
        const entries = multiRows.map(row =>
            Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v === '' ? null : v]))
        )
        setMultiSaving(true)
        router.post('/lesson-plans', { entries }, {
            preserveState: true,
            onSuccess: () => {
                setShowMulti(false)
                setMultiErrors({})
            },
            onError: (serverErrors) => {
                const mapped = {}
                Object.entries(serverErrors).forEach(([k, msgs]) => {
                    mapped[k] = Array.isArray(msgs) ? msgs[0] : msgs
                })
                setMultiErrors(mapped)
            },
            onFinish: () => setMultiSaving(false),
        })
    }
    const openEdit = (lp) => {
        setEdit(lp)
        reset({
            plan_date: lp.plan_date ? String(lp.plan_date).slice(0, 10) : '',
            class_id: lp.class_id != null ? String(lp.class_id) : '',
            subject_id: lp.subject_id != null ? String(lp.subject_id) : '',
            day: lp.day != null ? String(lp.day) : '',
            period: lp.period != null ? String(lp.period) : '',
            period_to: lp.period_to != null ? String(lp.period_to) : '',
            semester: lp.semester || '',
            topic: lp.topic || '',
            unit: lp.unit || '',
            co_code: lp.co_code || '',
            bloom_level: lp.bloom_level || '',
            description: lp.description || '',
            resource_url: lp.resource_url || '',
            employee_id: lp.employee_id != null ? String(lp.employee_id) : String(user.id),
        })
        setCombined((lp.combined_classes || []).map(c => c.id))
        setAttachmentFile(null)
        setShow(true)
    }
    const submit = handleSubmit((formData) => {
        const cleaned = Object.fromEntries(
            Object.entries(formData).map(([k, v]) => [k, v === '' ? null : v])
        )
        const combinedPayload = combined.map(c => Number(c))
        if (combinedPayload.length !== new Set(combinedPayload).size) {
            setError('combined_classes', { message: 'A class cannot be combined with itself' })
            return
        }
        const payload = { ...cleaned, combined_classes: combinedPayload.length ? combinedPayload : [] }
        const done = () => { setShow(false); setEdit(null); setAttachmentFile(null); reset(defaults); setCombined([]) }
        const onError = (serverErrors) => {
            const entries = Object.entries(serverErrors || {})
            entries.forEach(([k, msgs]) => setError(k, { message: Array.isArray(msgs) ? msgs[0] : msgs }))
            const firstMsg = entries.map(([, msgs]) => (Array.isArray(msgs) ? msgs[0] : msgs)).find(Boolean)
            showError(firstMsg || 'Failed to save lesson plan. Please check the form and try again.')
        }
        if (attachmentFile) {
            const fdPayload = edit ? { ...payload, attachment: attachmentFile, _method: 'put' } : { ...payload, attachment: attachmentFile }
            router.post(edit ? `/lesson-plans/${edit.id}` : '/lesson-plans', fdPayload, { onSuccess: done, onError, preserveState: true, forceFormData: true })
        } else if (edit) {
            router.put(`/lesson-plans/${edit.id}`, payload, { onSuccess: done, onError, preserveState: true })
        } else {
            router.post('/lesson-plans', payload, { onSuccess: done, onError, preserveState: true })
        }
    }, (invalidErrors) => {
        const firstMsg = Object.values(invalidErrors || {})
            .map((e) => e?.message)
            .find(Boolean)
        showError(firstMsg || 'Please fix the highlighted fields before saving.')
    })

    const kpiCounts = useMemo(() => {
        const list = plans || []
        return {
            total: list.length,
            pending_hod: list.filter(lp => (lp.status || 'pending_hod') === 'pending_hod').length,
            pending_principal: list.filter(lp => lp.status === 'pending_principal').length,
            approved: list.filter(lp => lp.status === 'approved').length,
            rejected: list.filter(lp => lp.status === 'rejected').length,
        }
    }, [plans])

    const kpiCards = [
        { key: '', label: 'Total Plans', count: kpiCounts.total, variant: 'primary', icon: 'bi-journal-text' },
        { key: 'pending_hod', label: 'Pending HOD', count: kpiCounts.pending_hod, variant: 'warning', icon: 'bi-hourglass-split' },
        { key: 'pending_principal', label: 'Pending Principal', count: kpiCounts.pending_principal, variant: 'info', icon: 'bi-person-check' },
        { key: 'approved', label: 'Approved', count: kpiCounts.approved, variant: 'success', icon: 'bi-check-circle' },
        { key: 'rejected', label: 'Rejected', count: kpiCounts.rejected, variant: 'danger', icon: 'bi-x-circle' },
    ]

    const filtered = plans.filter(lp =>
        (!filter.class_id || lp.class_id == filter.class_id) &&
        (!filter.subject_id || lp.subject_id == filter.subject_id) &&
        (!filter.status || (lp.status || 'pending_hod') === filter.status)
    )

    const canBulkSelect = (lp) => {
        const s = lp.status || 'pending_hod'
        if (isHod) return s === 'pending_hod' && lp.employee_id !== user.id
        if (isPrincipalAdmin) return ['pending_hod', 'pending_principal'].includes(s)
        return false
    }

    const isPlanManager = ['admin', 'principal', 'vice_principal'].includes(user?.role)

    const canEditPlan = (lp) => {
        if (user?.role === 'admin') return true
        const s = lp.status || 'pending_hod'
        if (['approved', 'rejected'].includes(s)) return false
        if (isPlanManager) return true
        const isOwner = user?.id === lp.employee_id
        const isDeptHod = isHod && lp.employee_id !== user.id
        if (!isOwner && !isDeptHod) return false
        return user?.role === 'staff' ? s === 'pending_hod' : true
    }

    const canDeletePlan = (lp) => {
        const s = lp.status || 'pending_hod'
        const isOwner = user?.id === lp.employee_id
        const isDeptHod = isHod && lp.employee_id !== user.id
        const isManagement = ['admin', 'principal'].includes(user?.role)
        if (!(isOwner || isManagement || isDeptHod)) return false
        if (['approved', 'rejected'].includes(s)) return isManagement
        return user?.role === 'staff' ? s === 'pending_hod' : true
    }

    const selectable = filtered.filter(canBulkSelect)
    const allSelected = selectable.length > 0 && selectable.every(lp => selected.has(lp.id))

    const toggleSelect = (id) => {
        setSelected(prev => {
            const next = new Set(prev)
            next.has(id) ? next.delete(id) : next.add(id)
            return next
        })
    }

    const toggleSelectAll = () => {
        if (allSelected) setSelected(new Set())
        else setSelected(new Set(selectable.map(lp => lp.id)))
    }

    const clearSelection = () => setSelected(new Set())

    const bulkConfirm = (title, text, url, confirmColor = '#198754', confirmText = 'Yes') => {
        showConfirmCustom({ title, text, icon: 'question', confirmText, confirmColor }).then(r => {
            if (r.isConfirmed) {
                router.post(url, { ids: [...selected] }, { preserveState: true, onSuccess: clearSelection })
            }
        })
    }

    const openDetail = (lp) => { setDetail(lp); setShowDetail(true) }

    const DetailRow = ({ label, value }) => (
        <Col md={4} className="pb-2">
            <div className="text-muted small">{label}</div>
            <div className="fw-semibold">{value || '-'}</div>
        </Col>
    )

    return (
        <AuthenticatedLayout>
            <Head title="Lesson Plans - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                        <div>
                            <h5 className="mb-1">Lesson Plans</h5>
                            <p className="text-muted small mb-0">
                                Create, manage, and track daily lesson plans across classes, subjects, and approval stages.
                            </p>
                        </div>
                        <div className="d-flex gap-2">
                            <Button variant="outline-primary" onClick={openMulti}>
                                <i className="bi bi-list-check me-1"></i>Multiple Entries
                            </Button>
                            <Button onClick={openCreate}>
                                <i className="bi bi-plus-lg me-1"></i>Add
                            </Button>
                        </div>
                    </div>

                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 mb-3 rounded border bg-light small">
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <span className="fw-semibold text-primary">
                                <i className="bi bi-diagram-3 me-1"></i>Approval Flow:
                            </span>
                            <Badge bg="secondary">1. Staff Submits</Badge>
                            <i className="bi bi-arrow-right text-muted"></i>
                            <Badge bg="warning" text="dark">2. HOD Review</Badge>
                            <i className="bi bi-arrow-right text-muted"></i>
                            <Badge bg="info">3. Principal Approval</Badge>
                            <i className="bi bi-arrow-right text-muted"></i>
                            <Badge bg="success">Approved</Badge>
                        </div>
                        {windowEnabled && !canEnterOldDates && (
                            <span className="text-muted">
                                <i className="bi bi-clock-history me-1"></i>Entry window: last {windowDays} day{windowDays > 1 ? 's' : ''}
                            </span>
                        )}
                    </div>

                    <Row className="g-2 mb-3">
                        {kpiCards.map(card => {
                            const active = filter.status === card.key
                            return (
                                <Col key={card.key || 'all'} xs={6} sm={4} lg>
                                    <Card
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => setFilter(f => ({
                                            ...f,
                                            status: card.key === '' ? '' : (f.status === card.key ? '' : card.key),
                                        }))}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault()
                                                setFilter(f => ({
                                                    ...f,
                                                    status: card.key === '' ? '' : (f.status === card.key ? '' : card.key),
                                                }))
                                            }
                                        }}
                                        className={`h-100 ${active ? `border-${card.variant} border-2 shadow-sm` : 'border'}`}
                                        style={{ cursor: 'pointer' }}
                                    >
                                        <Card.Body className="py-2 px-3 d-flex align-items-center justify-content-between">
                                            <div>
                                                <div className="text-muted small">{card.label}</div>
                                                <div className={`fs-5 fw-bold text-${card.variant}`}>{card.count}</div>
                                            </div>
                                            <div className={`text-${card.variant} fs-4 opacity-75`}>
                                                <i className={`bi ${card.icon}`}></i>
                                            </div>
                                        </Card.Body>
                                    </Card>
                                </Col>
                            )
                        })}
                    </Row>

                    <Row className="mb-3 g-2 align-items-center">
                        {['admin', 'principal', 'vice_principal', 'hod'].includes(user?.role) && (
                            <>
                                <Col md={3}><Select2 value={filter.class_id} onChange={v => setFilter(f => ({ ...f, class_id: v }))}
                                    options={classes?.map(c => ({ value: c.id, label: `${c.name} - ${c.department?.name} - ${c.year}` }))} placeholder="All Classes" /></Col>
                                <Col md={3}><Select2 value={filter.subject_id} onChange={v => setFilter(f => ({ ...f, subject_id: v }))}
                                    options={subjects?.map(s => ({ value: s.id, label: s.name }))} placeholder="All Subjects" /></Col>
                            </>
                        )}
                        <Col md={user?.role === 'staff' ? 3 : 3}><Select2 value={filter.status} onChange={v => setFilter(f => ({ ...f, status: v }))}
                            options={[
                                { value: 'pending_hod', label: 'Pending HOD' },
                                { value: 'pending_principal', label: 'Pending Principal' },
                                { value: 'approved', label: 'Approved' },
                                { value: 'rejected', label: 'Rejected' },
                            ].filter(o => !(user?.role === 'principal' && o.value === 'pending_hod'))} placeholder="All Status" /></Col>
                        {(filter.class_id || filter.subject_id || filter.status) && (
                            <Col md="auto">
                                <Button
                                    size="sm"
                                    variant="outline-secondary"
                                    onClick={() => setFilter({ class_id: '', subject_id: '', status: '' })}
                                >
                                    <i className="bi bi-x-circle me-1"></i>Clear Filters
                                </Button>
                            </Col>
                        )}
                    </Row>
                    {isApprover && selected.size > 0 && (
                        <Row className="mb-3 g-2 align-items-center p-2 bg-light rounded border">
                            <Col md={4}>
                                <strong>{selected.size}</strong> selected
                                <Button size="sm" variant="link" className="ms-2 p-0" onClick={clearSelection}>Clear</Button>
                            </Col>
                            <Col md={8} className="text-md-end">
                                {isHod && (
                                    <Button size="sm" variant="success" className="me-2" onClick={() => bulkConfirm('Forward Selected?', `Forward ${selected.size} lesson plan(s) to the principal?`, '/lesson-plans/bulk-approve-hod', '#198754', 'Forward')}>
                                        <i className="bi bi-check2-all me-1"></i>Forward Selected
                                    </Button>
                                )}
                                {isPrincipalAdmin && (
                                    <Button size="sm" variant="success" className="me-2" onClick={() => bulkConfirm('Approve Selected?', `Approve ${selected.size} lesson plan(s)?`, '/lesson-plans/bulk-approve-principal', '#198754', 'Approve')}>
                                        <i className="bi bi-check2-all me-1"></i>Approve Selected
                                    </Button>
                                )}
                                <Button size="sm" variant="danger" onClick={() => bulkConfirm('Reject Selected?', `Reject ${selected.size} lesson plan(s)?`, '/lesson-plans/bulk-reject', '#dc3545', 'Reject')}>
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
                                const lp = row.original
                                const eligible = canBulkSelect(lp)
                                return <Form.Check type="checkbox" aria-label="Select" disabled={!eligible} checked={eligible && selected.has(lp.id)} onChange={() => toggleSelect(lp.id)} />
                            }
                        }] : []),
                        { header: 'View', id: 'view', enableSorting: false, cell: ({ row }) => (
                            <Button size="sm" variant="outline-secondary" onClick={() => openDetail(row.original)}>
                                <i className="bi bi-eye"></i>
                            </Button>
                        ) },
                        { header: 'Date', accessorKey: 'plan_date' },
                        { header: 'Day', id: 'day_display', cell: ({ row }) => row.original.day ? romanNumerals[row.original.day - 1] || '-' : '-' },
                        { header: 'Period', id: 'period_display', cell: ({ row }) => periodLabel(row.original) },
                        { header: 'Employee', accessorKey: 'employee.name' },
                        { header: 'Class', id: 'class_display', cell: ({ row }) => {
                            const lp = row.original
                            const c = lp.class
                            return (
                                <>
                                    {c ? `${c.name} - ${c.department?.name || ''} - ${c.year || ''}` : '-'}
                                    {lp.combined_classes?.length > 0 && (
                                        <Badge bg="dark" className="ms-2" style={{ fontSize: '10px', verticalAlign: 'middle' }}>
                                            <i className="bi bi-link-45deg me-1"></i>Combined
                                        </Badge>
                                    )}
                                </>
                            )
                        } },
                        { header: 'Subject', id: 'subject_display', accessorFn: (row) => `${row.subject?.name || ''} ${row.subject?.code || ''}`, cell: ({ row }) => {
                            const s = row.original.subject
                            return s ? `${s.name}${s.code ? ` (${s.code})` : ''}` : '-'
                        } },
                        { header: 'Semester', accessorKey: 'semester', cell: ({ getValue }) => getValue() || '-' },
                        { header: 'Topic', accessorKey: 'topic' },
                        { header: 'Unit', accessorKey: 'unit' },
                        { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => renderStatusBadge(getValue()) },
                        { header: 'Actions', id: 'actions', enableSorting: false, cell: ({ row }) => (
                            <ActionGroup
                                maxVisible={2}
                                actions={[
                                    canEditPlan(row.original) && {
                                        key: 'edit',
                                        label: 'Edit',
                                        icon: 'bi-pencil-square',
                                        variant: 'outline-primary',
                                        onClick: () => openEdit(row.original),
                                    },
                                    (isHod || isPrincipalAdmin) && row.original.employee_id !== user.id && (row.original.status || 'pending_hod') === 'pending_hod' && {
                                        key: 'forward',
                                        label: 'Forward',
                                        icon: 'bi-check',
                                        variant: 'outline-success',
                                        onClick: async () => {
                                            const r = await showConfirmCustom({ title: 'Forward Plan?', text: 'Forward this lesson plan to principal for approval?', confirmText: 'Forward', confirmColor: '#198754' })
                                            if (r.isConfirmed) router.post(`/lesson-plans/${row.original.id}/approve-hod`, {}, { preserveState: true })
                                        },
                                    },
                                    ['principal', 'admin'].includes(user?.role) && ['pending_hod', 'pending_principal'].includes(row.original.status || 'pending_hod') && {
                                        key: 'approve',
                                        label: 'Approve',
                                        icon: 'bi-check2-all',
                                        variant: 'outline-success',
                                        onClick: async () => {
                                            const r = await showConfirmCustom({ title: 'Approve Plan?', text: 'Approve this lesson plan?', confirmText: 'Approve', confirmColor: '#198754' })
                                            if (r.isConfirmed) router.post(`/lesson-plans/${row.original.id}/approve-principal`, {}, { preserveState: true })
                                        },
                                    },
                                    (isPrincipalAdmin || (isHod && row.original.employee_id !== user.id)) && !['approved', 'rejected'].includes(row.original.status) && {
                                        key: 'reject',
                                        label: 'Reject',
                                        icon: 'bi-x',
                                        variant: 'outline-danger',
                                        onClick: async () => {
                                            const r = await showConfirmCustom({ title: 'Reject Plan?', text: 'Reject this lesson plan?', confirmText: 'Reject', confirmColor: '#dc3545' })
                                            if (r.isConfirmed) router.post(`/lesson-plans/${row.original.id}/reject`, {}, { preserveState: true })
                                        },
                                    },
                                    canDeletePlan(row.original) && {
                                        key: 'delete',
                                        label: 'Delete',
                                        icon: 'bi-trash',
                                        variant: 'outline-danger',
                                        onClick: async () => {
                                            const r = await showConfirmCustom({ title: 'Delete Plan?', text: 'Delete this lesson plan permanently?', confirmText: 'Delete', confirmColor: '#dc3545' })
                                            if (r.isConfirmed) router.delete(`/lesson-plans/${row.original.id}`)
                                        },
                                    },
                                ]}
                            />
                        )},
                    ]} searchable />
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => setShow(false)} size="xl">
                <Modal.Header closeButton><Modal.Title>{edit ? 'Edit' : 'Add'} Lesson Plan</Modal.Title></Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        <Row>
                            <Col md={4}><FormField name="plan_date" label="Date" type="date" control={control} errors={errors} min={edit ? undefined : minPlanDate} max={today()} /></Col>
                            <Col md={4}><Select2Field name="day" label="Day" control={control} errors={errors}
                                options={dayOptions} isClearable={true} /></Col>
                            <Col md={4}><Select2Field name="period" label="Period" control={control} errors={errors}
                                options={dayPeriodOptions} isClearable={true} /></Col>
                        </Row>
                        {combinedPeriod && (
                            <Row>
                                <Col md={4}><Select2Field name="period_to" label="Period To" control={control} errors={errors}
                                    options={periodToOptions} isClearable={true} /></Col>
                            </Row>
                        )}
                        <div className="mb-3">
                            <Form.Check
                                type="switch"
                                id="combined_period"
                                label="Combined Periods (e.g. labs, practicals — spans two consecutive periods)"
                                checked={combinedPeriod}
                                onChange={e => toggleCombined(e.target.checked)}
                            />
                        </div>
                        <Row>
                            <Col md={4}><Select2Field name="class_id" label="Class" control={control} errors={errors}
                                options={(myClasses || classes)?.map(c => ({ value: c.id, label: `${c.name} - ${c.department?.name} - ${c.year}` }))} isClearable={false} /></Col>
                            <Col md={4}><Select2Field name="subject_id" label="Subject" control={control} errors={errors}
                                options={(() => {
                                    const groups = {}
                                    ;(mySubjects || subjects)?.forEach(s => {
                                        const dept = s.department?.name || 'Other'
                                        if (!groups[dept]) groups[dept] = { label: dept, options: [] }
                                        groups[dept].options.push({ value: s.id, label: `${s.name}${s.code ? ` (${s.code})` : ''}` })
                                    })
                                    return Object.values(groups)
                                })()} isClearable={false} /></Col>
                            <Col md={4}><Select2Field name="semester" label="Semester" control={control} errors={errors}
                                options={semesterOptions} isClearable={true} /></Col>
                        </Row>
                        <hr />
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <h6 className="mb-0"><i className="bi bi-link-45deg me-1"></i>Combined Classes</h6>
                            <span className="text-muted small">Add classes taught together with this lesson plan</span>
                        </div>
                        <Row className="g-2 mb-2">
                            <Col md={8}>
                                <Select2
                                    value={addPick}
                                    onChange={v => setAddPick(String(v ?? ''))}
                                    options={combinedClassOptions}
                                    placeholder="Select a class to combine..."
                                    isClearable
                                />
                            </Col>
                            <Col md={4} className="d-grid">
                                <Button variant="outline-primary" disabled={!addPick} onClick={() => addCombinedClass(Number(addPick))}>
                                    <i className="bi bi-plus-lg me-1"></i>Add Class
                                </Button>
                            </Col>
                        </Row>
                        {errors.combined_classes && <div className="text-danger small mb-2"><i className="bi bi-exclamation-circle me-1"></i>{errors.combined_classes.message}</div>}
                        {combined.length === 0 ? (
                            <div className="text-muted small p-2 border rounded bg-light">No combined classes. Add a class to teach this lesson to two or more classes together.</div>
                        ) : (
                            <>
                                <Row className="px-2 mb-1 small text-muted fw-semibold">
                                    <Col md={11}>Class</Col>
                                </Row>
                                {combined.map((classId, idx) => (
                                    <div key={idx} className="border rounded p-2 mb-2">
                                        <Row className="g-2 align-items-center">
                                            <Col md={11}>
                                                <div className="fw-semibold small text-secondary text-truncate" title={getClassLabel(classId)}>
                                                    <i className="bi bi-mortarboard me-1"></i>{getClassLabel(classId)}
                                                </div>
                                            </Col>
                                            <Col md={1} className="text-end">
                                                <Button size="sm" variant="outline-danger" onClick={() => removeCombinedClass(idx)}><i className="bi bi-x-lg"></i></Button>
                                            </Col>
                                        </Row>
                                    </div>
                                ))}
                            </>
                        )}
                        <Row>
                            <Col md={12}><FormField name="topic" label="Topic" control={control} errors={errors} /></Col>
                            {settings?.field_lp_unit_enabled !== false && (
                                <Col xs={12} md={4}><Select2Field name="unit" label="Unit" control={control} errors={errors}
                                    options={unitOptions} isClearable={true} /></Col>
                            )}
                            {settings?.field_lp_co_code_enabled !== false && (
                                <Col xs={6} md={4}><Select2Field name="co_code" label="CO (optional)" control={control} errors={errors}
                                    options={coOptions} isClearable={true} placeholder="CO1–CO6" /></Col>
                            )}
                            {settings?.field_lp_bloom_level_enabled !== false && (
                                <Col xs={6} md={4}><Select2Field name="bloom_level" label="Bloom Level" control={control} errors={errors}
                                    options={bloomOptions} isClearable={true} placeholder="L1–L6" /></Col>
                            )}
                        </Row>
                        {settings?.field_lp_description_enabled !== false && (
                            <FormField name="description" label="Description" as="textarea" rows={3} control={control} errors={errors} />
                        )}
                        {(settings?.field_lp_resource_url_enabled !== false || settings?.field_lp_attachment_enabled !== false) && (
                            <Row className="g-2 mt-1">
                                {settings?.field_lp_resource_url_enabled !== false && (
                                    <Col md={settings?.field_lp_attachment_enabled !== false ? 6 : 12}>
                                        <FormField name="resource_url" label="Reference / Slides URL (optional)" control={control} errors={errors} placeholder="https://..." />
                                    </Col>
                                )}
                                {settings?.field_lp_attachment_enabled !== false && (
                                    <Col md={settings?.field_lp_resource_url_enabled !== false ? 6 : 12}>
                                        <Form.Group className="mb-3">
                                            <Form.Label className="fw-semibold">
                                                <i className="bi bi-paperclip me-1"></i>Handout / PPT Attachment (optional)
                                            </Form.Label>
                                            <Form.Control
                                                type="file"
                                                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.ppt,.pptx"
                                                onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                                            />
                                            <Form.Text className="text-muted">PDF, image, DOC, or PPT (max 5 MB).</Form.Text>
                                            {edit?.has_attachment && !attachmentFile && (
                                                <div className="small mt-1">
                                                    Current:{" "}
                                                    <a href={`/lesson-plans/${edit.id}/attachment`} target="_blank" rel="noopener noreferrer">
                                                        {edit.attachment_name || 'View attachment'}
                                                    </a>
                                                </div>
                                            )}
                                            {errors.attachment && <div className="text-danger small mt-1">{errors.attachment.message}</div>}
                                        </Form.Group>
                                    </Col>
                                )}
                            </Row>
                        )}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" onClick={() => setShow(false)}>Cancel</Button>
                        <Button type="submit" variant="primary">Save</Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal show={showMulti} onHide={() => setShowMulti(false)} size="xl">
                <Modal.Header closeButton>
                    <Modal.Title>
                        <i className="bi bi-list-check me-2"></i>Multiple Lesson Plan Entries
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submitMulti}>
                    <Modal.Body>
                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 p-2 mb-3 rounded bg-light border">
                            <div className="d-flex flex-wrap align-items-center gap-2">
                                <span className="small fw-semibold text-muted">Quick Fill Date:</span>
                                <Form.Control
                                    type="date"
                                    size="sm"
                                    style={{ width: '160px' }}
                                    value={multiDate}
                                    min={minPlanDate}
                                    max={today()}
                                    onChange={e => setMultiDate(e.target.value)}
                                />
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline-info"
                                    disabled={!academicDays?.[multiDate]}
                                    onClick={loadTimetableForDate}
                                    title={academicDays?.[multiDate] ? `Load all periods for Day ${romanNumerals[academicDays[multiDate] - 1]}` : 'No day order found for this date'}
                                >
                                    <i className="bi bi-calendar2-week me-1"></i>
                                    Load Day&apos;s Timetable
                                </Button>
                            </div>
                            <Button type="button" size="sm" variant="outline-primary" onClick={addMultiRow}>
                                <i className="bi bi-plus-lg me-1"></i>Add Row ({multiRows.length})
                            </Button>
                        </div>

                        {Object.keys(multiErrors).length > 0 && (
                            <div className="alert alert-danger py-2 small">
                                Please fix the highlighted fields before saving.
                            </div>
                        )}

                        {multiRows.map((row, idx) => {
                            const rowClassOptions = (myClasses || classes)?.map(c => ({
                                value: String(c.id),
                                label: `${c.name} - ${c.department?.name || ''} - ${c.year || ''}`,
                            })) || []
                            const rowSubjectOptions = (() => {
                                const groups = {}
                                ;(mySubjects || subjects)?.forEach(s => {
                                    const dept = s.department?.name || 'Other'
                                    if (!groups[dept]) groups[dept] = { label: dept, options: [] }
                                    groups[dept].options.push({ value: String(s.id), label: `${s.name}${s.code ? ` (${s.code})` : ''}` })
                                })
                                return Object.values(groups)
                            })()
                            const rowPeriods = (() => {
                                if (!row.day) return periodOptions
                                const ps = [...new Set(
                                    (myTimetable || [])
                                        .filter(s => String(s.day) === String(row.day))
                                        .map(s => Number(s.period))
                                        .filter(p => p >= 1)
                                )].sort((a, b) => a - b)
                                return ps.length > 0 ? ps.map(p => ({ value: String(p), label: romanNumerals[p - 1] || String(p) })) : periodOptions
                            })()
                            const rowPeriodToOptions = romanNumerals
                                .map((r, i) => ({ value: String(i + 1), label: r }))
                                .filter(o => Number(o.value) > (Number(row.period) || 0))

                            return (
                                <div key={idx} className="border rounded p-3 mb-3 bg-white">
                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                        <Badge bg="secondary">Entry #{idx + 1}</Badge>
                                        <div className="d-flex gap-1">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline-secondary"
                                                onClick={() => duplicateMultiRow(idx)}
                                                title="Duplicate row for next period"
                                            >
                                                <i className="bi bi-files me-1"></i>Duplicate
                                            </Button>
                                            {multiRows.length > 1 && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline-danger"
                                                    onClick={() => removeMultiRow(idx)}
                                                    title="Remove entry"
                                                >
                                                    <i className="bi bi-trash"></i>
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                    <Row className="g-2 mb-2">
                                        <Col md={3}>
                                            <Form.Label className="small mb-1">Date *</Form.Label>
                                            <Form.Control
                                                type="date"
                                                value={row.plan_date}
                                                min={minPlanDate}
                                                max={today()}
                                                isInvalid={!!multiErrors[`entries.${idx}.plan_date`]}
                                                onChange={e => updateMultiRow(idx, 'plan_date', e.target.value)}
                                            />
                                            {multiErrors[`entries.${idx}.plan_date`] && (
                                                <div className="invalid-feedback d-block">{multiErrors[`entries.${idx}.plan_date`]}</div>
                                            )}
                                        </Col>
                                        <Col md={2}>
                                            <Form.Label className="small mb-1">Day</Form.Label>
                                            <Select2
                                                value={row.day}
                                                onChange={v => updateMultiRow(idx, 'day', String(v ?? ''))}
                                                options={dayOptions}
                                                placeholder="Day"
                                                isClearable
                                            />
                                        </Col>
                                        <Col md={2}>
                                            <Form.Label className="small mb-1">Period</Form.Label>
                                            <Select2
                                                value={row.period}
                                                onChange={v => updateMultiRow(idx, 'period', String(v ?? ''))}
                                                options={rowPeriods}
                                                placeholder="Period"
                                                isClearable
                                            />
                                            {multiErrors[`entries.${idx}.period`] && (
                                                <div className="invalid-feedback d-block">{multiErrors[`entries.${idx}.period`]}</div>
                                            )}
                                        </Col>
                                        <Col md={2}>
                                            <Form.Label className="small mb-1">Period To</Form.Label>
                                            <Select2
                                                value={row.period_to}
                                                onChange={v => updateMultiRow(idx, 'period_to', String(v ?? ''))}
                                                options={rowPeriodToOptions}
                                                placeholder="Single"
                                                isDisabled={!row.period}
                                                isClearable
                                            />
                                            {multiErrors[`entries.${idx}.period_to`] && (
                                                <div className="invalid-feedback d-block">{multiErrors[`entries.${idx}.period_to`]}</div>
                                            )}
                                        </Col>
                                        <Col md={3}>
                                            <Form.Label className="small mb-1">Semester</Form.Label>
                                            <Select2
                                                value={row.semester}
                                                onChange={v => updateMultiRow(idx, 'semester', String(v ?? ''))}
                                                options={semesterOptions}
                                                placeholder="Default"
                                                isClearable
                                            />
                                        </Col>
                                    </Row>
                                    <Row className="g-2 mb-2">
                                        <Col md={4}>
                                            <Form.Label className="small mb-1">Class *</Form.Label>
                                            <Select2
                                                value={row.class_id}
                                                onChange={v => updateMultiRow(idx, 'class_id', String(v ?? ''))}
                                                options={rowClassOptions}
                                                placeholder="Select Class..."
                                                isClearable={false}
                                            />
                                            {multiErrors[`entries.${idx}.class_id`] && (
                                                <div className="invalid-feedback d-block">{multiErrors[`entries.${idx}.class_id`]}</div>
                                            )}
                                        </Col>
                                        <Col md={4}>
                                            <Form.Label className="small mb-1">Subject *</Form.Label>
                                            <Select2
                                                value={row.subject_id}
                                                onChange={v => updateMultiRow(idx, 'subject_id', String(v ?? ''))}
                                                options={rowSubjectOptions}
                                                placeholder="Select Subject..."
                                                isClearable={false}
                                            />
                                            {multiErrors[`entries.${idx}.subject_id`] && (
                                                <div className="invalid-feedback d-block">{multiErrors[`entries.${idx}.subject_id`]}</div>
                                            )}
                                        </Col>
                                        {settings?.field_lp_unit_enabled !== false && (
                                            <Col md={4}>
                                                <Form.Label className="small mb-1">Unit</Form.Label>
                                                <Select2
                                                    value={row.unit}
                                                    onChange={v => updateMultiRow(idx, 'unit', String(v ?? ''))}
                                                    options={unitOptions}
                                                    placeholder="Select Unit..."
                                                    isClearable
                                                />
                                            </Col>
                                        )}
                                    </Row>
                                    <Row className="g-2">
                                        <Col md={settings?.field_lp_description_enabled !== false ? 6 : 12}>
                                            <Form.Label className="small mb-1">Topic *</Form.Label>
                                            <Form.Control
                                                type="text"
                                                placeholder="Enter topic taught..."
                                                value={row.topic}
                                                isInvalid={!!multiErrors[`entries.${idx}.topic`]}
                                                onChange={e => updateMultiRow(idx, 'topic', e.target.value)}
                                            />
                                            {multiErrors[`entries.${idx}.topic`] && (
                                                <div className="invalid-feedback d-block">{multiErrors[`entries.${idx}.topic`]}</div>
                                            )}
                                        </Col>
                                        {settings?.field_lp_description_enabled !== false && (
                                            <Col md={6}>
                                                <Form.Label className="small mb-1">Description</Form.Label>
                                                <Form.Control
                                                    type="text"
                                                    placeholder="Optional description / notes..."
                                                    value={row.description}
                                                    onChange={e => updateMultiRow(idx, 'description', e.target.value)}
                                                />
                                            </Col>
                                        )}
                                    </Row>
                                </div>
                            )
                        })}
                    </Modal.Body>
                    <Modal.Footer className="d-flex justify-content-between">
                        <Button type="button" variant="outline-primary" onClick={addMultiRow}>
                            <i className="bi bi-plus-lg me-1"></i>Add Another Entry
                        </Button>
                        <div className="d-flex gap-2">
                            <Button variant="secondary" onClick={() => setShowMulti(false)} disabled={multiSaving}>Cancel</Button>
                            <Button type="submit" variant="primary" disabled={multiSaving}>
                                {multiSaving ? 'Saving...' : `Save ${multiRows.length} Entries`}
                            </Button>
                        </div>
                    </Modal.Footer>
                </Form>
            </Modal>

            <Modal show={showDetail} onHide={() => setShowDetail(false)} size="lg">
                <Modal.Header closeButton><Modal.Title>Lesson Plan Detail</Modal.Title></Modal.Header>
                <Modal.Body>
                    {detail && (
                        <>
                            <div className="d-flex justify-content-between align-items-center mb-3">
                                {renderStatusBadge(detail.status)}
                                <div className="text-muted">
                                    {detail.plan_date && <span>Date: {formatDate(detail.plan_date)}</span>}
                                </div>
                            </div>
                            <Row>
                                <DetailRow label="Employee" value={detail.employee?.emp_id ? `${detail.employee.name} (${detail.employee.emp_id})` : detail.employee?.name} />
                                <DetailRow label="Subject" value={detail.subject?.code ? `${detail.subject.name} (${detail.subject.code})` : detail.subject?.name} />
                                <DetailRow label="Class" value={(() => {
                                    const c = detail.class
                                    return c ? `${c.name} - ${c.department?.name || ''} - ${c.year || ''}` : '-'
                                })()} />
                                {detail.combined_classes?.length > 0 && (
                                    <DetailRow label="Combined Classes" value={detail.combined_classes.map(c => `${c.name} - ${c.department?.name || ''} - ${c.year || ''}`).join(', ')} />
                                )}
                                <DetailRow label="Day" value={detail.day ? romanNumerals[detail.day - 1] || '-' : '-'} />
                                <DetailRow label="Period" value={periodLabel(detail)} />
                                <DetailRow label="Semester" value={detail.semester} />
                                <DetailRow label="Date" value={formatDate(detail.plan_date)} />
                                <DetailRow label="Unit" value={detail.unit} />
                                <DetailRow label="Created By" value={detail.employee?.name} />
                            </Row>
                            <hr />
                            <div className="mb-2"><strong>Topic</strong></div>
                            <p>{detail.topic || '-'}</p>
                            <div className="mb-2"><strong>Description</strong></div>
                            <p className="text-muted">{detail.description || 'No description provided.'}</p>
                            {(detail.has_attachment || detail.resource_url) && (
                                <div className="d-flex flex-wrap gap-2 mb-3">
                                    {detail.has_attachment && (
                                        <a
                                            href={`/lesson-plans/${detail.id}/attachment`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="btn btn-sm btn-outline-primary"
                                        >
                                            <i className="bi bi-paperclip me-1"></i>
                                            {detail.attachment_name || 'Download Handout'}
                                        </a>
                                    )}
                                    {detail.resource_url && (
                                        <a
                                            href={detail.resource_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="btn btn-sm btn-outline-info"
                                        >
                                            <i className="bi bi-link-45deg me-1"></i>
                                            Open Reference Link
                                        </a>
                                    )}
                                </div>
                            )}
                            <hr />
                            <Row>
                                <DetailRow label="HOD" value={detail.hod_approver?.name} />
                                <DetailRow label="HOD Approved At" value={formatDate(detail.hod_approved_at)} />
                                <DetailRow label="Principal" value={detail.principal_approver?.name} />
                                <DetailRow label="Principal Approved At" value={formatDate(detail.principal_approved_at)} />
                            </Row>
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    {detail && (isHod || isPrincipalAdmin) && detail.employee_id !== user.id && (detail.status || 'pending_hod') === 'pending_hod' && (
                        <Button variant="success" onClick={async () => {
                            const r = await showConfirmCustom({ title: 'Forward Plan?', text: 'Forward this lesson plan to principal for approval?', confirmText: 'Forward', confirmColor: '#198754' })
                            if (r.isConfirmed) router.post(`/lesson-plans/${detail.id}/approve-hod`, {}, { onSuccess: () => setShowDetail(false), preserveState: true })
                        }}>
                            <i className="bi bi-check me-1"></i>Forward
                        </Button>
                    )}
                    {detail && ['principal', 'admin'].includes(user?.role) && ['pending_hod', 'pending_principal'].includes(detail.status || 'pending_hod') && (
                        <Button variant="success" onClick={async () => {
                            const r = await showConfirmCustom({ title: 'Approve Plan?', text: 'Approve this lesson plan?', confirmText: 'Approve', confirmColor: '#198754' })
                            if (r.isConfirmed) router.post(`/lesson-plans/${detail.id}/approve-principal`, {}, { onSuccess: () => setShowDetail(false), preserveState: true })
                        }}>
                            <i className="bi bi-check2-all me-1"></i>Approve
                        </Button>
                    )}
                    <Button variant="secondary" onClick={() => setShowDetail(false)}>Close</Button>
                    {detail && canDeletePlan(detail) && (
                        <Button variant="danger" onClick={async () => {
                            const r = await showConfirmCustom({ title: 'Delete Plan?', text: 'Delete this lesson plan permanently?', confirmText: 'Delete', confirmColor: '#dc3545' })
                            if (r.isConfirmed) router.delete(`/lesson-plans/${detail.id}`, {}, { onSuccess: () => setShowDetail(false) })
                        }}>
                            <i className="bi bi-trash me-1"></i>Delete
                        </Button>
                    )}
                </Modal.Footer>
            </Modal>
        </AuthenticatedLayout>
    )
}
