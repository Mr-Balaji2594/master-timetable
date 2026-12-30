import { Head, usePage, router } from "@inertiajs/react";
import { Card, Button, Modal, Form, Row, Col, Badge } from "react-bootstrap";
import { useState, useMemo, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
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
    department_id: z.string().min(1, "Department is required"),
    program_type: z.string().min(1, "Program type is required"),
    batch_year: z.string().optional(),
    year: z.string().optional(),
    block: z.string().optional(),
    floor: z.string().optional(),
});

// UG runs for 3 years (e.g. 2022-2025), PG for 2 years (e.g. 2022-2024).
const currentYear = new Date().getFullYear();

const buildBatchYearOptions = (programType) => {
    const duration = programType === "PG" ? 2 : 3;
    const opts = [];
    for (let start = currentYear - 4; start <= currentYear + 1; start++) {
        const range = `${start}-${start + duration}`;
        opts.push({ value: range, label: range });
    }
    return opts;
};

const buildAcademicYearOptions = (programType) => {
    const years =
        programType === "PG"
            ? ["I", "II", "Passed Out"]
            : ["I", "II", "III", "Passed Out"];
    return years.map((y) => ({ value: y, label: y }));
};

const resolveAcademicYearFromBatch = (batchYear, programType, startMonth = 6) => {
    const m = String(batchYear || "").trim().match(/^(\d{4})-(\d{4})$/);
    if (!m) return "";
    const start = Number(m[1]);
    const end = Number(m[2]);
    const now = new Date();
    const refStart = now.getMonth() + 1 >= Number(startMonth || 6) ? now.getFullYear() : now.getFullYear() - 1;
    if (refStart >= end) return "Passed Out";
    const duration = end > start ? end - start : programType === "PG" ? 2 : 3;
    const yearNum = refStart - start + 1;
    if (yearNum < 1) return "I";
    const roman = { 1: "I", 2: "II", 3: "III", 4: "IV", 5: "V" };
    return yearNum <= duration ? roman[yearNum] || String(yearNum) : "Passed Out";
};

const programTypeOptions = ["UG", "PG"].map((p) => ({ value: p, label: p }));

const blockOptions = ["Main", "Old", "New"].map((b) => ({
    value: b,
    label: b,
}));

const floorOptions = ["Ground", "Floor 1", "Floor 2"].map((f) => ({
    value: f,
    label: f,
}));

