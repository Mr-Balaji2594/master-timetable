import { Head, usePage, router } from '@inertiajs/react'
import { Card, Button, Form, Row, Col, Alert, Badge, Spinner } from 'react-bootstrap'
import { useRef, useState } from 'react'
import Select2 from '../../Components/Select2'
import DataTable from '../../Components/DataTable'
import FlashAlert from '../../Components/FlashAlert'
import AuthenticatedLayout from '../../Layouts/Authenticated'

const entities = ['departments', 'employees', 'classes', 'subjects', 'timetable']

const defaultTemplates = {
    departments: ['name', 'code', 'branch_code', 'staff_count'],
    employees: ['emp_id', 'name', 'department', 'designation', 'mode', 'role', 'email', 'phone', 'password', 'is_active'],
    classes: ['name', 'department', 'program_type', 'batch_year', 'year', 'block', 'floor'],
    subjects: ['name', 'code', 'department', 'credits', 'lecture_hours_per_week', 'year', 'sem', 'sem_mode', 'is_common'],
    timetable: ['class', 'subject', 'employee', 'day_of_week', 'period_no', 'semester', 'room_no'],
}

const defaultRequired = {
    departments: ['name'],
    employees: ['emp_id', 'name', 'department'],
    classes: ['name', 'department'],
    subjects: ['name', 'code', 'department'],
    timetable: ['class', 'subject', 'employee', 'day_of_week', 'period_no'],
}

const examples = {
    departments: 'CSE, CSE, 01, 20',
    employees: 'EMP001, John Doe, CSE, Assistant Professor, permanent, staff, john@college.edu, 9876543210, ChangeMe#2026, 1',
    classes: 'CSE-A, CSE, UG, 2024-2027, III, Main, Ground',
    subjects: 'Data Structures, CS201, CSE, 4, 4, III, V, odd, 0',
    timetable: 'CSE-A, CS201, EMP001, Monday, 1, Odd, A-101',
}

function parseDelimitedLine(line, delimiter) {
    const out = []
    let cur = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                cur += '"'
                i++
            } else {
                inQuotes = !inQuotes
            }
        } else if (ch === delimiter && !inQuotes) {
            out.push(cur.trim())
            cur = ''
        } else {
            cur += ch
        }
    }
    out.push(cur.trim())
    return out
}

