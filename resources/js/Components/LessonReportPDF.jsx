import {
    Document,
    Page,
    Text,
    View,
    StyleSheet,
    Image,
} from "@react-pdf/renderer";
import {
    PDF_FONT_FAMILY,
    fontFor,
    registerPdfFonts,
} from "../Helpers/pdfFonts";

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
const ACCENT = "#4f46e5";

const styles = StyleSheet.create({
    page: {
        padding: "35 30 42 30",
        fontSize: 8,
        fontFamily: "Helvetica",
    },
    border: {
        position: "absolute",
        top: 15,
        left: 15,
        right: 15,
        bottom: 15,
        borderWidth: 1.5,
        borderColor: "#c7d2fe",
        borderRadius: 6,
    },
    heading: {
        width: "88%",
        alignSelf: "center",
        marginBottom: 12,
    },
    headerBar: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        backgroundColor: HEADER_BG2,
        padding: "14 20",
        marginBottom: 16,
        borderRadius: 6,
        borderLeftWidth: 5,
        borderLeftColor: "#f59e0b",
    },
    headerLeft: {},
    headerTitle: {
        fontSize: 16,
        fontWeight: "bold",
        color: "#fff",
        letterSpacing: 0.5,
    },
    headerSub: {
        fontSize: 8,
        color: "#c7d2fe",
        marginTop: 2,
    },
    headerRight: {
        alignItems: "flex-end",
    },
    headerStaff: {
        fontSize: 10,
        fontWeight: "bold",
        color: "#fff",
    },
    headerStaffLabel: {
        fontSize: 7,
        color: "#c7d2fe",
    },
    infoSection: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 16,
        borderBottomWidth: 1,
        borderBottomColor: "#e2e8f0",
        paddingBottom: 10,
    },
    infoItem: {
        flexDirection: "column",
        paddingRight: 6,
    },
    infoLabel: {
        fontSize: 6.5,
        color: "#9ca3af",
        textTransform: "uppercase",
        letterSpacing: 0.5,
        marginBottom: 2,
    },
    infoValue: {
        fontSize: 9,
        fontWeight: "bold",
        color: TEXT_PRIMARY,
    },
    semesterBar: {
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        marginBottom: 8,
        backgroundColor: HEADER_BG,
        padding: "6 12",
        borderRadius: 4,
    },
    semesterText: {
        fontSize: 11,
        fontWeight: "bold",
        color: "#fff",
        letterSpacing: 0.6,
        textAlign: "center",
    },
    table: {
        width: "100%",
        borderStyle: "solid",
        borderWidth: 1,
        borderColor: BORDER_COLOR,
        borderRadius: 4,
        overflow: "hidden",
        marginBottom: 8,
    },
    headerRow: {
        flexDirection: "row",
        backgroundColor: HEADER_BG,
    },
    row: {
        flexDirection: "row",
        borderBottomWidth: 1,
        borderBottomColor: "#e5e7eb",
    },
    altRow: {
        flexDirection: "row",
        backgroundColor: ALT_ROW,
        borderBottomWidth: 1,
        borderBottomColor: "#e5e7eb",
    },
    snoCol: {
        width: "5%",
        padding: "8 4",
        borderRightWidth: 1,
        borderRightColor: BORDER_COLOR,
        fontWeight: "bold",
        textAlign: "center",
        justifyContent: "center",
        fontSize: 9,
        color: TEXT_PRIMARY,
    },
    dataCol: {
        width: "12%",
        padding: "6 4",
        borderRightWidth: 1,
        borderRightColor: BORDER_COLOR,
        justifyContent: "center",
    },
    dayCol: {
        width: "7%",
        padding: "6 4",
        borderRightWidth: 1,
        borderRightColor: BORDER_COLOR,
        fontWeight: "bold",
        textAlign: "center",
        justifyContent: "center",
        fontSize: 8,
        color: TEXT_PRIMARY,
    },
    periodCol: {
        width: "8%",
        padding: "6 4",
        borderRightWidth: 1,
        borderRightColor: BORDER_COLOR,
        textAlign: "center",
        justifyContent: "center",
        fontSize: 8,
        color: TEXT_PRIMARY,
    },
    wideCol: {
        width: "20%",
        padding: "6 4",
        borderRightWidth: 1,
        borderRightColor: BORDER_COLOR,
        justifyContent: "center",
    },
    topicCol: {
        width: "32%",
        padding: "6 4",
        borderRightWidth: 1,
        borderRightColor: BORDER_COLOR,
        justifyContent: "center",
    },
    lastDataCol: {
        width: "4%",
        padding: "6 4",
        justifyContent: "center",
    },
    headerSnoCell: {
        width: "5%",
        padding: "8 4",
        fontWeight: "bold",
        textAlign: "center",
        color: "#fff",
        fontSize: 8,
        borderRightWidth: 1,
        borderRightColor: "#6366f1",
    },
    headerDataCell: {
        width: "12%",
        padding: "8 4",
        fontWeight: "bold",
        textAlign: "center",
        color: "#fff",
        fontSize: 8,
        borderRightWidth: 1,
        borderRightColor: "#6366f1",
    },
    headerDayCell: {
        width: "7%",
        padding: "8 4",
        fontWeight: "bold",
        textAlign: "center",
        color: "#fff",
        fontSize: 8,
        borderRightWidth: 1,
        borderRightColor: "#6366f1",
    },
    headerPeriodCell: {
        width: "8%",
        padding: "8 4",
        fontWeight: "bold",
        textAlign: "center",
        color: "#fff",
        fontSize: 8,
        borderRightWidth: 1,
        borderRightColor: "#6366f1",
    },
    headerWideCell: {
        width: "20%",
        padding: "8 4",
        fontWeight: "bold",
        textAlign: "center",
        color: "#fff",
        fontSize: 8,
        borderRightWidth: 1,
        borderRightColor: "#6366f1",
    },
    headerTopicCell: {
        width: "32%",
        padding: "8 4",
        fontWeight: "bold",
        textAlign: "center",
        color: "#fff",
        fontSize: 8,
        borderRightWidth: 1,
        borderRightColor: "#6366f1",
    },
    headerLastDataCell: {
        width: "4%",
        padding: "8 4",
        fontWeight: "bold",
        textAlign: "center",
        color: "#fff",
        fontSize: 8,
    },
    cellText: {
        fontSize: 7.5,
        color: TEXT_PRIMARY,
    },
    subjectName: {
        fontWeight: "bold",
        fontSize: 7.5,
        color: ACCENT,
    },
    empty: {
        color: "#cbd5e1",
        fontSize: 7,
        textAlign: "center",
        marginTop: 6,
    },
    footer: {
        position: "absolute",
        bottom: 20,
        left: 30,
        right: 30,
        flexDirection: "row",
        justifyContent: "space-between",
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: "#e5e7eb",
        fontSize: 6.5,
        color: "#9ca3af",
    },
    signatureSection: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginTop: 80,
        paddingHorizontal: 10,
    },
    signatureBlock: {
        alignItems: "center",
        width: "24%",
    },
    signatureLine: {
        width: "100%",
        borderTopWidth: 1.5,
        borderTopColor: TEXT_PRIMARY,
        marginBottom: 6,
    },
    signatureLabel: {
        fontSize: 9,
        fontWeight: "bold",
        color: TEXT_PRIMARY,
        textTransform: "uppercase",
        letterSpacing: 1,
    },
    signatureSub: {
        fontSize: 7,
        color: TEXT_SECONDARY,
        marginTop: 2,
    },
    finalSectionTitle: {
        fontSize: 11,
        fontWeight: "bold",
        color: TEXT_PRIMARY,
        textAlign: "center",
        marginBottom: 8,
        letterSpacing: 1,
        textTransform: "uppercase",
    },
    finalTable: {
        width: "100%",
        borderStyle: "solid",
        borderWidth: 1,
        borderColor: BORDER_COLOR,
        borderRadius: 4,
        overflow: "hidden",
        marginBottom: 8,
    },
    finalHeaderRow: {
        flexDirection: "row",
        backgroundColor: HEADER_BG,
    },
    finalSnoHeader: {
        width: "8%",
        padding: "6 4",
        fontWeight: "bold",
        textAlign: "center",
        color: "#fff",
        fontSize: 8,
        borderRightWidth: 1,
        borderRightColor: "#6366f1",
    },
    finalParticularsHeader: {
        width: "72%",
        padding: "6 4",
        fontWeight: "bold",
        textAlign: "center",
        color: "#fff",
        fontSize: 8,
        borderRightWidth: 1,
        borderRightColor: "#6366f1",
    },
    finalValueHeader: {
        width: "20%",
        padding: "6 4",
        fontWeight: "bold",
        textAlign: "center",
        color: "#fff",
        fontSize: 8,
    },
    finalSnoCol: {
        width: "8%",
        padding: "5 4",
        borderRightWidth: 1,
        borderRightColor: BORDER_COLOR,
        textAlign: "center",
        justifyContent: "center",
        fontSize: 8,
        color: TEXT_PRIMARY,
    },
    finalParticularsCol: {
        width: "72%",
        padding: "5 8",
        borderRightWidth: 1,
        borderRightColor: BORDER_COLOR,
        justifyContent: "center",
        fontSize: 8,
        color: TEXT_PRIMARY,
    },
    finalValueCol: {
        width: "20%",
        padding: "5 4",
        justifyContent: "center",
        minHeight: 18,
    },
});