export default function Index({ classes, departments }) {
    const { auth, settings, flash } = usePage().props;
    const user = auth?.user;
    const startMonth = Number(settings?.academic_year_start_month) || 6;
    const canManage = ["admin", "principal"].includes(
        user?.role,
    );
    const [show, setShow] = useState(false);
    const [edit, setEdit] = useState(null);
    const [viewOnly, setViewOnly] = useState(false);
    const [filterProgram, setFilterProgram] = useState("");
    const [filterDept, setFilterDept] = useState("");
    const [filterYear, setFilterYear] = useState("");
    const {
        control,
        handleSubmit,
        watch,
        reset,
        setValue,
        setError,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: {
            name: "",
            department_id: "",
            program_type: "UG",
            batch_year: "",
            year: "",
            block: "",
            floor: "",
        },
    });

    const programType = watch("program_type");
    const batchYear = watch("batch_year");
    const batchYearOptions = useMemo(
        () => buildBatchYearOptions(programType),
        [programType],
    );
    const academicYearOptions = useMemo(
        () => buildAcademicYearOptions(programType),
        [programType],
    );

    const prevProgramType = useRef(programType);
    useEffect(() => {
        if (
            prevProgramType.current &&
            prevProgramType.current !== programType
        ) {
            reset((prev) => ({ ...prev, batch_year: "", year: "" }));
        }
        prevProgramType.current = programType;
    }, [programType, reset]);

    useEffect(() => {
        if (!show || viewOnly || !batchYear) return;
        const computed = resolveAcademicYearFromBatch(batchYear, programType, startMonth);
        if (computed) {
            setValue("year", computed);
        }
    }, [batchYear, programType, startMonth, show, viewOnly, setValue]);

    const defaults = {
        name: "",
        department_id: "",
        program_type: "UG",
        batch_year: "",
        year: "",
        block: "",
        floor: "",
    };

    const openCreate = () => {
        reset(defaults);
        setEdit(null);
        setViewOnly(false);
        setShow(true);
    };
    const openEdit = (c) => {
        reset({
            name: c.name,
            department_id: String(c.department_id ?? ""),
            program_type: c.program_type || "UG",
            batch_year: c.batch_year || "",
            year: c.year || "",
            block: c.block || "",
            floor: c.floor || "",
        });
        setEdit(c);
        setViewOnly(false);
        setShow(true);
    };
    const openView = (c) => {
        reset({
            name: c.name,
            department_id: String(c.department_id ?? ""),
            program_type: c.program_type || "UG",
            batch_year: c.batch_year || "",
            year: c.year || "",
            block: c.block || "",
            floor: c.floor || "",
        });
        setEdit(c);
        setViewOnly(true);
        setShow(true);
    };
    const submit = handleSubmit((formData) => {
        const payload = {
            ...formData,
            batch_year: formData.batch_year || null,
            year: formData.year || null,
            block: formData.block || null,
            floor: formData.floor || null,
        };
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
            ? router.put(`/classes/${edit.id}`, payload, {
                  onSuccess: done,
                  onError,
                  preserveState: true,
              })
            : router.post("/classes", payload, {
                  onSuccess: done,
                  onError,
                  preserveState: true,
              });
    });
    const handleDelete = async (cls) => {
        const result = await showConfirm(
            "Delete Class?",
            `Delete class ${cls.name}?`,
        );
        if (result.isConfirmed) router.delete(`/classes/${cls.id}`);
    };

    const stats = useMemo(() => {
        const total = classes.length;
        const ug = classes.filter((c) => c.program_type === "UG").length;
        const pg = classes.filter((c) => c.program_type === "PG").length;
        const active = classes.filter((c) => c.year !== "Passed Out").length;
        const passedOut = total - active;
        return { total, ug, pg, active, passedOut };
    }, [classes]);

    const filteredClasses = useMemo(() => {
        return classes.filter((c) => {
            if (filterProgram === "ACTIVE" && c.year === "Passed Out") {
                return false;
            }
            if (
                (filterProgram === "UG" || filterProgram === "PG") &&
                c.program_type !== filterProgram
            ) {
                return false;
            }
            if (filterDept && String(c.department_id) !== String(filterDept)) {
                return false;
            }
            if (filterYear && c.year !== filterYear) {
                return false;
            }
            return true;
        });
    }, [classes, filterProgram, filterDept, filterYear]);

    const hasActiveFilters = Boolean(filterProgram || filterDept || filterYear);
    const clearFilters = () => {
        setFilterProgram("");
        setFilterDept("");
        setFilterYear("");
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
                header: "Program",
                accessorKey: "program_type",
                cell: ({ getValue }) =>
                    getValue() ? (
                        <span
                            className={`badge ${getValue() === "PG" ? "badge-pg" : "badge-ug"}`}
                        >
                            {getValue()}
                        </span>
                    ) : (
                        "—"
                    ),
            },
            {
                header: "Batch Year",
                accessorKey: "batch_year",
                cell: ({ getValue }) =>
                    getValue() ? (
                        <span className="font-monospace small">
                            {getValue()}
                        </span>
                    ) : (
                        "—"
                    ),
            },
            {
                header: "Academic Year",
                accessorKey: "year",
                cell: ({ getValue }) => {
                    const val = getValue();
                    if (val === "Passed Out") {
                        return (
                            <span className="badge bg-secondary">
                                Passed Out
                            </span>
                        );
                    }
                    return val ? (
                        <Badge bg="light" text="dark" className="border">
                            Year {val}
                        </Badge>
                    ) : (
                        "—"
                    );
                },
            },
            {
                header: "Block",
                accessorKey: "block",
                cell: ({ getValue }) =>
                    getValue() ? (
                        <span className="badge badge-location">
                            {getValue()}
                        </span>
                    ) : (
                        "—"
                    ),
            },
            {
                header: "Floor",
                accessorKey: "floor",
                cell: ({ getValue }) =>
                    getValue() ? (
                        <span className="badge badge-location">
                            {getValue()}
                        </span>
                    ) : (
                        "—"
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
                        {canManage && (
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
        [canManage],
    );

    return (
        <AuthenticatedLayout>
            <Head title="Classes - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                <div>
                    <h4 className="mb-1 fw-bold">
                        <i className="bi bi-building me-2 text-primary"></i>
                        Classes
                    </h4>
                    <p className="text-muted small mb-0">
                        Manage academic classes, batches, program types, and
                        classroom locations across departments.
                    </p>
                </div>
                {canManage && (
                    <div className="d-flex gap-2">
                        <Button
                            variant="outline-primary"
                            size="sm"
                            onClick={() =>
                                router.post(
                                    "/classes/promote",
                                    {},
                                    { preserveState: true },
                                )
                            }
                        >
                            <i className="bi bi-arrow-up-circle me-1"></i>
                            Sync Promotion
                        </Button>
                        <Button size="sm" onClick={openCreate}>
                            <i className="bi bi-plus-lg me-1"></i>Add Class
                        </Button>
                    </div>
                )}
            </div>

            <Row className="g-3 mb-3">
                <Col xs={6} md={3}>
                    <Card
                        className={`stat-card h-100 ${filterProgram === "" ? "border border-primary border-2" : ""}`}
                        role="button"
                        onClick={() => setFilterProgram("")}
                    >
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-primary bg-opacity-10 text-primary">
                                <i className="bi bi-building"></i>
                            </div>
                            <div className="stat-value">{stats.total}</div>
                            <p className="stat-label">Total Classes</p>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card
                        className={`stat-card h-100 ${filterProgram === "ACTIVE" ? "border border-success border-2" : ""}`}
                        role="button"
                        onClick={() =>
                            setFilterProgram((prev) =>
                                prev === "ACTIVE" ? "" : "ACTIVE",
                            )
                        }
                    >
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-success bg-opacity-10 text-success">
                                <i className="bi bi-check-circle"></i>
                            </div>
                            <div className="stat-value">{stats.active}</div>
                            <p className="stat-label">
                                Active ({stats.passedOut} Passed Out)
                            </p>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card
                        className={`stat-card h-100 ${filterProgram === "UG" ? "border border-info border-2" : ""}`}
                        role="button"
                        onClick={() =>
                            setFilterProgram((prev) =>
                                prev === "UG" ? "" : "UG",
                            )
                        }
                    >
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-info bg-opacity-10 text-info">
                                <i className="bi bi-mortarboard"></i>
                            </div>
                            <div className="stat-value">{stats.ug}</div>
                            <p className="stat-label">UG Programs</p>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={6} md={3}>
                    <Card
                        className={`stat-card h-100 ${filterProgram === "PG" ? "border border-warning border-2" : ""}`}
                        role="button"
                        onClick={() =>
                            setFilterProgram((prev) =>
                                prev === "PG" ? "" : "PG",
                            )
                        }
                    >
                        <Card.Body className="text-center">
                            <div className="stat-icon bg-warning bg-opacity-10 text-warning">
                                <i className="bi bi-award"></i>
                            </div>
                            <div className="stat-value">{stats.pg}</div>
                            <p className="stat-label">PG Programs</p>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <h5 className="mb-0 me-2">All Classes</h5>
                            <Badge bg="light" text="dark" className="border">
                                Showing {filteredClasses.length} of{" "}
                                {classes.length}
                            </Badge>
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <div className="d-flex flex-wrap gap-1">
                                {["", "I", "II", "III", "Passed Out"].map(
                                    (yr) => (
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
                                            {yr === ""
                                                ? "All Years"
                                                : yr === "Passed Out"
                                                  ? "Passed Out"
                                                  : `Yr ${yr}`}
                                        </Button>
                                    ),
                                )}
                            </div>
                            <div style={{ minWidth: 200 }}>
                                <Select2
                                    value={filterDept}
                                    onChange={(v) =>
                                        setFilterDept(String(v ?? ""))
                                    }
                                    options={departments.map((d) => ({
                                        value: String(d.id),
                                        label: d.name,
                                    }))}
                                    placeholder="All Departments"
                                    isClearable
                                />
                            </div>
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
                        data={filteredClasses}
                        columns={columns}
                        searchable
                    />
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => setShow(false)}>
                <Modal.Header closeButton>
                    <Modal.Title>
                        {viewOnly ? "View Class" : edit ? "Edit" : "Create"}{" "}
                        Class
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        <FormField
                            name="name"
                            label="Name"
                            control={control}
                            errors={errors}
                            disabled={viewOnly}
                        />
                        <Select2Field
                            name="department_id"
                            label="Department"
                            control={control}
                            errors={errors}
                            options={departments.map((d) => ({
                                value: d.id,
                                label: d.name,
                            }))}
                            isClearable={false}
                            isDisabled={viewOnly}
                        />
                        <Row>
                            <Col md={6}>
                                <Select2Field
                                    name="program_type"
                                    label="Program Type"
                                    control={control}
                                    errors={errors}
                                    options={programTypeOptions}
                                    isClearable={false}
                                    isDisabled={viewOnly}
                                />
                            </Col>
                        </Row>
                        <Row>
                            <Col md={6}>
                                <Select2Field
                                    name="batch_year"
                                    label="Batch Year"
                                    control={control}
                                    errors={errors}
                                    options={batchYearOptions}
                                    isClearable={false}
                                    isDisabled={viewOnly}
                                />
                            </Col>
                            <Col md={6}>
                                <Select2Field
                                    name="year"
                                    label="Academic Year"
                                    control={control}
                                    errors={errors}
                                    options={academicYearOptions}
                                    isClearable={false}
                                    isDisabled={viewOnly}
                                />
                            </Col>
                        </Row>
                        <Row>
                            <Col md={6}>
                                <Select2Field
                                    name="block"
                                    label="Block"
                                    control={control}
                                    errors={errors}
                                    options={blockOptions}
                                    isClearable={false}
                                    isDisabled={viewOnly}
                                />
                            </Col>
                            <Col md={6}>
                                <Select2Field
                                    name="floor"
                                    label="Floor"
                                    control={control}
                                    errors={errors}
                                    options={floorOptions}
                                    isClearable={false}
                                    isDisabled={viewOnly}
                                />
                            </Col>
                        </Row>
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
