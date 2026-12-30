import { Head, usePage, router } from "@inertiajs/react";
import { Card, Button, Modal, Form, Row, Col, Badge } from "react-bootstrap";
import { useState, useMemo } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Select2 from "../../Components/Select2";
import Select2Field from "../../Components/Select2Field";
import FormField from "../../Components/FormField";
import DataTable from "../../Components/DataTable";
import FormErrors from "../../Components/FormErrors";
import FlashAlert from "../../Components/FlashAlert";
import { showConfirm } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const schema = z.object({
    name: z.string().min(1, "Name is required"),
    code: z.string().min(1, "Code is required"),
    department_id: z.string().min(1, "Department is required"),
    credits: z.string().optional(),
    lecture_hours_per_week: z.string().optional(),
    year: z.string().optional(),
    sem: z.string().optional(),
    sem_mode: z.string().optional(),
    is_common: z.boolean().optional(),
});

export default function Index({ subjects, departments }) {
    const { auth, flash } = usePage().props;
    const user = auth?.user;
    const canManage = ["admin", "principal", "hod"].includes(
        user?.role,
    );
    const canDelete = ["admin", "principal"].includes(
        user?.role,
    );
    const isHod = user?.role === "hod";
    const hodDeptIds = isHod
        ? (user?.managed_department_ids?.length
              ? user.managed_department_ids
              : user?.department_id
                ? [user.department_id]
                : []
          ).map(Number)
        : [];
    const deptOptions = isHod
        ? departments.filter((d) => hodDeptIds.includes(Number(d.id)))
        : departments;
    const deptSubjects = isHod
        ? subjects.filter((s) => hodDeptIds.includes(Number(s.department_id)))
        : subjects;
    const [show, setShow] = useState(false);
    const [edit, setEdit] = useState(null);
    const [viewOnly, setViewOnly] = useState(false);
    const [filterType, setFilterType] = useState("");
    const [filterDept, setFilterDept] = useState("");
    const [filterYear, setFilterYear] = useState("");
    const [filterSem, setFilterSem] = useState("");
    const defaults = {
        name: "",
        code: "",
        department_id: "",
        credits: "",
        lecture_hours_per_week: "",
        year: "",
        sem: "",
        sem_mode: "",
        is_common: false,
    };
    const {
        control,
        handleSubmit,
        reset,
        setError,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: defaults,
    });

    const toFormData = (s) => ({
        name: s.name ?? "",
        code: s.code ?? "",
        department_id: String(s.department_id ?? ""),
        credits: s.credits != null ? String(s.credits) : "",
        lecture_hours_per_week:
            s.lecture_hours_per_week != null
                ? String(s.lecture_hours_per_week)
                : "",
        year: s.year ?? "",
        sem: s.sem ?? "",
        sem_mode: s.sem_mode ?? "",
        is_common: Boolean(s.is_common),
    });
    const openCreate = () => {
        reset({
            ...defaults,
            department_id: isHod ? String(user?.department_id ?? "") : "",
        });
        setEdit(null);
        setViewOnly(false);
        setShow(true);
    };
    const openEdit = (s) => {
        reset(toFormData(s));
        setEdit(s);
        setViewOnly(false);
        setShow(true);
    };
    const openView = (s) => {
        reset(toFormData(s));
        setEdit(s);
        setViewOnly(true);
        setShow(true);
    };
    const submit = handleSubmit((formData) => {
        const done = () => {
            setShow(false);
            setEdit(null);
            setViewOnly(false);
            reset(defaults);
        };
        const onError = (serverErrors) =>
            Object.entries(serverErrors).forEach(([k, msgs]) =>
                setError(k, { message: Array.isArray(msgs) ? msgs[0] : msgs }),
            );
        edit
            ? router.put(`/subjects/${edit.id}`, formData, {
                  onSuccess: done,
                  onError,
                  preserveState: true,
              })
            : router.post("/subjects", formData, {
                  onSuccess: done,
                  onError,
                  preserveState: true,
              });
    });
    const handleDelete = async (subj) => {
        const result = await showConfirm(
            "Delete Subject?",
            `Delete subject ${subj.name}?`,
        );
        if (result.isConfirmed) router.delete(`/subjects/${subj.id}`);
    };

    const stats = useMemo(() => {
        const total = deptSubjects.length;
        const commonCount = deptSubjects.filter((s) =>
            Boolean(s.is_common),
        ).length;
        const deptSpecificCount = total - commonCount;
        const totalHours = deptSubjects.reduce(
            (sum, s) => sum + (Number(s.lecture_hours_per_week) || 0),
            0,
        );
        const deptCount = new Set(
            deptSubjects.map((s) => s.department_id).filter(Boolean),
        ).size;
        return { total, commonCount, deptSpecificCount, totalHours, deptCount };
    }, [deptSubjects]);

    const filteredSubjects = useMemo(() => {
        return deptSubjects.filter((s) => {
            if (filterType === "common" && !s.is_common) return false;
            if (filterType === "dept" && s.is_common) return false;
            if (filterDept && String(s.department_id) !== String(filterDept)) {
                return false;
            }
            if (filterYear && s.year !== filterYear) return false;
            if (filterSem && s.sem !== filterSem) return false;
            return true;
        });
    }, [deptSubjects, filterType, filterDept, filterYear, filterSem]);

    const hasActiveFilters = Boolean(
        filterType || filterDept || filterYear || filterSem,
    );
    const clearFilters = () => {
        setFilterType("");
        setFilterDept("");
        setFilterYear("");
        setFilterSem("");
    };

    const columns = useMemo(
        () => [
            {
                header: "Name",
                accessorKey: "name",
                cell: ({ getValue }) => (
                    <span className="fw-semibold">{getValue()}</span>
                ),
            },
            {
                header: "Code",
                accessorKey: "code",
                cell: ({ getValue }) =>
                    getValue() ? (
                        <Badge
                            bg="light"
                            text="dark"
                            className="border font-monospace"
                        >
                            {getValue()}
                        </Badge>
                    ) : (
                        "—"
                    ),
            },
            {
                header: "Department",
                accessorKey: "department.name",
                cell: ({ getValue }) =>
                    getValue() ? (
                        <span className="text-muted small">
                            <i className="bi bi-diagram-3 me-1"></i>
                            {getValue()}
                        </span>
                    ) : (
                        "—"
                    ),
            },
            {
                header: "Credits",
                accessorKey: "credits",
                cell: ({ getValue }) =>
                    getValue() != null && getValue() !== "" ? (
                        <Badge bg="light" text="dark" className="border">
                            {getValue()} Cr
                        </Badge>
                    ) : (
                        "—"
                    ),
            },
            {
                header: "Hrs/Wk",
                accessorKey: "lecture_hours_per_week",
                cell: ({ getValue }) =>
                    getValue() != null && getValue() !== "" ? (
                        <span className="fw-medium">{getValue()} hrs</span>
                    ) : (
                        "—"
                    ),
            },
            {
                header: "Year",
                accessorKey: "year",
                cell: ({ getValue }) =>
                    getValue() ? (
                        <Badge bg="light" text="dark" className="border">
                            Yr {getValue()}
                        </Badge>
                    ) : (
                        "—"
                    ),
            },
            {
                header: "Sem",
                accessorKey: "sem",
                cell: ({ getValue }) =>
                    getValue() ? (
                        <Badge bg="light" text="dark" className="border">
                            Sem {getValue()}
                        </Badge>
                    ) : (
                        "—"
                    ),
            },
            {
                header: "Sem Mode",
                accessorKey: "sem_mode",
                cell: ({ getValue }) => {
                    const mode = getValue();
                    if (!mode) return "—";
                    return (
                        <Badge bg={mode === "Odd" ? "primary" : "info"} text={mode === "Even" ? "dark" : undefined}>
                            {mode}
                        </Badge>
                    );
                },
            },
            {
                header: "Common",
                id: "is_common",
                cell: ({ row }) =>
                    row.original.is_common ? (
                        <Badge bg="info">Common</Badge>
                    ) : (
                        <span className="text-muted small">—</span>
                    ),
            },
            {
                header: "Actions",
                id: "actions",
                enableSorting: false,
                cell: ({ row }) => (
                    <>
                        {canManage && (
                            <Button
                                size="sm"
                                variant="outline-primary"
                                className="me-1"
                                onClick={() => openEdit(row.original)}
                            >
                                <i className="bi bi-pencil-square"></i>
                            </Button>
                        )}
                        {!canManage && (
                            <Button
                                size="sm"
                                variant="outline-info"
                                className="me-1"
                                onClick={() => openView(row.original)}
                            >
                                <i className="bi bi-eye"></i>
                            </Button>
                        )}
                        {canDelete && (
                            <Button
                                size="sm"
                                variant="outline-danger"
                                onClick={() => handleDelete(row.original)}
                            >
                                <i className="bi bi-trash"></i>
                            </Button>
                        )}
                    </>
                ),
            },
        ],
        [canManage, canDelete, isHod],
    );

    return (
        <AuthenticatedLayout>
            <Head title="Subjects - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                <div>
                    <h4 className="mb-1 fw-bold">
                        <i className="bi bi-book me-2 text-primary"></i>
                        Subjects
                    </h4>
                    <p className="text-muted small mb-0">
                        Manage curriculum subjects, credit hours, weekly lecture
                        load, and common papers.
                    </p>
                </div>
                {canManage && (
                    <Button size="sm" onClick={openCreate}>
                        <i className="bi bi-plus-lg me-1"></i>Add Subject
                    </Button>
                )}
            </div>

            <Row className="g-3 mb-3">
                <Col xs={6} md={3}>
                    <Card
                        className={`stat-card h-100 ${filterType === "" ? "border border-primary border-2" : ""}`}
                        role="button"
                        onClick={() => setFilterType("")}
                    >
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-primary bg-opacity-10 text-primary">
                                <i className="bi bi-book"></i>
                            </div>
                            <div className="stat-value">{stats.total}</div>
                            <p className="stat-label">Total Subjects</p>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card
                        className={`stat-card h-100 ${filterType === "dept" ? "border border-success border-2" : ""}`}
                        role="button"
                        onClick={() =>
                            setFilterType((prev) =>
                                prev === "dept" ? "" : "dept",
                            )
                        }
                    >
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-success bg-opacity-10 text-success">
                                <i className="bi bi-diagram-3"></i>
                            </div>
                            <div className="stat-value">
                                {stats.deptSpecificCount}
                            </div>
                            <p className="stat-label">Dept. Papers</p>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card
                        className={`stat-card h-100 ${filterType === "common" ? "border border-info border-2" : ""}`}
                        role="button"
                        onClick={() =>
                            setFilterType((prev) =>
                                prev === "common" ? "" : "common",
                            )
                        }
                    >
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-info bg-opacity-10 text-info">
                                <i className="bi bi-layers"></i>
                            </div>
                            <div className="stat-value">{stats.commonCount}</div>
                            <p className="stat-label">Common Papers</p>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card className="stat-card h-100">
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-warning bg-opacity-10 text-warning">
                                <i className="bi bi-clock"></i>
                            </div>
                            <div className="stat-value">{stats.totalHours}</div>
                            <p className="stat-label">
                                Hrs/Wk ({stats.deptCount} Depts)
                            </p>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <h5 className="mb-0 me-2">All Subjects</h5>
                            <Badge bg="light" text="dark" className="border">
                                Showing {filteredSubjects.length} of{" "}
                                {deptSubjects.length}
                            </Badge>
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <div className="d-flex flex-wrap gap-1">
                                {["", "I", "II", "III"].map((yr) => (
                                    <Button
                                        key={yr || "all"}
                                        size="sm"
                                        variant={
                                            filterYear === yr
                                                ? "primary"
                                                : "outline-secondary"
                                        }
                                        className="rounded-pill px-2 py-1"
                                        onClick={() => setFilterYear(yr)}
                                    >
                                        {yr === "" ? "All Years" : `Yr ${yr}`}
                                    </Button>
                                ))}
                            </div>
                            <div style={{ minWidth: 150 }}>
                                <Select2
                                    value={filterSem}
                                    onChange={(v) =>
                                        setFilterSem(String(v ?? ""))
                                    }
                                    options={["I", "II", "III", "IV", "V", "VI"].map(
                                        (s) => ({
                                            value: s,
                                            label: `Sem ${s}`,
                                        }),
                                    )}
                                    placeholder="All Semesters"
                                    isClearable
                                />
                            </div>
                            {(!isHod || deptOptions.length > 1) && (
                                <div style={{ minWidth: 200 }}>
                                    <Select2
                                        value={filterDept}
                                        onChange={(v) =>
                                            setFilterDept(String(v ?? ""))
                                        }
                                        options={deptOptions.map((d) => ({
                                            value: String(d.id),
                                            label: d.name,
                                        }))}
                                        placeholder="All Departments"
                                        isClearable
                                    />
                                </div>
                            )}
                            {hasActiveFilters && (
                                <Button
                                    size="sm"
                                    variant="outline-danger"
                                    onClick={clearFilters}
                                >
                                    <i className="bi bi-x-circle me-1"></i>
                                    Clear
                                </Button>
                            )}
                        </div>
                    </div>
                    <DataTable
                        data={filteredSubjects}
                        columns={columns}
                        searchable
                    />
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => setShow(false)} size="lg">
                <Modal.Header closeButton>
                    <Modal.Title>
                        {viewOnly ? "View Subject" : edit ? "Edit" : "Create"}{" "}
                        Subject
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        <Row>
                            <Col md={6}>
                                <FormField
                                    name="name"
                                    label="Subject Name"
                                    control={control}
                                    errors={errors}
                                    disabled={viewOnly}
                                />
                            </Col>
                            <Col md={6}>
                                <FormField
                                    name="code"
                                    label="Subject Code"
                                    control={control}
                                    errors={errors}
                                    disabled={viewOnly}
                                />
                            </Col>
                        </Row>
                        <Select2Field
                            name="department_id"
                            label="Department"
                            control={control}
                            errors={errors}
                            options={deptOptions.map((d) => ({
                                value: d.id,
                                label: d.name,
                            }))}
                            isClearable={false}
                            isDisabled={viewOnly || (isHod && deptOptions.length <= 1)}
                        />
                        <Row>
                            <Col md={3}>
                                <FormField
                                    name="credits"
                                    label="Credits"
                                    type="number"
                                    control={control}
                                    errors={errors}
                                    disabled={viewOnly}
                                />
                            </Col>
                            <Col md={3}>
                                <FormField
                                    name="lecture_hours_per_week"
                                    label="Hours/Week"
                                    type="number"
                                    control={control}
                                    errors={errors}
                                    disabled={viewOnly}
                                />
                            </Col>
                            <Col md={3}>
                                <Select2Field
                                    name="year"
                                    label="Year"
                                    control={control}
                                    errors={errors}
                                    options={[
                                        { value: "I", label: "I" },
                                        { value: "II", label: "II" },
                                        { value: "III", label: "III" },
                                    ]}
                                    isClearable
                                    isDisabled={viewOnly}
                                />
                            </Col>
                            <Col md={3}>
                                <Select2Field
                                    name="sem"
                                    label="Semester"
                                    control={control}
                                    errors={errors}
                                    options={[
                                        { value: "I", label: "I" },
                                        { value: "II", label: "II" },
                                        { value: "III", label: "III" },
                                        { value: "IV", label: "IV" },
                                        { value: "V", label: "V" },
                                        { value: "VI", label: "VI" },
                                    ]}
                                    isClearable
                                    isDisabled={viewOnly}
                                />
                            </Col>
                            <Col md={4}>
                                <Select2Field
                                    name="sem_mode"
                                    label="Semester Mode"
                                    control={control}
                                    errors={errors}
                                    options={[
                                        { value: "Odd", label: "Odd" },
                                        { value: "Even", label: "Even" },
                                    ]}
                                    isClearable
                                    isDisabled={viewOnly}
                                />
                            </Col>
                        </Row>
                        <Controller
                            name="is_common"
                            control={control}
                            render={({ field }) => (
                                <Form.Check
                                    type="switch"
                                    id="is_common"
                                    label="Common Paper (shows in Common Papers page)"
                                    checked={field.value}
                                    onChange={(e) =>
                                        field.onChange(e.target.checked)
                                    }
                                    disabled={viewOnly}
                                />
                            )}
                        />
                    </Modal.Body>
                    <Modal.Footer>
                        {viewOnly ? (
                            <Button
                                variant="secondary"
                                onClick={() => setShow(false)}
                            >
                                Close
                            </Button>
                        ) : (
                            <>
                                <Button
                                    variant="secondary"
                                    onClick={() => setShow(false)}
                                >
                                    Cancel
                                </Button>
                                <Button type="submit" variant="primary">
                                    Save
                                </Button>
                            </>
                        )}
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
