import { Head, Link } from "@inertiajs/react";
import { Badge, Card, Col, Row, Table } from "react-bootstrap";
import AuthenticatedLayout from "../../Layouts/Authenticated";

const fmtMoney = (n) =>
    "₹" +
    Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

export default function MyPayslips({ payslips = [], ytd = null }) {
    return (
        <AuthenticatedLayout>
            <Head title="My Payslips" />

            <div className="mb-3">
                <h4 className="mb-0 fw-bold">
                    <i className="bi bi-receipt text-primary me-2"></i>
                    My Payslips
                </h4>
                <div className="text-muted small">
                    View and print your finalized and paid monthly payslips (use Print → Save as PDF to download).
                </div>
            </div>

            {ytd && ytd.months > 0 && (
                <Row className="g-2 g-md-3 mb-3">
                    <Col xs={6} md={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">YTD Gross ({ytd.year})</div>
                                <div className="fs-6 fw-bold mt-1">{fmtMoney(ytd.gross)}</div>
                                <div className="text-muted" style={{ fontSize: "0.72rem" }}>{ytd.months} payslip(s)</div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">YTD PF</div>
                                <div className="fs-6 fw-bold text-primary mt-1">{fmtMoney(ytd.pf)}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">YTD TDS</div>
                                <div className="fs-6 fw-bold text-danger mt-1">{fmtMoney(ytd.tds)}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                    <Col xs={6} md={3}>
                        <Card className="border border-light-subtle h-100">
                            <Card.Body className="py-2 px-3">
                                <div className="text-muted small">YTD Net Pay</div>
                                <div className="fs-6 fw-bold text-success mt-1">{fmtMoney(ytd.net)}</div>
                            </Card.Body>
                        </Card>
                    </Col>
                </Row>
            )}

            <Card>
                <Card.Body className="p-0">
                    {payslips.length === 0 ? (
                        <div className="text-center text-muted py-5">
                            No finalized payslips available yet.
                        </div>
                    ) : (
                        <Table hover responsive className="mb-0 align-middle">
                            <thead className="table-light">
                                <tr>
                                    <th className="ps-3">Month</th>
                                    <th>Gross Earnings</th>
                                    <th>Deductions</th>
                                    <th>Net Pay</th>
                                    <th>Status</th>
                                    <th className="text-end pe-3">Payslip</th>
                                </tr>
                            </thead>
                            <tbody>
                                {payslips.map((p) => (
                                    <tr key={p.id}>
                                        <td className="ps-3 fw-semibold">{p.run?.month_label || "—"}</td>
                                        <td>{fmtMoney(p.gross_earnings)}</td>
                                        <td className="text-danger">{fmtMoney(p.total_deductions)}</td>
                                        <td className="fw-bold text-success">{fmtMoney(p.net_pay)}</td>
                                        <td>
                                            <Badge bg={p.status === "paid" ? "success" : "info"}>
                                                {p.status}
                                            </Badge>
                                        </td>
                                        <td className="text-end pe-3">
                                            <Link href={`/payroll/payslip/${p.id}`} className="btn btn-sm btn-outline-primary">
                                                <i className="bi bi-printer me-1"></i>View / Print
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Card.Body>
            </Card>
        </AuthenticatedLayout>
    );
}
