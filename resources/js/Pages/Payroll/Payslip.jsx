import { Head, Link } from "@inertiajs/react";
import { Badge, Button, Card, Col, Row, Table } from "react-bootstrap";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const fmtMoney = (n) =>
    "₹" +
    Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

export default function Payslip({ item, structure, institution = "Master Timetable", address = "" }) {
    const emp = item?.employee;
    const run = item?.run;

    const earnings = [
        ["Basic Pay", item?.basic_pay],
        ["House Rent Allowance (HRA)", item?.hra],
        ["Dearness Allowance (DA)", item?.da],
        ["Travel Allowance (TA)", item?.ta],
        ["Special Allowance", item?.special_allowance],
        ["Substitution Bonus", item?.substitution_bonus],
        ["Other Earnings", item?.other_earnings],
    ].filter(([, val], idx) => idx === 0 || Number(val || 0) > 0);

    const deductions = [
        [`Loss of Pay (${item?.lop_days || 0} day(s))`, item?.lop_deduction],
        ["Provident Fund (PF)", item?.pf_deduction],
        ["ESI", item?.esi_deduction],
        ["Professional Tax", item?.professional_tax],
        ["TDS / Income Tax", item?.tds_amount],
        ["Other Deductions", item?.other_deductions],
    ].filter(([, val]) => Number(val || 0) > 0);

    return (
        <AuthenticatedLayout>
            <Head title={`Payslip — ${run?.month_label} — ${emp?.name}`} />

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 no-print">
                <Link href="/my-payslips" className="btn btn-sm btn-outline-secondary">
                    <i className="bi bi-arrow-left me-1"></i>Back
                </Link>
                <Button size="sm" variant="primary" onClick={() => window.print()}>
                    <i className="bi bi-printer me-1"></i>Print Payslip
                </Button>
            </div>

            <Card id="print-area" className="mx-auto shadow-sm" style={{ maxWidth: 820 }}>
                <Card.Body className="p-4">
                    <div className="text-center border-bottom pb-3 mb-3">
                        <h4 className="fw-bold mb-1">{institution}</h4>
                        {address && <div className="text-muted small">{address}</div>}
                        <div className="mt-2 fw-semibold text-primary">
                            SALARY SLIP — {String(run?.month_label || "").toUpperCase()}
                        </div>
                    </div>

                    <Row className="g-2 small mb-3">
                        <Col sm={6}><strong>Employee Name:</strong> {emp?.name}</Col>
                        <Col sm={6}><strong>Employee ID:</strong> {emp?.emp_id}</Col>
                        <Col sm={6}><strong>Department:</strong> {emp?.department?.name || "—"}</Col>
                        <Col sm={6}><strong>Designation:</strong> {emp?.designation || "—"}</Col>
                        <Col sm={6}><strong>Working / Payable Days:</strong> {item?.working_days} / {item?.payable_days}</Col>
                        <Col sm={6}>
                            <strong>Status:</strong>{" "}
                            <Badge bg={item?.status === "paid" ? "success" : item?.status === "finalized" ? "info" : "warning"} text={item?.status === "draft" ? "dark" : "white"}>
                                {String(item?.status || "").toUpperCase()}
                            </Badge>
                        </Col>
                        {structure?.bank_account_no && (
                            <Col sm={6}><strong>Bank A/C:</strong> {structure.bank_name} — {structure.bank_account_no}</Col>
                        )}
                        {structure?.pan_number && (
                            <Col sm={6}><strong>PAN:</strong> {structure.pan_number}</Col>
                        )}
                    </Row>

                    <Row className="g-3 mb-3">
                        <Col md={6}>
                            <Table bordered size="sm" className="mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th>Earnings</th>
                                        <th className="text-end">Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {earnings.map(([label, val]) => (
                                        <tr key={label}>
                                            <td className="small">{label}</td>
                                            <td className="text-end small">{fmtMoney(val)}</td>
                                        </tr>
                                    ))}
                                    <tr className="table-light fw-bold">
                                        <td className="small">Gross Earnings</td>
                                        <td className="text-end small">{fmtMoney(item?.gross_earnings)}</td>
                                    </tr>
                                </tbody>
                            </Table>
                        </Col>
                        <Col md={6}>
                            <Table bordered size="sm" className="mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th>Deductions</th>
                                        <th className="text-end">Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {deductions.length === 0 ? (
                                        <tr>
                                            <td colSpan={2} className="text-center text-muted small py-2">No deductions</td>
                                        </tr>
                                    ) : (
                                        deductions.map(([label, val]) => (
                                            <tr key={label}>
                                                <td className="small">{label}</td>
                                                <td className="text-end small">{fmtMoney(val)}</td>
                                            </tr>
                                        ))
                                    )}
                                    <tr className="table-light fw-bold">
                                        <td className="small">Total Deductions</td>
                                        <td className="text-end small text-danger">{fmtMoney(item?.total_deductions)}</td>
                                    </tr>
                                </tbody>
                            </Table>
                        </Col>
                    </Row>

                    <div className="rounded p-3 bg-success-subtle border border-success-subtle d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <span className="fw-semibold text-success-emphasis">NET PAYABLE</span>
                        <span className="fs-4 fw-bold text-success">{fmtMoney(item?.net_pay)}</span>
                    </div>

                    {item?.remarks && (
                        <div className="mt-3 small text-muted">
                            <strong>Remarks:</strong> {item.remarks}
                        </div>
                    )}

                    <div className="mt-4 pt-3 border-top text-center text-muted small">
                        This is a computer-generated payslip and does not require a physical signature.
                    </div>
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
