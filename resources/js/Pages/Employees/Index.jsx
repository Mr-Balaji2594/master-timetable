import { Head, usePage, router } from "@inertiajs/react";
import {
    Card,
    Button,
    Modal,
    Form,
    Row,
    Col,
    Badge,
} from "react-bootstrap";
import { useState, useMemo } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Select2 from "../../Components/Select2";
import Select2Field from "../../Components/Select2Field";
import FormField from "../../Components/FormField";
import DataTable from "../../Components/DataTable";
import ActionGroup from "../../Components/ActionGroup";
import FormErrors from "../../Components/FormErrors";
import FlashAlert from "../../Components/FlashAlert";
import { showConfirm, showConfirmCustom } from "../../Helpers/sweetAlert";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const roles = [
    "admin",
    "principal",
    "vice_principal",
    "hod",
    "office_admin",
    "staff",
];

const roleBadgeColors = {
    admin: "danger",
    principal: "warning",
    vice_principal: "info",
    hod: "success",
    office_admin: "primary",
    staff: "secondary",
};

const roleBadgeColor = (role) => roleBadgeColors[role] || "secondary";

const roleLabels = {
    admin: "Admin",
    principal: "Principal",
    vice_principal: "Vice Principal",
    hod: "HOD",
    office_admin: "Office Admin",
    staff: "Staff",
};

const formatRoleLabel = (role) => roleLabels[role] || role;

const managementRoles = ["admin", "principal", "vice_principal", "hod"];

const modes = ["permanent", "temporary", "contract"];

const modeBadgeColors = {
    permanent: "success",
    temporary: "warning",
    contract: "info",
};

const modeBadgeColor = (mode) => modeBadgeColors[mode] || "secondary";

const schema = z.object({
    emp_id: z.string().min(1, "Emp ID is required"),
    name: z.string().min(1, "Name is required"),
    email: z.string().email("Enter a valid email address").or(z.literal("")).optional(),
    designation: z.string().optional(),
    mode: z.string().optional(),
    department_id: z.string().min(1, "Department is required"),
    role: z.string().min(1, "Role is required"),
    password: z.string().optional(),
    is_active: z.boolean().optional(),
});

