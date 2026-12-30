import { Head, usePage, router } from "@inertiajs/react";
import { Card, Button, Modal, Form, Row, Col, Badge } from "react-bootstrap";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import DataTable from "../../Components/DataTable";
import FlashAlert from "../../Components/FlashAlert";
import FormErrors from "../../Components/FormErrors";
import Select2Field from "../../Components/Select2Field";
import Select2 from "../../Components/Select2";
import { showConfirm } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Index({
    workloads = [],
    years = [],
    departments = [],
    subjects = [],
}) {
    const { auth, flash, settings } = usePage().props;
    const user = auth?.user;
    const isAdmin = [
        "admin",
        "principal",
        "vice_principal",
    ].includes(user?.role);
    const canManage = isAdmin || user?.role === "hod";
    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState(null);
    const [filterYear, setFilterYear] = useState("");
    const [filterDept, setFilterDept] = useState("");

    const schema = z.object({
        year: z.string().min(1, "Year is required"),
        sem_mode: z.string().min(1, "Semester is required"),
        department_id: z.string().min(1, "Department is required"),
        subject_name: z.string().min(1, "Subject name is required"),
        total_hours: z.string().min(1, "Total hours is required"),
    });

    const {
        control,
        register,
        handleSubmit,
        reset,
        setValue,
        setError,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(schema),
    });

    const deptId = useWatch({ control, name: "department_id" });
    const selectedSubjectName = useWatch({ control, name: "subject_name" });

    const filteredWorkloads = useMemo(
        () =>
            workloads.filter(
                (w) =>
                    (!filterYear || w.year === filterYear) &&
                    (!filterDept ||
                        String(w.department_id) === String(filterDept)),
            ),
        [workloads, filterYear, filterDept],
    );

    const totalHours = useMemo(
        () =>
            filteredWorkloads.reduce(
                (sum, w) => sum + Number(w.total_hours || 0),
                0,
            ),
        [filteredWorkloads],
    );

    const hoursByYear = useMemo(() => {
        const map = { I: 0, II: 0, III: 0 };
        filteredWorkloads.forEach((w) => {
            if (w.year in map) {
                map[w.year] += Number(w.total_hours || 0);
            }
        });
        return map;
    }, [filteredWorkloads]);

    const yearOptions = useMemo(
        () => years.map((y) => ({ value: y, label: `Year ${y}` })),
        [years],
    );
    const deptOptions = useMemo(
        () => departments.map((d) => ({ value: String(d.id), label: d.name })),
        [departments],
    );

    const subjectOptions = useMemo(() => {
        const selectedDept = deptId || String(user?.department_id || "");
        return subjects
            .filter(
                (s) =>
                    !selectedDept || String(s.department_id) === selectedDept,
            )
            .map((s) => ({
                value: s.name,
                label: s.code ? `${s.name} (${s.code})` : s.name,
            }));
    }, [subjects, deptId, user?.department_id]);

    useEffect(() => {
        if (!showModal || editing || !selectedSubjectName) return;
        const match = subjects.find(
            (s) =>
                s.name === selectedSubjectName &&
                (!deptId || String(s.department_id) === String(deptId)),
        );
        if (match?.lecture_hours_per_week != null) {
            setValue("total_hours", String(match.lecture_hours_per_week));
        }
    }, [selectedSubjectName, deptId, showModal, editing, subjects, setValue]);

    const semOptions = useMemo(
        () => [
            { value: "odd", label: "Odd" },
            { value: "even", label: "Even" },
        ],
        [],
    );

    const openAdd = () => {
        setEditing(null);
        const defaultSem = String(
            settings?.academic_semester || "odd",
        ).toLowerCase();
        reset({
            year: "",
            sem_mode: defaultSem === "even" ? "even" : "odd",
            department_id: String(user?.department_id || ""),
            subject_name: "",
            total_hours: "",
        });
        setShowModal(true);
    };

    const openEdit = (workload) => {
        setEditing(workload);
        reset({
            year: workload.year,
            sem_mode: workload.sem_mode,
            department_id: String(workload.department_id || ""),
            subject_name: workload.subject_name,
            total_hours: String(workload.total_hours),
        });
        setShowModal(true);
    };

    const handleDelete = async (workload) => {
        const result = await showConfirm(
            "Delete Workload?",
            `Remove "${workload.subject_name}" (${workload.total_hours}h)?`,
        );
        if (result.isConfirmed) {
            router.delete(`/workload/${workload.id}`, { preserveState: true });
        }
    };

    const columns = useMemo(
        () => [
            { header: "S.No", id: "sno", cell: ({ row }) => row.index + 1 },
            {
                header: "Year",
                accessorKey: "year",
                cell: ({ getValue }) => (
                    <Badge bg="primary">{getValue()}</Badge>
                ),
            },
            {
                header: "Sem",
                accessorKey: "sem_mode",
                cell: ({ getValue }) => {
                    const v = String(getValue() || "").toLowerCase();
                    return (
                        <Badge bg={v === "even" ? "info" : "secondary"}>
                            {v === "even" ? "Even" : "Odd"}
                        </Badge>
                    );
                },
            },
            {
                header: "Department",
                accessorKey: "department.name",
                cell: ({ getValue }) => getValue() || "-",
            },
            { header: "Subject Name", accessorKey: "subject_name" },
            {
                header: "Hours",
                accessorKey: "total_hours",
                cell: ({ getValue }) => (
                    <strong>{Number(getValue() || 0).toFixed(1)}</strong>
                ),
            },
            ...(canManage
                ? [
                      {
                          header: "Action",
                          id: "action",
                          enableSorting: false,
                          cell: ({ row }) => (
                              <div className="d-flex gap-1">
                                  <Button
                                      variant="outline-primary"
                                      size="sm"
                                      onClick={() => openEdit(row.original)}
                                      title="Edit"
                                  >
                                      <i className="bi bi-pencil-square"></i>
                                  </Button>
                                  <Button
                                      variant="outline-danger"
                                      size="sm"
                                      onClick={() => handleDelete(row.original)}
                                      title="Delete"
                                  >
                                      <i className="bi bi-trash"></i>
                                  </Button>
                              </div>
                          ),
                      },
                  ]
                : []),
        ],
        [canManage],
    );

    const onSubmit = (formData) => {
        const payload = {
            ...formData,
            total_hours: parseFloat(formData.total_hours),
        };
        const url = editing ? `/workload/${editing.id}` : "/workload";
        const method = editing ? "put" : "post";
        router[method](url, payload, {
            onSuccess: () => setShowModal(false),
            onError: (serverErrors) => {
                Object.entries(serverErrors).forEach(([k, msgs]) =>
                    setError(k, {
                        message: Array.isArray(msgs) ? msgs[0] : msgs,
                    }),
                );
            },
            preserveState: true,
        });
    };

    const selectedDeptName = useMemo(() => {
        const targetId = filterDept || user?.department_id;
        return departments.find((d) => String(d.id) === String(targetId))?.name;
    }, [departments, filterDept, user?.department_id]);

    const handlePrint = async () => {
        const [{ pdf }, { default: WorkloadPDF }] = await Promise.all([
            import("@react-pdf/renderer"),
            import("../../Components/WorkloadPDF"),
        ]);
        const blob = await pdf(
            <WorkloadPDF
                workloads={filteredWorkloads}
                departmentName={
                    selectedDeptName || filteredWorkloads[0]?.department?.name
                }
                totalHours={totalHours}
                institutionName={settings?.institution_name}
            />,
        ).toBlob();
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank");
    };

    const hasFilters = Boolean(filterYear || filterDept);

    return (
        <AuthenticatedLayout>
            <Head title="Workload - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <Row className="g-3 mb-3">
                <Col sm={6} lg={3}>
                    <Card className="h-100">
                        <Card.Body className="d-flex justify-content-between align-items-center py-3">
                            <div>
                                <div
                                    className="text-muted small fw-semibold text-uppercase"
                                    style={{ fontSize: "0.72rem" }}
                                >
                                    Subjects
                                </div>
                                <div className="fs-4 fw-bold">
                                    {filteredWorkloads.length}
                                </div>
                            </div>
                            <span
                                className="rounded-3 d-inline-flex align-items-center justify-content-center"
                                style={{
                                    width: 40,
                                    height: 40,
                                    background: "#eef2ff",
                                    color: "#4f46e5",
                                }}
                            >
                                <i className="bi bi-journal-bookmark fs-5"></i>
                            </span>
                        </Card.Body>
                    </Card>
                </Col>
                <Col sm={6} lg={3}>
                    <Card className="h-100">
                        <Card.Body className="d-flex justify-content-between align-items-center py-3">
                            <div>
                                <div
                                    className="text-muted small fw-semibold text-uppercase"
                                    style={{ fontSize: "0.72rem" }}
                                >
                                    Total Hours
                                </div>
                                <div className="fs-4 fw-bold">
                                    {totalHours.toFixed(1)}
                                </div>
                            </div>
                            <span
                                className="rounded-3 d-inline-flex align-items-center justify-content-center"
                                style={{
                                    width: 40,
                                    height: 40,
                                    background: "#ecfdf5",
                                    color: "#10b981",
                                }}
                            >
                                <i className="bi bi-clock-history fs-5"></i>
                            </span>
                        </Card.Body>
                    </Card>
                </Col>
                <Col sm={12} lg={6}>
                    <Card className="h-100">
                        <Card.Body className="d-flex justify-content-between align-items-center py-3 flex-wrap gap-2">
                            <div>
                                <div
                                    className="text-muted small fw-semibold text-uppercase"
                                    style={{ fontSize: "0.72rem" }}
                                >
                                    Hours by Year
                                </div>
                                <div className="d-flex gap-3 mt-1 flex-wrap">
                                    <span>
                                        <strong>Year I:</strong>{" "}
                                        {hoursByYear.I.toFixed(1)}h
                                    </span>
                                    <span>
                                        <strong>Year II:</strong>{" "}
                                        {hoursByYear.II.toFixed(1)}h
                                    </span>
                                    <span>
                                        <strong>Year III:</strong>{" "}
                                        {hoursByYear.III.toFixed(1)}h
                                    </span>
                                </div>
                            </div>
                            <Badge bg="primary" pill>
                                {settings?.academic_semester || "Odd"} Semester
                            </Badge>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card>
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                        <h5 className="mb-0">Subject Workload</h5>
                        <div className="d-flex flex-wrap gap-2 align-items-center">
                            {isAdmin && (
                                <div style={{ minWidth: 190 }}>
                                    <Select2
                                        placeholder="All Departments"
                                        value={filterDept}
                                        onChange={(v) => setFilterDept(v)}
                                        options={deptOptions}
                                        isClearable={true}
                                    />
                                </div>
                            )}
                            <div style={{ minWidth: 150 }}>
                                <Select2
                                    placeholder="All Years"
                                    value={filterYear}
                                    onChange={(v) => setFilterYear(v)}
                                    options={yearOptions}
                                    isClearable={true}
                                />
                            </div>
                            {hasFilters && (
                                <Button
                                    variant="outline-secondary"
                                    size="sm"
                                    onClick={() => {
                                        setFilterYear("");
                                        setFilterDept("");
                                    }}
                                >
                                    <i className="bi bi-x-circle me-1"></i>Clear
                                </Button>
                            )}
                            <Button
                                variant="outline-secondary"
                                size="sm"
                                onClick={handlePrint}
                            >
                                <i className="bi bi-printer me-1"></i>Print /
                                PDF
                            </Button>
                            {canManage && (
                                <Button size="sm" onClick={openAdd}>
                                    <i className="bi bi-plus-lg me-1"></i>Add
                                </Button>
                            )}
                        </div>
                    </div>
                    <DataTable
                        data={filteredWorkloads}
                        columns={columns}
                        searchable
                    />
                </Card.Body>
            </Card>

            <Modal
                show={showModal}
                onHide={() => setShowModal(false)}
                size="lg"
            >
                <Modal.Header closeButton>
                    <Modal.Title>
                        {editing ? "Edit" : "Add"} Workload
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={handleSubmit(onSubmit)}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        <Row>
                            <Col md={4}>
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
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={4}>
                                <Select2Field
                                    name="sem_mode"
                                    label="Semester"
                                    control={control}
                                    errors={errors}
                                    options={semOptions}
                                    isClearable={false}
                                />
                            </Col>
                            <Col md={4}>
                                {isAdmin ? (
                                    <Select2Field
                                        name="department_id"
                                        label="Department"
                                        control={control}
                                        errors={errors}
                                        options={deptOptions}
                                        isClearable={false}
                                    />
                                ) : (
                                    <input
                                        type="hidden"
                                        {...register("department_id")}
                                    />
                                )}
                            </Col>
                        </Row>
                        <Form.Group className="mb-3">
                            <Select2Field
                                name="subject_name"
                                label="Subject Name"
                                control={control}
                                errors={errors}
                                options={subjectOptions}
                                isClearable={false}
                                placeholder="Select subject"
                            />
                        </Form.Group>
                        <Form.Group className="mb-3">
                            <Form.Label>Total Hours</Form.Label>
                            <Form.Control
                                type="number"
                                step="0.5"
                                min="0"
                                {...register("total_hours")}
                                isInvalid={!!errors.total_hours}
                            />
                            <Form.Control.Feedback type="invalid">
                                {errors.total_hours?.message}
                            </Form.Control.Feedback>
                        </Form.Group>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button
                            variant="secondary"
                            onClick={() => setShowModal(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit">
                            {editing ? "Update" : "Save"}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>
        </AuthenticatedLayout>
    );
}
