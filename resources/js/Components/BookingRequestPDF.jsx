import {
    Document,
    Page,
    Text,
    View,
    StyleSheet,
    Image,
} from "@react-pdf/renderer";
import { PDF_FONT_FAMILY, registerPdfFonts } from "../Helpers/pdfFonts";

registerPdfFonts();

const HEADING_URL =
    typeof window !== "undefined"
        ? `${window.location.origin}/images/heading.png`
        : "/images/heading.png";

const HEADER_BG = "#4f46e5";
const HEADER_BG2 = "#1e1b4b";
const ALT_ROW = "#eef2ff";
const BORDER_COLOR = "#c7d2fe";
const TEXT_PRIMARY = "#111827";
const TEXT_SECONDARY = "#6b7280";

const humanize = (s) =>
    (s || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const fmtDate = (v) => {
    if (!v || v === "-") return "-";
    const d = new Date(v);
    return isNaN(d.getTime())
        ? v
        : d.toLocaleDateString("en-IN", {
              year: "numeric",
              month: "short",
              day: "numeric",
          });
};

const fmtDateTime = (v) => {
    if (!v || v === "-") return "-";
    const d = new Date(v);
    return isNaN(d.getTime())
        ? v
        : d.toLocaleString("en-IN", {
              year: "numeric",
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
          });
};

const fmtTime = (v) => {
    if (!v || v === "-") return "-";
    const d = new Date(v);
    return isNaN(d.getTime())
        ? v
        : d.toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
          });
};

const styles = StyleSheet.create({
    page: {
        padding: "35 30",
        fontSize: 9,
        fontFamily: PDF_FONT_FAMILY,
        color: TEXT_PRIMARY,
    },
    border: {
        position: "absolute",
        top: 15,
        left: 15,
        right: 15,
        bottom: 15,
        borderWidth: 1.5,
        borderColor: BORDER_COLOR,
        borderRadius: 6,
    },
    heading: {
        width: "88%",
        alignSelf: "center",
        marginBottom: 12,
    },
    titleBox: {
        backgroundColor: HEADER_BG2,
        padding: "8 12",
        borderRadius: 4,
        marginBottom: 12,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    titleText: {
        color: "#ffffff",
        fontSize: 11,
        fontWeight: "bold",
    },
    statusBadge: {
        color: "#ffffff",
        backgroundColor: HEADER_BG,
        padding: "3 8",
        borderRadius: 4,
        fontSize: 8.5,
        fontWeight: "bold",
    },
    infoGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        borderWidth: 1,
        borderColor: BORDER_COLOR,
        borderRadius: 4,
        padding: 10,
        marginBottom: 14,
        backgroundColor: "#f8fafc",
    },
    infoCol: {
        width: "50%",
        marginBottom: 6,
        paddingRight: 8,
    },
    infoFull: {
        width: "100%",
        marginTop: 4,
        paddingTop: 6,
        borderTopWidth: 0.5,
        borderTopColor: BORDER_COLOR,
    },
    label: {
        fontSize: 7.5,
        color: TEXT_SECONDARY,
        marginBottom: 1,
        textTransform: "uppercase",
    },
    value: {
        fontSize: 9,
        fontWeight: "bold",
        color: TEXT_PRIMARY,
    },
    sectionTitle: {
        fontSize: 10,
        fontWeight: "bold",
        color: HEADER_BG2,
        marginBottom: 6,
    },
    table: {
        borderWidth: 1,
        borderColor: BORDER_COLOR,
        borderRadius: 4,
        overflow: "hidden",
        marginBottom: 18,
    },
    tableHeader: {
        flexDirection: "row",
        backgroundColor: HEADER_BG,
        color: "#ffffff",
        padding: "6 8",
        fontSize: 8,
        fontWeight: "bold",
    },
    tableRow: {
        flexDirection: "row",
        padding: "6 8",
        borderTopWidth: 0.5,
        borderTopColor: BORDER_COLOR,
        fontSize: 8.5,
    },
    tableRowAlt: {
        backgroundColor: ALT_ROW,
    },
    colUnit: { width: "22%" },
    colRes: { width: "26%" },
    colDate: { width: "18%" },
    colTime: { width: "20%" },
    colStatus: { width: "14%" },
    signatures: {
        marginTop: 32,
        flexDirection: "row",
        justifyContent: "space-between",
        paddingHorizontal: 12,
    },
    sigBlock: {
        width: "35%",
        alignItems: "center",
    },
    sigLine: {
        width: "100%",
        borderTopWidth: 1,
        borderTopColor: TEXT_SECONDARY,
        marginBottom: 4,
    },
    sigLabel: {
        fontSize: 8,
        color: TEXT_SECONDARY,
    },
    footer: {
        position: "absolute",
        bottom: 22,
        left: 30,
        right: 30,
        flexDirection: "row",
        justifyContent: "space-between",
        fontSize: 7.5,
        color: TEXT_SECONDARY,
    },
});