export default function Index({ employees, departments, filters, assignableRoles, configuredRoles, configuredDesignations }) {
    const { auth, flash } = usePage().props;
    const user = auth?.user;
    const isAdmin = user?.role === "admin";
    const canManage = ["admin", "principal"].includes(
        user?.role,
    );
    const dynamicRoleLabels = useMemo(() => {
        const map = { ...roleLabels };
        (configuredRoles || []).forEach((r) => {
            if (r?.key && r?.label) map[r.key] = r.label;
        });
        return map;
    }, [configuredRoles]);
    const getRoleLabel = (role) => dynamicRoleLabels[role] || formatRoleLabel(role);
    const filterRoleOptions = useMemo(() => {
        if (configuredRoles?.length) {
            return configuredRoles.filter((r) => r.enabled !== false).map((r) => r.key);
        }
        return roles;
    }, [configuredRoles]);
    const roleOptions = assignableRoles?.length ? assignableRoles : roles;
    const isHod = user?.role === 'hod'
    const [show, setShow] = useState(false);
    const [edit, setEdit] = useState(null);
    const designationOptions = useMemo(() => {
        const list = (configuredDesignations || [])
            .filter((d) => d?.name && d.enabled !== false)
            .map((d) => d.name);
        const current = edit?.designation ? String(edit.designation) : "";
        if (current && !list.includes(current)) {
            list.push(current);
        }
        return list.map((name) => ({ value: name, label: name }));
    }, [configuredDesignations, edit?.designation]);
    const [viewOnly, setViewOnly] = useState(false);
    const [deptFilter, setDeptFilter] = useState(isHod ? String(user?.department_id ?? '') : (filters?.department_id || ""));
    const [statusFilter, setStatusFilter] = useState("all");
    const [roleFilter, setRoleFilter] = useState("");

    const defaults = {
        emp_id: "",
        name: "",
        email: "",
        designation: "",
        mode: "permanent",
        department_id: "",
        role: "staff",
        password: "",
        is_active: true,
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

    const openCreate = () => {
        reset(defaults);
        setEdit(null);
        setViewOnly(false);
        setShow(true);
    };
    const openEdit = (e) => {
        const { password, ...rest } = e;
        reset({
            ...rest,
            email: String(rest.email ?? ''),
            department_id: String(rest.department_id ?? ''),
            designation: String(rest.designation ?? ''),
            mode: String(rest.mode ?? 'permanent'),
            role: String(rest.role ?? 'staff'),
            is_active: rest.is_active !== false,
        });
        setEdit(e);
        setViewOnly(false);
        setShow(true);
    };
    const openView = (e) => {
        const { password, ...rest } = e;
        reset({
            ...rest,
            email: String(rest.email ?? ''),
            department_id: String(rest.department_id ?? ''),
            designation: String(rest.designation ?? ''),
            mode: String(rest.mode ?? 'permanent'),
            role: String(rest.role ?? 'staff'),
            is_active: rest.is_active !== false,
        });
        setEdit(e);
        setViewOnly(true);
        setShow(true);
    };
    const submit = handleSubmit((formData) => {
        if (!edit && !formData.email?.trim()) {
            setError("email", {
                message: "Email ID is required for password reset",
            });
            return;
        }
        if (!edit && (!formData.password || formData.password.length < 8)) {
            setError("password", {
                message: "Password must be at least 8 characters with a letter, number, and special character",
            });
            return;
        }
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
            ? router.put(`/employees/${edit.id}`, formData, {
                  onSuccess: done,
                  onError,
                  preserveState: true,
              })
            : router.post("/employees", formData, { onSuccess: done, onError, preserveState: true });
    });
    const handleDelete = async (emp) => {
        const result = await showConfirm("Delete Employee?", `Delete ${emp.name} (${emp.emp_id})?`)
        if (result.isConfirmed) router.delete(`/employees/${emp.id}`)
    };
    const resetPwd = async (id) => {
        const result = await showConfirmCustom({
            title: "Reset Password?",
            text: "Password will be reset to default.",
            icon: "warning",
            confirmText: "Yes, Reset it",
        });
        if (result.isConfirmed) router.post(`/employees/${id}/reset-password`, {}, { preserveState: true });
    };
    const toggleStatus = (e) => router.post(`/employees/${e.id}/toggle-status`, {}, { preserveState: true });

    const scopedEmployees = useMemo(() => {
        let list = isAdmin ? employees : employees.filter((e) => e.is_active !== false);
        if (isHod && user?.department_id) {
            list = list.filter(
                (e) => String(e.department_id) === String(user.department_id),
            );
        }
        return list;
    }, [employees, isAdmin, isHod, user?.department_id]);

    const stats = useMemo(() => {
        const total = scopedEmployees.length;
        const active = scopedEmployees.filter((e) => e.is_active !== false).length;
        const inactive = total - active;
        const management = scopedEmployees.filter((e) => managementRoles.includes(e.role)).length;
        return { total, active, inactive, management };
    }, [scopedEmployees]);

    const filtered = useMemo(() => {
        return employees.filter((e) => {
            if (!isAdmin && e.is_active === false) return false;
            if (deptFilter && e.department_id != deptFilter) return false;
            if (roleFilter && e.role !== roleFilter) return false;
            if (statusFilter === "active" && e.is_active === false) return false;
            if (statusFilter === "inactive" && e.is_active !== false) return false;
            if (statusFilter === "management" && !managementRoles.includes(e.role)) return false;
            return true;
        });
    }, [employees, isAdmin, deptFilter, roleFilter, statusFilter]);

    const toggleStatusFilter = (key) => {
        setStatusFilter((prev) => (prev === key ? "all" : key));
    };

    const hasActiveFilters = Boolean(
        (!isHod && deptFilter) || roleFilter || statusFilter !== "all",
    );

    const clearAllFilters = () => {
        if (!isHod) setDeptFilter("");
        setRoleFilter("");
        setStatusFilter("all");
    };

    const columns = useMemo(
        () => [
            {
                header: "Emp ID",
                accessorKey: "emp_id",
                cell: ({ getValue }) => (
                    <span className="font-monospace fw-semibold text-primary text-nowrap">
                        {getValue()}
                    </span>
                ),
            },
            {
                header: "Staff",
                id: "staff",
                accessorFn: (row) => `${row.name || ""} ${row.email || ""}`,
                cell: ({ row }) => (
                    <div style={{ minWidth: 170 }}>
                        <div className="fw-semibold text-dark">{row.original.name}</div>
                        <div className="text-muted small text-truncate" style={{ maxWidth: 220 }} title={row.original.email || ""}>
                            {row.original.email ? (
                                <>
                                    <i className="bi bi-envelope me-1"></i>
                                    {row.original.email}
                                </>
                            ) : (
                                "No email"
                            )}
                        </div>
                    </div>
                ),
            },
            {
                header: "Department",
                id: "department",
                accessorFn: (row) => `${row.department?.name || ""} ${row.designation || ""}`,
                cell: ({ row }) => (
                    <div>
                        {row.original.department?.name ? (
                            <Badge
                                bg="light"
                                text="dark"
                                className="border fw-normal text-nowrap"
                                style={{ fontSize: "12px" }}
                            >
                                <i className="bi bi-building me-1 text-primary"></i>
                                {row.original.department.name}
                            </Badge>
                        ) : (
                            <span className="text-muted">—</span>
                        )}
                        {row.original.designation && (
                            <div className="text-muted small mt-1">{row.original.designation}</div>
                        )}
                    </div>
                ),
            },
            {
                header: "Role & Mode",
                id: "role",
                accessorFn: (row) => `${row.role || ""} ${row.mode || ""}`,
                cell: ({ row }) => (
                    <div className="d-flex flex-column align-items-start gap-1 text-nowrap">
                        <Badge
                            bg={roleBadgeColor(row.original.role)}
                            className="role-badge"
                            style={{ fontSize: "11px", letterSpacing: "0.3px" }}
                        >
                            {getRoleLabel(row.original.role)}
                        </Badge>
                        <Badge
                            bg={modeBadgeColor(row.original.mode)}
                            className="text-capitalize"
                            style={{ fontSize: "11px", letterSpacing: "0.3px" }}
                        >
                            {row.original.mode || "permanent"}
                        </Badge>
                    </div>
                ),
            },
            {
                header: "Status",
                accessorKey: "is_active",
                enableColumnFilter: false,
                cell: ({ row }) => (
                    <Badge
                        bg={row.original.is_active !== false ? "success" : "secondary"}
                        className="text-nowrap"
                        style={{ fontSize: "12px", letterSpacing: "0.3px" }}
                    >
                        <i className={`bi bi-${row.original.is_active !== false ? "check-circle" : "x-circle"} me-1`}></i>
                        {row.original.is_active !== false ? "Active" : "Inactive"}
                    </Badge>
                ),
            },
            {
                header: "Actions",
                id: "actions",
                enableSorting: false,
                enableColumnFilter: false,
                cell: ({ row }) => {
                    const emp = row.original;
                    const isActive = emp.is_active !== false;
                    const actions = [
                        canManage
                            ? {
                                  key: "edit",
                                  label: "Edit",
                                  icon: "bi-pencil-square",
                                  variant: "outline-primary",
                                  onClick: () => openEdit(emp),
                              }
                            : {
                                  key: "view",
                                  label: "View",
                                  icon: "bi-eye",
                                  variant: "outline-info",
                                  onClick: () => openView(emp),
                              },
                        {
                            key: "profile",
                            label: "Profile",
                            icon: "bi-person-circle",
                            variant: "outline-secondary",
                            onClick: () => router.visit(`/profile/${emp.emp_id}`),
                        },
                        canManage && {
                            key: "toggle",
                            label: isActive ? "Deactivate" : "Activate",
                            icon: `bi-toggle-${isActive ? "on" : "off"}`,
                            variant: isActive ? "outline-secondary" : "outline-success",
                            onClick: () => toggleStatus(emp),
                        },
                        canManage && isActive && Number(emp.id) !== Number(auth?.user?.id) && auth?.user?.role === "admin" && !auth?.impersonating && {
                            key: "impersonate",
                            label: "Login As",
                            icon: "bi-person-check",
                            variant: "outline-dark",
                            onClick: () => router.post(`/impersonate/${emp.id}`),
                        },
                        canManage && {
                            key: "reset-pwd",
                            label: "Reset Password",
                            icon: "bi-key",
                            variant: "outline-warning",
                            onClick: () => resetPwd(emp.id),
                        },
                        canManage && {
                            key: "delete",
                            label: "Delete",
                            icon: "bi-trash",
                            variant: "outline-danger",
                            onClick: () => handleDelete(emp),
                        },
                    ];

                    return <ActionGroup actions={actions} maxVisible={2} />;
                },
            },
        ],
        [canManage, auth?.user?.id, auth?.user?.role, auth?.impersonating],
    );

    const kpiCards = [
        {
            key: "all",
            label: "Total Staff",
            value: stats.total,
            icon: "bi-people",
            color: "primary",
        },
        {
            key: "active",
            label: "Active Staff",
            value: stats.active,
            icon: "bi-person-check",
            color: "success",
        },
        ...(isAdmin
            ? [
                  {
                      key: "inactive",
                      label: "Inactive Staff",
                      value: stats.inactive,
                      icon: "bi-person-dash",
                      color: "secondary",
                  },
              ]
            : []),
        {
            key: "management",
            label: "Management / HODs",
            value: stats.management,
            icon: "bi-shield-check",
            color: "warning",
        },
    ];

    return (
        <AuthenticatedLayout>
            <Head title="Staff - Master Timetable" />
            <FlashAlert message={flash?.success} />
            <FlashAlert message={flash?.error} variant="danger" />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                    <h4 className="mb-1 fw-bold d-flex align-items-center gap-2">
                        <i className="bi bi-people-fill text-primary"></i>
                        Staff Directory
                    </h4>
                    <p className="text-muted mb-0 small">
                        Manage faculty and staff accounts, department assignments, roles, and access status.
                    </p>
                </div>
                {canManage && (
                    <Button onClick={openCreate} variant="primary">
                        <i className="bi bi-plus-lg me-1"></i>Add Staff
                    </Button>
                )}
            </div>

            <Row className="g-3 mb-3">
                {kpiCards.map((card) => {
                    const isActive = statusFilter === card.key;
                    return (
                        <Col xs={6} md={isAdmin ? 3 : 4} key={card.key}>
                            <Card
                                className={`h-100 border ${isActive ? `border-${card.color} shadow-sm` : "border-light-subtle"}`}
                                style={{ cursor: "pointer", transition: "all 0.15s ease-in-out" }}
                                onClick={() => toggleStatusFilter(card.key)}
                            >
                                <Card.Body className="d-flex align-items-center justify-content-between py-3">
                                    <div>
                                        <div className="text-muted small fw-medium">{card.label}</div>
                                        <div className="fs-4 fw-bold mt-1">{card.value}</div>
                                    </div>
                                    <div
                                        className={`d-flex align-items-center justify-content-center rounded-circle bg-${card.color} bg-opacity-10 text-${card.color}`}
                                        style={{ width: 44, height: 44 }}
                                    >
                                        <i className={`bi ${card.icon} fs-5`}></i>
                                    </div>
                                </Card.Body>
                            </Card>
                        </Col>
                    );
                })}
            </Row>

            <Card>
                <Card.Body>
                    <Row className="g-2 align-items-center mb-3">
                        <Col md={3}>
                            <Select2
                                value={deptFilter}
                                onChange={(v) => setDeptFilter(v)}
                                options={departments.map((d) => ({
                                    value: d.id,
                                    label: d.name,
                                }))}
                                placeholder="All Departments"
                                isDisabled={isHod}
                            />
                        </Col>
                        <Col md={3}>
                            <Select2
                                value={roleFilter}
                                onChange={(v) => setRoleFilter(v)}
                                options={filterRoleOptions.map((r) => ({
                                    value: r,
                                    label: getRoleLabel(r),
                                }))}
                                placeholder="All Roles"
                                isClearable
                            />
                        </Col>
                        <Col md={6}>
                            <div className="d-flex flex-wrap align-items-center justify-content-md-end gap-2">
                                <Button
                                    size="sm"
                                    variant={statusFilter === "all" ? "primary" : "outline-secondary"}
                                    className="rounded-pill px-3"
                                    onClick={() => setStatusFilter("all")}
                                >
                                    All ({stats.total})
                                </Button>
                                <Button
                                    size="sm"
                                    variant={statusFilter === "active" ? "success" : "outline-secondary"}
                                    className="rounded-pill px-3"
                                    onClick={() => setStatusFilter("active")}
                                >
                                    Active ({stats.active})
                                </Button>
                                {isAdmin && (
                                    <Button
                                        size="sm"
                                        variant={statusFilter === "inactive" ? "secondary" : "outline-secondary"}
                                        className="rounded-pill px-3"
                                        onClick={() => setStatusFilter("inactive")}
                                    >
                                        Inactive ({stats.inactive})
                                    </Button>
                                )}
                                <Button
                                    size="sm"
                                    variant={statusFilter === "management" ? "warning" : "outline-secondary"}
                                    className="rounded-pill px-3"
                                    onClick={() => setStatusFilter("management")}
                                >
                                    Management ({stats.management})
                                </Button>
                                {hasActiveFilters && (
                                    <Button
                                        size="sm"
                                        variant="link"
                                        className="text-decoration-none p-0 ms-1"
                                        onClick={clearAllFilters}
                                    >
                                        <i className="bi bi-x-circle me-1"></i>Reset
                                    </Button>
                                )}
                            </div>
                        </Col>
                    </Row>
                    <DataTable data={filtered} columns={columns} searchable />
                </Card.Body>
            </Card>

            <Modal show={show} onHide={() => setShow(false)} size="lg">
                <Modal.Header closeButton>
                    <Modal.Title>
                        {viewOnly ? "View Employee" : edit ? "Edit" : "Create"} Employee
                    </Modal.Title>
                </Modal.Header>
                <Form onSubmit={submit}>
                    <Modal.Body>
                        <FormErrors errors={errors} />
                        <Row>
                            <Col md={6}>
                                <FormField
                                    name="emp_id"
                                    label="Emp ID"
                                    control={control}
                                    errors={errors}
                                    disabled={viewOnly}
                                    readOnly={
                                        !viewOnly && !!edit &&
                                        !["admin"].includes(
                                            user?.role,
                                        )
                                    }
                                />
                            </Col>
                            <Col md={6}>
                                <FormField
                                    name="name"
                                    label="Name"
                                    control={control}
                                    errors={errors}
                                    disabled={viewOnly}
                                />
                            </Col>
                        </Row>
                        <FormField
                            name="email"
                            label="Email ID"
                            type="email"
                            placeholder="staff@institution.edu"
                            control={control}
                            errors={errors}
                            disabled={viewOnly}
                        />
                        <Row>
                            <Col md={4}>
                                <Select2Field
                                    name="designation"
                                    label="Designation"
                                    control={control}
                                    errors={errors}
                                    options={designationOptions}
                                    isClearable={false}
                                    isDisabled={viewOnly}
                                />
                            </Col>
                            <Col md={4}>
                                <Select2Field
                                    name="mode"
                                    label="Mode"
                                    control={control}
                                    errors={errors}
                                    options={modes.map((m) => ({
                                        value: m,
                                        label: m.charAt(0).toUpperCase() + m.slice(1),
                                    }))}
                                    isClearable={false}
                                    isDisabled={viewOnly}
                                />
                            </Col>
                            <Col md={4}>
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
                            </Col>
                            <Col md={4}>
                                <Select2Field
                                    name="role"
                                    label="Role"
                                    control={control}
                                    errors={errors}
                                    options={roleOptions.map((r) => ({
                                        value: r,
                                        label: getRoleLabel(r),
                                    }))}
                                    isClearable={false}
                                    isDisabled={viewOnly}
                                />
                            </Col>
                        </Row>
                        {!edit && !viewOnly && (
                            <div className="mb-2">
                                <FormField
                                    name="password"
                                    label="Password"
                                    type="password"
                                    control={control}
                                    errors={errors}
                                />
                                <Form.Text className="text-muted">
                                    Min 8 characters with at least one letter, number, and special character.
                                </Form.Text>
                            </div>
                        )}
                        {edit && !viewOnly && canManage && (
                            <Form.Group className="mb-3">
                                <Form.Label>
                                    <i className="bi bi-toggle-on me-1"></i> Account Status
                                </Form.Label>
                                <div className="d-flex gap-4 align-items-center pt-1">
                                    <Controller
                                        name="is_active"
                                        control={control}
                                        render={({ field }) => (
                                            <>
                                                <Form.Check
                                                    type="radio"
                                                    id="is_active_true"
                                                    label={
                                                        <span className="badge bg-success ms-1" style={{ fontSize: '13px' }}>
                                                            <i className="bi bi-check-circle me-1"></i>Active
                                                        </span>
                                                    }
                                                    checked={field.value === true || field.value === 'true'}
                                                    onChange={() => field.onChange(true)}
                                                />
                                                <Form.Check
                                                    type="radio"
                                                    id="is_active_false"
                                                    label={
                                                        <span className="badge bg-secondary ms-1" style={{ fontSize: '13px' }}>
                                                            <i className="bi bi-x-circle me-1"></i>Inactive
                                                        </span>
                                                    }
                                                    checked={field.value === false || field.value === 'false'}
                                                    onChange={() => field.onChange(false)}
                                                />
                                            </>
                                        )}
                                    />
                                </div>
                            </Form.Group>
                        )}
                    </Modal.Body>
                    <Modal.Footer>
                        {viewOnly ? (
                            <Button variant="secondary" onClick={() => setShow(false)}>
                                Close
                            </Button>
                        ) : (
                            <>
                                <Button variant="secondary" onClick={() => setShow(false)}>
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