export default function Index({ entities: serverEntities, templates: serverTemplates, requiredColumns: serverRequired }) {
    const { flash } = usePage().props
    const fileInputRef = useRef(null)
    const entityList = serverEntities?.length ? serverEntities : entities
    const templateMap = serverTemplates ?? defaultTemplates
    const requiredMap = serverRequired ?? defaultRequired
    const [entity, setEntity] = useState(entityList[0] || 'employees')
    const [file, setFile] = useState(null)
    const [preview, setPreview] = useState(null)
    const [previewHeaders, setPreviewHeaders] = useState([])
    const [totalFileRows, setTotalFileRows] = useState(0)
    const [skipDupes, setSkipDupes] = useState(true)
    const [loading, setLoading] = useState(false)

    const clearSelection = () => {
        setFile(null)
        setPreview(null)
        setPreviewHeaders([])
        setTotalFileRows(0)
        if (fileInputRef.current) {
            fileInputRef.current.value = ''
        }
    }

    const detectDelimiter = (f, firstLine) => {
        const name = f.name.toLowerCase()
        if (name.endsWith('.tsv')) return '\t'
        if (name.endsWith('.csv')) return ','
        const tabs = (firstLine.match(/\t/g) || []).length
        const commas = (firstLine.match(/,/g) || []).length
        return tabs > commas ? '\t' : ','
    }

    const handleFile = async (e) => {
        const f = e.target.files?.[0]
        if (!f) return
        setFile(f)
        setPreview(null)
        setPreviewHeaders([])

        const rawText = (await f.text()).replace(/^\uFEFF/, '')
        const lines = rawText
            .split(/\r?\n/)
            .filter((l) => l.trim() !== '')

        if (lines.length === 0) {
            setTotalFileRows(0)
            return
        }

        const delimiter = detectDelimiter(f, lines[0])
        const parsed = lines.slice(0, 11).map((l) => parseDelimitedLine(l, delimiter))

        setPreviewHeaders(parsed[0] || [])
        setPreview(parsed)
        setTotalFileRows(Math.max(0, lines.length - 1))
    }

    const downloadTemplate = () => {
        const headers = templateMap[entity] || defaultTemplates[entity] || []
        const example = examples[entity] || ''
        const content = `\uFEFF${headers.join(',')}\n${example}\n`
        const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${entity}_template.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

    const allHeaders = templateMap[entity] || defaultTemplates[entity] || []
    const requiredHeaders = requiredMap[entity] || defaultRequired[entity] || []
    const missingRequired = previewHeaders.length > 0
        ? requiredHeaders.filter((h) => !previewHeaders.includes(h))
        : []

    const importData = () => {
        if (!file || missingRequired.length > 0) return
        setLoading(true)
        const form = new FormData()
        form.append('file', file)
        form.append('type', entity)
        form.append('skip_duplicates', skipDupes ? '1' : '0')
        router.post('/bulk-upload/import', form, {
            onFinish: () => {
                setLoading(false)
                clearSelection()
            },
        })
    }

    const bulkResult = flash?.bulkResult

    return (
        <AuthenticatedLayout>
            <Head title="Bulk Upload - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                        <div>
                            <h5 className="mb-0">Bulk Upload</h5>
                            <small className="text-muted">Import CSV, TSV, or TXT files with live preview and row validation</small>
                        </div>
                        <Button variant="outline-primary" size="sm" onClick={downloadTemplate}>
                            <i className="bi bi-download me-1"></i>Download {entity} Template
                        </Button>
                    </div>

                    <Row className="mb-3 g-2 align-items-center">
                        <Col md={3}>
                            <Select2
                                value={entity}
                                onChange={(v) => {
                                    setEntity(v)
                                    clearSelection()
                                }}
                                options={entityList.map((e) => ({
                                    value: e,
                                    label: e.charAt(0).toUpperCase() + e.slice(1),
                                }))}
                                isClearable={false}
                            />
                        </Col>
                        <Col md={6}>
                            <Form.Control
                                ref={fileInputRef}
                                type="file"
                                accept=".csv,.tsv,.txt"
                                onChange={handleFile}
                            />
                        </Col>
                        <Col md={3} className="d-flex gap-2">
                            <Button
                                variant="primary"
                                className="flex-grow-1"
                                onClick={importData}
                                disabled={!file || loading || missingRequired.length > 0}
                            >
                                {loading ? (
                                    <>
                                        <Spinner as="span" animation="border" size="sm" className="me-1" />
                                        Importing...
                                    </>
                                ) : (
                                    <>
                                        <i className="bi bi-upload me-1"></i>Import
                                    </>
                                )}
                            </Button>
                            {file && (
                                <Button variant="outline-secondary" onClick={clearSelection} title="Clear selected file">
                                    <i className="bi bi-x-lg"></i>
                                </Button>
                            )}
                        </Col>
                    </Row>

                    <Form.Check
                        type="switch"
                        id="skip_duplicates"
                        label={skipDupes ? 'Skip existing records (emp_id / code / name based)' : 'Update existing records if matched'}
                        checked={skipDupes}
                        onChange={(e) => setSkipDupes(e.target.checked)}
                        className="mb-3"
                    />

                    <Alert variant="info" className="py-2 mb-3">
                        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                            <div className="d-flex flex-wrap align-items-center gap-1">
                                <strong className="me-1">Columns:</strong>
                                {allHeaders.map((h) => {
                                    const isReq = requiredHeaders.includes(h)
                                    return (
                                        <Badge
                                            key={h}
                                            bg={isReq ? 'primary' : 'light'}
                                            text={isReq ? undefined : 'dark'}
                                            className="fw-normal"
                                            title={isReq ? 'Required' : 'Optional'}
                                        >
                                            {h}{isReq ? ' *' : ''}
                                        </Badge>
                                    )
                                })}
                            </div>
                            <small className="text-muted">
                                * required · departments accept name or code · timetable day accepts 1–6 or Mon–Sat
                            </small>
                        </div>
                    </Alert>

                    {missingRequired.length > 0 && (
                        <Alert variant="danger" className="py-2 mb-3">
                            <i className="bi bi-exclamation-triangle me-1"></i>
                            Missing required column(s): <strong>{missingRequired.join(', ')}</strong>
                        </Alert>
                    )}

                    {bulkResult && (
                        <Alert variant={bulkResult.totalErrors > 0 ? 'warning' : 'success'} className="mb-3">
                            <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                <strong>Last Import Summary ({bulkResult.entity}):</strong>
                                <Badge bg="success">{bulkResult.imported} Imported</Badge>
                                {bulkResult.updated > 0 && <Badge bg="info">{bulkResult.updated} Updated</Badge>}
                                <Badge bg="secondary">{bulkResult.skipped} Skipped</Badge>
                                {bulkResult.totalErrors > 0 && <Badge bg="danger">{bulkResult.totalErrors} Error(s)</Badge>}
                            </div>
                            {bulkResult.errors?.length > 0 && (
                                <ul className="mb-0 mt-2 small ps-3">
                                    {bulkResult.errors.map((err, i) => (
                                        <li key={i}>{err}</li>
                                    ))}
                                </ul>
                            )}
                        </Alert>
                    )}

                    {preview && (() => {
                        const headers = preview[0] || []
                        const previewRows = preview.slice(1)
                        const previewColumns = headers.map((h, ci) => ({
                            header: h || `Column ${ci + 1}`,
                            accessorKey: `col${ci}`,
                            cell: ({ getValue }) => getValue() || '-',
                        }))
                        const previewData = previewRows.map((row, ri) => {
                            const obj = { _id: ri }
                            headers.forEach((_, ci) => { obj[`col${ci}`] = row[ci] ?? '' })
                            return obj
                        })
                        return (
                            <div className="mt-3">
                                <div className="d-flex justify-content-between align-items-center mb-2">
                                    <h6 className="mb-0">
                                        <i className="bi bi-table me-1"></i>Preview ({previewRows.length} of {totalFileRows} row{totalFileRows === 1 ? '' : 's'})
                                    </h6>
                                    <small className="text-muted">Click Import to process all {totalFileRows} row(s)</small>
                                </div>
                                <DataTable
                                    data={previewData}
                                    columns={previewColumns}
                                    searchable
                                    enableExport={false}
                                    enableColumnToggle={false}
                                    enableReset={false}
                                    enableColumnFilters={false}
                                    emptyMessage="No rows to preview"
                                />
                            </div>
                        )
                    })()}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    )
}
