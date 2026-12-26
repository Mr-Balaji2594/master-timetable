import { Head } from "@inertiajs/react";
import { Alert, Card, Container, Table } from "react-bootstrap";

export default function VerifyDocument({ found = false, valid = false, checksum = "", payload = null }) {
    const emp = payload?.employee || {};
    return (
        <div className="min-vh-100 bg-light py-5">
            <Head title="Document Verification" />
            <Container style={{ maxWidth: 640 }}>
                <Card className="shadow-sm border-0 rounded-4 overflow-hidden">
                    <div className={`p-4 text-center text-white ${found && valid ? "bg-success" : "bg-danger"}`}>
                        <i className={`bi bi-${found && valid ? "patch-check-fill" : "exclamation-octagon-fill"}`} style={{ fontSize: "2.5rem" }}></i>
                        <h4 className="fw-bold mb-1 mt-2">
                            {found && valid ? "Verified Authentic Document" : "Verification Failed"}
                        </h4>
                        <div className="small opacity-75 font-monospace text-break">{checksum}</div>
                    </div>
                    <Card.Body className="p-4">
                        {!found ? (
                            <Alert variant="danger" className="mb-0">No issued document matches this verification hash.</Alert>
                        ) : (
                            <Table bordered size="sm" className="mb-0">
                                <tbody>
                                    <tr><th>Institution</th><td>{payload?.institution}</td></tr>
                                    <tr><th>Document</th><td>{payload?.doc_label}</td></tr>
                                    <tr><th>Reference No</th><td className="font-monospace">{payload?.reference_no}</td></tr>
                                    <tr><th>Issued To</th><td>{emp.name} ({emp.emp_id})</td></tr>
                                    <tr><th>Department</th><td>{emp.department}</td></tr>
                                    <tr><th>Effective Date</th><td>{payload?.effective_date}</td></tr>
                                    <tr><th>Issued By</th><td>{payload?.issued_by}</td></tr>
                                    <tr><th>Issued At</th><td>{payload?.issued_at}</td></tr>
                                </tbody>
                            </Table>
                        )}
                    </Card.Body>
                </Card>
            </Container>
        </div>
    );
}
