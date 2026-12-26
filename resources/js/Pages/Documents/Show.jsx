import { Head, Link } from "@inertiajs/react";
import { Button, Card } from "react-bootstrap";
import TotpQrCode from "../../Components/TotpQrCode";
import AuthenticatedLayout from "../../Layouts/Authenticated";

export default function Show({ document = {} }) {
    const p = document.payload || {};
    const emp = p.employee || {};

    return (
        <AuthenticatedLayout>
            <Head title={p.doc_label || "Digital Certificate"} />

            <div className="d-flex justify-content-between mb-3 no-print">
                <Link href="/documents" className="btn btn-sm btn-outline-secondary">
                    <i className="bi bi-arrow-left me-1"></i>Back to Documents
                </Link>
                <Button size="sm" variant="primary" onClick={() => window.print()}>
                    <i className="bi bi-printer me-1"></i>Print / Save PDF
                </Button>
            </div>

            <div id="print-area">
                <Card className="p-4 p-md-5 border shadow-sm mx-auto" style={{ maxWidth: 800 }}>
                    <div className="text-center border-bottom pb-3 mb-4">
                        <h4 className="fw-bold text-uppercase mb-1">{p.institution}</h4>
                        <div className="text-primary fw-semibold">{p.doc_label}</div>
                        <div className="small text-muted font-monospace mt-1">Ref: {document.reference_no}</div>
                    </div>

                    <p className="lh-lg">
                        This is to certify that <strong>{emp.name}</strong> (Employee ID: <strong>{emp.emp_id}</strong>),
                        serving as <strong>{emp.designation || "Faculty"}</strong> in the Department of{" "}
                        <strong>{emp.department}</strong> ({emp.mode}), has been issued this official{" "}
                        <strong>{p.doc_label}</strong> effective <strong>{p.effective_date}</strong>.
                    </p>

                    {p.purpose && (
                        <p className="lh-lg">
                            <strong>Purpose / Details:</strong> {p.purpose}
                        </p>
                    )}

                    {p.extra?.monthly_gross !== undefined && (
                        <p className="lh-lg">
                            <strong>Current Monthly Gross Salary:</strong> ₹{Number(p.extra.monthly_gross).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                        </p>
                    )}

                    <div className="d-flex flex-wrap justify-content-between align-items-end gap-4 mt-5 pt-4 border-top">
                        <div>
                            <TotpQrCode uri={document.verify_url} size={110} />
                            <div className="text-muted" style={{ fontSize: "0.7rem" }}>
                                Scan QR to verify authenticity<br />
                                <span className="font-monospace">{document.checksum?.slice(0, 20)}…</span>
                            </div>
                        </div>
                        <div className="text-end">
                            <div className="fw-bold">{p.issued_by}</div>
                            <div className="small text-muted">Authorized Signatory</div>
                            <div className="small text-muted">{p.issued_at}</div>
                        </div>
                    </div>
                </Card>
            </div>
        </AuthenticatedLayout>
    );
}