export default function BookingRequestPDF({
    bookingRequest,
    institutionName = "Master Timetable",
}) {
    const items = bookingRequest?.items || [];

    return (
        <Document>
            <Page size="A4" style={styles.page}>
                <View style={styles.border} fixed />
                <Image src={HEADING_URL} style={styles.heading} />

                <View style={styles.titleBox}>
                    <Text style={styles.titleText}>
                        RESOURCE BOOKING REQUEST: {bookingRequest?.request_number}
                    </Text>
                    <Text style={styles.statusBadge}>
                        {humanize(bookingRequest?.status)}
                    </Text>
                </View>

                <View style={styles.infoGrid}>
                    <View style={styles.infoCol}>
                        <Text style={styles.label}>Requester</Text>
                        <Text style={styles.value}>
                            {bookingRequest?.employee?.name || "Unknown"}
                        </Text>
                    </View>
                    <View style={styles.infoCol}>
                        <Text style={styles.label}>Department</Text>
                        <Text style={styles.value}>
                            {bookingRequest?.employee?.department || "N/A"}
                        </Text>
                    </View>
                    <View style={styles.infoCol}>
                        <Text style={styles.label}>Purpose</Text>
                        <Text style={styles.value}>
                            {bookingRequest?.purpose || "-"}
                        </Text>
                    </View>
                    <View style={styles.infoCol}>
                        <Text style={styles.label}>Requested At</Text>
                        <Text style={styles.value}>
                            {fmtDateTime(bookingRequest?.requested_at)}
                        </Text>
                    </View>
                    {bookingRequest?.approved_at && (
                        <View style={styles.infoCol}>
                            <Text style={styles.label}>Approved At</Text>
                            <Text style={styles.value}>
                                {fmtDateTime(bookingRequest.approved_at)}
                            </Text>
                        </View>
                    )}
                    {bookingRequest?.rejected_at && (
                        <View style={styles.infoCol}>
                            <Text style={styles.label}>Rejected At</Text>
                            <Text style={styles.value}>
                                {fmtDateTime(bookingRequest.rejected_at)}
                            </Text>
                        </View>
                    )}
                    {bookingRequest?.cancelled_at && (
                        <View style={styles.infoCol}>
                            <Text style={styles.label}>Cancelled At</Text>
                            <Text style={styles.value}>
                                {fmtDateTime(bookingRequest.cancelled_at)}
                            </Text>
                        </View>
                    )}
                    {bookingRequest?.description && (
                        <View style={styles.infoFull}>
                            <Text style={styles.label}>Description</Text>
                            <Text style={styles.value}>
                                {bookingRequest.description}
                            </Text>
                        </View>
                    )}
                    {bookingRequest?.remarks && (
                        <View style={styles.infoFull}>
                            <Text style={styles.label}>Remarks</Text>
                            <Text style={styles.value}>
                                {bookingRequest.remarks}
                            </Text>
                        </View>
                    )}
                </View>

                <Text style={styles.sectionTitle}>
                    Booked Resource Units ({items.length})
                </Text>

                <View style={styles.table}>
                    <View style={styles.tableHeader}>
                        <Text style={styles.colUnit}>Unit</Text>
                        <Text style={styles.colRes}>Resource</Text>
                        <Text style={styles.colDate}>Date</Text>
                        <Text style={styles.colTime}>Time</Text>
                        <Text style={styles.colStatus}>Status</Text>
                    </View>
                    {items.map((item, idx) => (
                        <View
                            key={item.id || idx}
                            style={[
                                styles.tableRow,
                                idx % 2 === 1 ? styles.tableRowAlt : null,
                            ]}
                        >
                            <Text style={styles.colUnit}>
                                {item.resource_unit?.unit_number || "-"}
                            </Text>
                            <Text style={styles.colRes}>
                                {item.resource_unit?.resource?.name || "-"}
                            </Text>
                            <Text style={styles.colDate}>
                                {fmtDate(item.booking_start)}
                            </Text>
                            <Text style={styles.colTime}>
                                {`${fmtTime(item.booking_start)} - ${fmtTime(item.booking_end)}`}
                            </Text>
                            <Text style={styles.colStatus}>
                                {humanize(item.status)}
                            </Text>
                        </View>
                    ))}
                </View>

                <View style={styles.signatures}>
                    <View style={styles.sigBlock}>
                        <View style={styles.sigLine} />
                        <Text style={styles.sigLabel}>Requester Signature</Text>
                    </View>
                    <View style={styles.sigBlock}>
                        <View style={styles.sigLine} />
                        <Text style={styles.sigLabel}>
                            Authorized Signatory
                        </Text>
                    </View>
                </View>

                <View style={styles.footer} fixed>
                    <Text>{institutionName}</Text>
                    <Text>
                        Generated on {new Date().toLocaleDateString("en-IN")}
                    </Text>
                </View>
            </Page>
        </Document>
    );
}