const dayNames = ["", "I", "II", "III", "IV", "V", "VI"];

const finalStatementsFor = (semester = "Odd") => {
    const label = String(semester).toLowerCase() === "even" ? "Even" : "Odd";
    return [
        "Total No of Working Days",
        `No of Days college worked in the ${label} Semester`,
        "No of Hours allotted for the Week",
        `No of hours worked in the ${label.toLowerCase()} semester as per the log book`,
        "No of Substitution classes handled",
        "No of Substitution classes compensated from leave",
        "No of casual leave availed of",
        "Medical leave availed",
        "No of on duty availed",
        "No of leave on loss of pay has been taken",
    ];
};

const academicYearFor = (dateStr) => {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    return m >= 7 ? `${y} - ${y + 1}` : `${y - 1} - ${y}`;
};

const semesterTypeFor = (semester, dateStr) => {
    if (semester) return semester;
    if (!dateStr) return null;
    const m = new Date(dateStr).getMonth() + 1;
    return m >= 7 ? "Odd" : "Even";
};

export default function LessonReportPDF({
    reports,
    employee,
    className,
    subjectName,
    fromDate,
    toDate,
    institutionName = "Master Timetable",
    semester = "Odd",
    finalStatementValues = [],
}) {
    const finalStatements = finalStatementsFor(semester);
    const rows = [...(reports || [])].sort((a, b) =>
        String(a?.plan_date || "").localeCompare(String(b?.plan_date || "")),
    );

    const uniqueEmployees = [
        ...new Map(
            rows
                .map((r) => r.employee)
                .filter(Boolean)
                .map((e) => [e.id, e]),
        ).values(),
    ];
    const empInfo =
        employee || (uniqueEmployees.length === 1 ? uniqueEmployees[0] : null);

    const generatedDate = new Date().toLocaleDateString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });

    const fmt = (d) =>
        d ? d.split("-").reverse().join("/") : d;
    const dateRange =
        fromDate && toDate
            ? `${fmt(fromDate)} – ${fmt(toDate)}`
            : fromDate
              ? `From ${fmt(fromDate)}`
              : toDate
                ? `Until ${fmt(toDate)}`
                : "All dates";

    const semesterTypes = [
        ...new Set(
            rows
                .map((r) => semesterTypeFor(r.semester, r.plan_date))
                .filter(Boolean),
        ),
    ];
    const yearSource =
        fromDate || toDate || rows[0]?.plan_date || rows.at(-1)?.plan_date;
    const academicYear = academicYearFor(yearSource);
    const semesterTitle =
        semesterTypes.length === 1
            ? `${semesterTypes[0]} Semester${academicYear ? ` ${academicYear}` : ""}`
            : semesterTypes.length > 1
              ? `${semesterTypes.join(" / ")} Semesters${academicYear ? ` ${academicYear}` : ""}`
              : academicYear
                ? `Semester ${academicYear}`
                : "Semester";

    const FIRST_PAGE_ROWS = 14;
    const NEXT_PAGE_ROWS = 22;
    const rowPages = [];
    if (rows.length === 0) {
        rowPages.push({ items: [], startIndex: 0 });
    } else {
        rowPages.push({
            items: rows.slice(0, FIRST_PAGE_ROWS),
            startIndex: 0,
        });
        for (let idx = FIRST_PAGE_ROWS; idx < rows.length; idx += NEXT_PAGE_ROWS) {
            rowPages.push({
                items: rows.slice(idx, idx + NEXT_PAGE_ROWS),
                startIndex: idx,
            });
        }
    }

    const renderTableHeader = () => (
        <View style={styles.headerRow}>
            <Text style={styles.headerSnoCell}>S.No</Text>
            <Text style={styles.headerDataCell}>Date</Text>
            <Text style={styles.headerDayCell}>Day</Text>
            <Text style={styles.headerPeriodCell}>Period</Text>
            <Text style={styles.headerDataCell}>Class</Text>
            <Text style={styles.headerWideCell}>Subject</Text>
            <Text style={styles.headerTopicCell}>Topic</Text>
            <Text style={styles.headerLastDataCell}>Unit</Text>
        </View>
    );

    const renderTableRow = (r, globalIdx) => {
        const rowStyle = globalIdx % 2 === 1 ? styles.altRow : styles.row;
        const classLabel = `${r.class?.name || "—"}${
            r.class?.department?.name ? ` - ${r.class.department.name}` : ""
        }${r.class?.year ? ` - ${r.class.year}` : ""}`;
        const subjectLabel = `${r.subject?.name || "—"}${
            r.subject?.code ? ` (${r.subject.code})` : ""
        }`;
        const topicLabel = r.topic || "—";
        const unitLabel = r.unit || "—";

        return (
            <View key={r.id || globalIdx} style={rowStyle} wrap={false}>
                <View style={styles.snoCol}>
                    <Text>{globalIdx + 1}</Text>
                </View>
                <View style={styles.dataCol}>
                    <Text style={styles.cellText}>
                        {r.plan_date
                            ? r.plan_date.split("-").reverse().join("/")
                            : "—"}
                    </Text>
                </View>
                <View style={styles.dayCol}>
                    <Text style={styles.cellText}>
                        {r.day ? dayNames[r.day] || r.day : "—"}
                    </Text>
                </View>
                <View style={styles.periodCol}>
                    <Text style={styles.cellText}>{r.period || "—"}</Text>
                </View>
                <View style={styles.dataCol}>
                    <Text style={[styles.cellText, fontFor(classLabel)]}>
                        {classLabel}
                    </Text>
                </View>
                <View style={styles.wideCol}>
                    <Text style={[styles.subjectName, fontFor(subjectLabel)]}>
                        {subjectLabel}
                    </Text>
                </View>
                <View style={styles.topicCol}>
                    <Text style={[styles.cellText, fontFor(topicLabel)]}>
                        {topicLabel}
                    </Text>
                </View>
                <View style={styles.lastDataCol}>
                    <Text style={[styles.cellText, fontFor(unitLabel)]}>
                        {unitLabel}
                    </Text>
                </View>
            </View>
        );
    };

    const renderFinalSection = () => (
        <>
            <View wrap={false}>
                <Text style={styles.finalSectionTitle}>Final Statements</Text>
                <View style={styles.finalTable} wrap={false}>
                    <View style={styles.finalHeaderRow}>
                        <Text style={styles.finalSnoHeader}>S.No</Text>
                        <Text style={styles.finalParticularsHeader}>
                            Particulars
                        </Text>
                        <Text style={styles.finalValueHeader}> </Text>
                    </View>
                    {finalStatements.map((particular, i) => (
                        <View
                            key={particular}
                            style={i % 2 === 1 ? styles.altRow : styles.row}
                        >
                            <View style={styles.finalSnoCol}>
                                <Text>{i + 1}</Text>
                            </View>
                            <View style={styles.finalParticularsCol}>
                                <Text>{particular}</Text>
                            </View>
                            <View style={styles.finalValueCol}>
                                <Text
                                    style={[
                                        styles.cellText,
                                        {
                                            textAlign: "center",
                                            fontWeight: "bold",
                                        },
                                    ]}
                                >
                                    {finalStatementValues[i] == null
                                        ? ""
                                        : finalStatementValues[i]}
                                </Text>
                            </View>
                        </View>
                    ))}
                </View>
            </View>

            <View style={styles.signatureSection} wrap={false}>
                <View style={styles.signatureBlock}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureLabel}>Staff</Text>
                    <Text style={styles.signatureSub}>Subject Staff</Text>
                </View>
                <View style={styles.signatureBlock}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureLabel}>HOD</Text>
                    <Text style={styles.signatureSub}>Head of Department</Text>
                </View>
                <View style={styles.signatureBlock}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureLabel}>Vice Principal</Text>
                    <Text style={styles.signatureSub}>Vice Principal</Text>
                </View>
                <View style={styles.signatureBlock}>
                    <View style={styles.signatureLine} />
                    <Text style={styles.signatureLabel}>Principal</Text>
                    <Text style={styles.signatureSub}>Principal</Text>
                </View>
            </View>
        </>
    );

    return (
        <Document>
            {rowPages.map((pageChunk, pageIdx) => {
                const isFirst = pageIdx === 0;
                const isLast = pageIdx === rowPages.length - 1;
                return (
                    <Page
                        key={pageIdx}
                        size="A4"
                        orientation="portrait"
                        style={styles.page}
                    >
                        <View style={styles.border} fixed />

                        {isFirst && (
                            <>
                                <Image
                                    src={HEADING_URL}
                                    style={styles.heading}
                                />

                                <View style={styles.headerBar}>
                                    <View style={styles.headerLeft}>
                                        <Text style={styles.headerTitle}>
                                            Lesson Reports
                                        </Text>
                                        <Text style={styles.headerSub}>
                                            {institutionName} – College
                                            Management System
                                        </Text>
                                    </View>
                                    <View style={styles.headerRight}>
                                        <Text
                                            style={[
                                                styles.headerStaff,
                                                fontFor(empInfo?.name),
                                            ]}
                                        >
                                            {empInfo?.name || "All Employees"}
                                        </Text>
                                        <Text style={styles.headerStaffLabel}>
                                            Approved Lesson Plans
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.infoSection}>
                                    <View style={styles.infoItem}>
                                        <Text style={styles.infoLabel}>
                                            Employee
                                        </Text>
                                        <Text
                                            style={[
                                                styles.infoValue,
                                                fontFor(empInfo?.name),
                                            ]}
                                        >
                                            {empInfo?.name || "All Employees"}
                                        </Text>
                                    </View>
                                    <View style={styles.infoItem}>
                                        <Text style={styles.infoLabel}>
                                            Employee ID
                                        </Text>
                                        <Text style={styles.infoValue}>
                                            {empInfo?.emp_id || "—"}
                                        </Text>
                                    </View>
                                    <View style={styles.infoItem}>
                                        <Text style={styles.infoLabel}>
                                            Department
                                        </Text>
                                        <Text
                                            style={[
                                                styles.infoValue,
                                                fontFor(
                                                    empInfo?.department?.name,
                                                ),
                                            ]}
                                        >
                                            {empInfo?.department?.name || "—"}
                                        </Text>
                                    </View>
                                    <View style={styles.infoItem}>
                                        <Text style={styles.infoLabel}>
                                            Designation
                                        </Text>
                                        <Text
                                            style={[
                                                styles.infoValue,
                                                fontFor(empInfo?.designation),
                                            ]}
                                        >
                                            {empInfo?.designation || "—"}
                                        </Text>
                                    </View>
                                    {className && (
                                        <View style={styles.infoItem}>
                                            <Text style={styles.infoLabel}>
                                                Class
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.infoValue,
                                                    fontFor(className),
                                                ]}
                                            >
                                                {className}
                                            </Text>
                                        </View>
                                    )}
                                    {subjectName && (
                                        <View style={styles.infoItem}>
                                            <Text style={styles.infoLabel}>
                                                Subject
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.infoValue,
                                                    fontFor(subjectName),
                                                ]}
                                            >
                                                {subjectName}
                                            </Text>
                                        </View>
                                    )}
                                    <View style={styles.infoItem}>
                                        <Text style={styles.infoLabel}>
                                            Date Range
                                        </Text>
                                        <Text style={styles.infoValue}>
                                            {dateRange}
                                        </Text>
                                    </View>
                                    <View style={styles.infoItem}>
                                        <Text style={styles.infoLabel}>
                                            Entries
                                        </Text>
                                        <Text style={styles.infoValue}>
                                            {rows.length}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.semesterBar}>
                                    <Text style={styles.semesterText}>
                                        {semesterTitle}
                                    </Text>
                                </View>
                            </>
                        )}

                        <View style={styles.table}>
                            {renderTableHeader()}
                            {rows.length === 0 ? (
                                <Text style={styles.empty}>
                                    No lesson reports match the selected
                                    filters.
                                </Text>
                            ) : (
                                pageChunk.items.map((r, i) =>
                                    renderTableRow(
                                        r,
                                        pageChunk.startIndex + i,
                                    ),
                                )
                            )}
                        </View>

                        {isLast && renderFinalSection()}

                        <View style={styles.footer} fixed>
                            <Text>Generated: {generatedDate}</Text>
                            <Text
                                render={({ pageNumber, totalPages }) =>
                                    `Page ${pageNumber} of ${totalPages}`
                                }
                            />
                        </View>
                    </Page>
                );
            })}
        </Document>
    );
}
