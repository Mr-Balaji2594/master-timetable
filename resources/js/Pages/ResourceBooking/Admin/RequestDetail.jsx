import { Head, usePage, router } from "@inertiajs/react";
import {
    Card,
    Button,
    Table,
    Badge,
    Alert,
    Row,
    Col,
    Form,
    Spinner,
} from "react-bootstrap";
import { useState } from "react";
import Swal from "sweetalert2";
import FlashAlert from "../../../Components/FlashAlert";
import { showConfirmCustom, showError } from "../../../Helpers/sweetAlert";
import { formatDateToTime12 } from "../../../Helpers/timeFormat";
import AuthenticatedLayout from "../../../Layouts/Authenticated";

const humanize = (s) =>
    (s || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export default function RequestDetail() {
    const { props } = usePage();
    const bookingRequest = props.bookingRequest;
    const isAdmin = props.isAdmin;
    const isAdminOnly = props.auth?.user?.role === "admin";
    const institution = props.settings?.institution_name || "Master Timetable";

    const [remarks, setRemarks] = useState("");
    const [pdfBusy, setPdfBusy] = useState(false);

    if (!bookingRequest) {
        return (
            <AuthenticatedLayout>
                <Alert variant="danger">Booking request not found.</Alert>
            </AuthenticatedLayout>
        );
    }

    const reqKey = bookingRequest.uuid || bookingRequest.id;

    const handleApprove = async () => {
        const res = await showConfirmCustom({
            title: "Approve Booking Request?",
            text: "Approve and allocate the requested resource units?",
            icon: "question",
            confirmText: "Approve",
            confirmColor: "#16a34a",
        });
        if (res.isConfirmed) {
            router.post(`/resource-booking/${reqKey}/approve`, { remarks }, { preserveScroll: true });
        }
    };

    const handleReject = async () => {
        const res = await Swal.fire({
            titleText: "Reject Booking Request",
            text: "Please enter the reason for rejection:",
            input: "textarea",
            inputValue: remarks,
            inputPlaceholder: "Reason for rejection...",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#dc3545",
            cancelButtonColor: "#6c757d",
            confirmButtonText: "Yes, reject it!",
            cancelButtonText: "Cancel",
            inputValidator: (value) => {
                if (!value || !value.trim()) {
                    return "Please enter a reason for rejection.";
                }
            },
        });
        if (res.isConfirmed) {
            router.post(`/resource-booking/${reqKey}/reject`, {
                remarks: res.value.trim(),
            }, { preserveScroll: true });
        }
    };

    const handleCancel = async () => {
        const res = await showConfirmCustom({
            title: "Cancel Booking Request?",
            text: "Are you sure you want to cancel this booking request?",
            icon: "warning",
            confirmText: "Cancel Request",
            confirmColor: "#dc3545",
        });
        if (res.isConfirmed) {
            router.post(`/resource-booking/${reqKey}/cancel`, { remarks }, { preserveScroll: true });
        }
    };

    const handleDelete = async () => {
        const res = await showConfirmCustom({
            title: "Delete Booking Request?",
            text: "This booking request will be permanently deleted.",
            icon: "warning",
            confirmText: "Delete",
            confirmColor: "#dc3545",
        });
        if (res.isConfirmed) {
            router.delete(`/resource-booking/${reqKey}`, { preserveScroll: true });
        }
    };

    const handleComplete = async () => {
        const res = await showConfirmCustom({
            title: "Release & Complete Booking?",
            text: "Release the allocated resource unit(s) and mark this booking as completed?",
            icon: "question",
            confirmText: "Release & Complete",
            confirmColor: "#0dcaf0",
        });
        if (res.isConfirmed) {
            router.post(`/resource-booking/${reqKey}/complete`, { remarks }, { preserveScroll: true });
        }
    };

    const buildPdfBlob = async () => {
        const [{ pdf }, { default: BookingRequestPDF }] = await Promise.all([
            import("@react-pdf/renderer"),
            import("../../../Components/BookingRequestPDF"),
        ]);
        return pdf(
            <BookingRequestPDF
                bookingRequest={bookingRequest}
                institutionName={institution}
            />,
        ).toBlob();
    };

    const handleDownloadPdf = async () => {
        if (pdfBusy || bookingRequest?.status !== "approved") return;
        const win = window.open("", "_blank");
        setPdfBusy(true);
        try {
            const blob = await buildPdfBlob();
            const url = URL.createObjectURL(blob);
            if (win) {
                win.location.href = url;
            } else {
                const a = document.createElement("a");
                a.href = url;
                a.target = "_blank";
                a.rel = "noopener noreferrer";
                document.body.appendChild(a);
                a.click();
                a.remove();
            }
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err) {
            if (win) win.close();
            console.error(err);
            showError("Failed to generate the PDF. Please try again.");
        } finally {
            setPdfBusy(false);
        }
    };

    const handlePrintPdf = async () => {
        if (pdfBusy || bookingRequest?.status !== "approved") return;
        const win = window.open("", "_blank");
        setPdfBusy(true);
        try {
            const blob = await buildPdfBlob();
            const url = URL.createObjectURL(blob);
            if (win) {
                win.location.href = url;
                win.onload = () => {
                    setTimeout(() => {
                        try {
                            win.focus();
                            win.print();
                        } catch {
                            // User can print directly from the opened PDF tab.
                        }
                    }, 300);
                };
            } else {
                const a = document.createElement("a");
                a.href = url;
                a.target = "_blank";
                a.rel = "noopener noreferrer";
                document.body.appendChild(a);
                a.click();
                a.remove();
            }
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err) {
            if (win) win.close();
            console.error(err);
            showError("Failed to load the PDF for printing.");
        } finally {
            setPdfBusy(false);
        }
    };

    const statusBadge = (status) => {
        const variants = {
            pending_approval: "warning",
            approved: "success",
            rejected: "danger",
            cancelled: "secondary",
            completed: "info",
            expired: "dark",
        };
        return variants[status] || "secondary";
    };

    const itemStatusBadge = (status) => {
        const variants = {
            pending: "warning",
            allocated: "success",
            released: "secondary",
        };
        return variants[status] || "secondary";
    };

    const formatDate = (date) => {
        if (!date || date === "-") return "-";
        const d = new Date(date);
        return isNaN(d.getTime())
            ? date
            : d.toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
              });
    };

    const formatDateTime = (date) => {
        if (!date || date === "-") return "-";
        const d = new Date(date);
        return isNaN(d.getTime())
            ? date
            : d.toLocaleString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
              });
    };

    const items = bookingRequest.items || [];

    const groupedItems = (() => {
        const map = new Map();
        for (const item of items) {
            const key =
                item.resource_unit_id ??
                item.resource_unit?.id ??
                item.resource_unit?.unit_number ??
                item.id;
            if (!map.has(key)) {
                map.set(key, {
                    key,
                    resource_unit: item.resource_unit,
                    dates: [],
                    starts: [],
                    ends: [],
                    statuses: new Set(),
                });
            }
            const group = map.get(key);
            if (item.booking_start) {
                const d = new Date(item.booking_start);
                if (!isNaN(d.getTime())) {
                    group.starts.push(d);
                    group.dates.push(item.booking_start);
                }
            }
            if (item.booking_end) {
                const d = new Date(item.booking_end);
                if (!isNaN(d.getTime())) {
                    group.ends.push(d);
                }
            }
            if (item.status) {
                group.statuses.add(item.status);
            }
        }
        return Array.from(map.values()).map((g) => {
            g.starts.sort((a, b) => a - b);
            g.ends.sort((a, b) => a - b);
            const firstStart = g.starts[0] || null;
            const lastStart = g.starts[g.starts.length - 1] || null;
            const firstEnd = g.ends[0] || null;
            const uniqueDayKeys = new Set(
                g.starts.map((d) => d.toISOString().slice(0, 10)),
            );
            const dateCount = uniqueDayKeys.size;
            const statusList = Array.from(g.statuses);
            return {
                ...g,
                firstStart,
                lastStart,
                firstEnd,
                dateCount,
                status: statusList[0] || "pending",
                mixedStatuses: statusList.length > 1,
                statusList,
            };
        });
    })();

    return (
        <AuthenticatedLayout>
            <Head
                title={`Request ${bookingRequest.request_number} - Master Timetable`}
            />

            <FlashAlert message={props.flash?.success} />
            <FlashAlert message={props.flash?.error} variant="danger" />

            <Card className="mb-3">
                <Card.Body>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-3 mb-3 border-bottom">
                        <div>
                            <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                <h5 className="mb-0">
                                    Booking Request:{" "}
                                    {bookingRequest.request_number}
                                </h5>
                                <Badge bg={statusBadge(bookingRequest.status)}>
                                    {humanize(bookingRequest.status)}
                                </Badge>
                            </div>
                            <small className="text-muted">
                                Submitted{" "}
                                {formatDateTime(bookingRequest.requested_at)}
                            </small>
                        </div>
                        <div className="d-flex flex-wrap gap-2">
                            {bookingRequest.status === "approved" && (
                                <>
                                    <Button
                                        size="sm"
                                        variant="outline-primary"
                                        onClick={handleDownloadPdf}
                                        disabled={pdfBusy}
                                    >
                                        {pdfBusy ? (
                                            <Spinner
                                                animation="border"
                                                size="sm"
                                                className="me-1"
                                            />
                                        ) : (
                                            <i className="bi bi-file-earmark-arrow-down me-1"></i>
                                        )}
                                        Download PDF
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline-secondary"
                                        onClick={handlePrintPdf}
                                        disabled={pdfBusy}
                                    >
                                        <i className="bi bi-printer me-1"></i>Print
                                    </Button>
                                </>
                            )}
                            <Button
                                size="sm"
                                variant="outline-secondary"
                                onClick={() =>
                                    router.get(
                                        isAdmin
                                            ? "/resource-booking/admin"
                                            : "/resource-booking",
                                    )
                                }
                            >
                                <i className="bi bi-arrow-left me-1"></i>Back
                            </Button>
                        </div>
                    </div>

                    <Row className="g-3">
                        <Col lg={8}>
                            <div className="border rounded p-3 bg-light mb-3">
                                <h6 className="fw-semibold mb-3">
                                    <i className="bi bi-info-circle me-2 text-primary"></i>
                                    Request Information
                                </h6>
                                <Row className="g-2 small">
                                    <Col sm={6}>
                                        <div className="text-muted">Requester</div>
                                        <div className="fw-semibold">
                                            {bookingRequest.employee?.name ||
                                                "Unknown"}
                                        </div>
                                    </Col>
                                    <Col sm={6}>
                                        <div className="text-muted">Department</div>
                                        <div className="fw-semibold">
                                            {bookingRequest.employee
                                                ?.department || "N/A"}
                                        </div>
                                    </Col>
                                    <Col sm={6}>
                                        <div className="text-muted">Purpose</div>
                                        <div className="fw-semibold">
                                            {bookingRequest.purpose}
                                        </div>
                                    </Col>
                                    <Col sm={6}>
                                        <div className="text-muted">
                                            Requested At
                                        </div>
                                        <div className="fw-semibold">
                                            {formatDateTime(
                                                bookingRequest.requested_at,
                                            )}
                                        </div>
                                    </Col>
                                    {bookingRequest.approved_at && (
                                        <Col sm={6}>
                                            <div className="text-muted">
                                                Approved At
                                            </div>
                                            <div className="fw-semibold text-success">
                                                {formatDateTime(
                                                    bookingRequest.approved_at,
                                                )}
                                            </div>
                                        </Col>
                                    )}
                                    {bookingRequest.rejected_at && (
                                        <Col sm={6}>
                                            <div className="text-muted">
                                                Rejected At
                                            </div>
                                            <div className="fw-semibold text-danger">
                                                {formatDateTime(
                                                    bookingRequest.rejected_at,
                                                )}
                                            </div>
                                        </Col>
                                    )}
                                    {bookingRequest.cancelled_at && (
                                        <Col sm={6}>
                                            <div className="text-muted">
                                                Cancelled At
                                            </div>
                                            <div className="fw-semibold">
                                                {formatDateTime(
                                                    bookingRequest.cancelled_at,
                                                )}
                                            </div>
                                        </Col>
                                    )}
                                    {bookingRequest.description && (
                                        <Col sm={12} className="mt-2 pt-2 border-top">
                                            <div className="text-muted">
                                                Description
                                            </div>
                                            <div>{bookingRequest.description}</div>
                                        </Col>
                                    )}
                                    {bookingRequest.remarks && (
                                        <Col sm={12} className="mt-2 pt-2 border-top">
                                            <div className="text-muted">
                                                Remarks
                                            </div>
                                            <div>{bookingRequest.remarks}</div>
                                        </Col>
                                    )}
                                </Row>
                            </div>

                            <h6 className="fw-semibold mb-2">
                                <i className="bi bi-grid-3x3-gap me-2 text-primary"></i>
                                Booked Resource Units ({groupedItems.length})
                            </h6>
                            <Table responsive hover size="sm" className="border">
                                <thead className="table-light">
                                    <tr>
                                        <th>Unit</th>
                                        <th>Resource</th>
                                        <th>Date</th>
                                        <th>Time</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {groupedItems.map((group) => {
                                        const dateStr =
                                            group.firstStart &&
                                            group.lastStart &&
                                            group.dateCount > 1
                                                ? `${formatDate(group.firstStart)} → ${formatDate(group.lastStart)} (${group.dateCount} days)`
                                                : group.firstStart
                                                  ? formatDate(group.firstStart)
                                                  : "-";
                                        const timeStr =
                                            group.firstStart && group.firstEnd
                                                ? `${formatDateToTime12(group.firstStart)} - ${formatDateToTime12(group.firstEnd)}`
                                                : "-";

                                        return (
                                            <tr key={group.key}>
                                                <td className="fw-semibold">
                                                    {group.resource_unit
                                                        ?.unit_number || "-"}
                                                </td>
                                                <td>
                                                    {group.resource_unit?.resource
                                                        ?.name || "-"}
                                                </td>
                                                <td>{dateStr}</td>
                                                <td>{timeStr}</td>
                                                <td>
                                                    <div className="d-flex flex-wrap gap-1">
                                                        {group.statusList.map(
                                                            (st) => (
                                                                <Badge
                                                                    key={st}
                                                                    bg={itemStatusBadge(
                                                                        st,
                                                                    )}
                                                                >
                                                                    {humanize(
                                                                        st,
                                                                    )}
                                                                </Badge>
                                                            ),
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </Table>
                        </Col>

                        <Col lg={4}>
                            <div className="border rounded p-3 bg-light">
                                <h6 className="fw-semibold mb-3">
                                    <i className="bi bi-lightning-charge me-2 text-primary"></i>
                                    Actions
                                </h6>
                                {bookingRequest.status === "pending_approval" &&
                                isAdmin ? (
                                    <>
                                        <Form.Group className="mb-3">
                                            <Form.Label className="small fw-semibold">
                                                Remarks
                                            </Form.Label>
                                            <Form.Control
                                                as="textarea"
                                                rows={3}
                                                value={remarks}
                                                onChange={(e) =>
                                                    setRemarks(e.target.value)
                                                }
                                                placeholder="Optional approval/rejection remarks..."
                                            />
                                        </Form.Group>
                                        <div className="d-grid gap-2">
                                            <Button
                                                variant="success"
                                                onClick={handleApprove}
                                            >
                                                <i className="bi bi-check-lg me-1"></i>
                                                Approve Request
                                            </Button>
                                            <Button
                                                variant="danger"
                                                onClick={handleReject}
                                            >
                                                <i className="bi bi-x-lg me-1"></i>
                                                Reject Request
                                            </Button>
                                        </div>
                                    </>
                                ) : bookingRequest.status ===
                                      "pending_approval" ? (
                                    <div className="d-grid gap-2">
                                        <Button
                                            variant="outline-danger"
                                            onClick={handleCancel}
                                        >
                                            <i className="bi bi-x-circle me-1"></i>
                                            Cancel Booking
                                        </Button>
                                        {isAdminOnly && (
                                            <Button
                                                variant="danger"
                                                onClick={handleDelete}
                                            >
                                                <i className="bi bi-trash me-1"></i>
                                                Delete Booking
                                            </Button>
                                        )}
                                    </div>
                                ) : bookingRequest.status === "approved" &&
                                  isAdmin ? (
                                    <>
                                        <Form.Group className="mb-3">
                                            <Form.Label className="small fw-semibold">
                                                Completion Remarks (optional)
                                            </Form.Label>
                                            <Form.Control
                                                as="textarea"
                                                rows={3}
                                                value={remarks}
                                                onChange={(e) =>
                                                    setRemarks(e.target.value)
                                                }
                                                placeholder="Optional remarks..."
                                            />
                                        </Form.Group>
                                        <div className="d-grid gap-2">
                                            <Button
                                                variant="info"
                                                onClick={handleComplete}
                                            >
                                                <i className="bi bi-check2-all me-1"></i>
                                                Release &amp; Complete
                                            </Button>
                                        </div>
                                    </>
                                ) : ["cancelled", "expired"].includes(
                                        bookingRequest.status,
                                    ) && isAdminOnly ? (
                                    <div className="d-grid">
                                        <Button
                                            variant="danger"
                                            onClick={handleDelete}
                                        >
                                            <i className="bi bi-trash me-1"></i>
                                            Delete Booking
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="text-muted small">
                                        No further actions available for this
                                        request.
                                    </div>
                                )}
                            </div>
                        </Col>
                    </Row>
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
