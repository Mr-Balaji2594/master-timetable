import { Document, Page, Text, View, StyleSheet, Image } from "@react-pdf/renderer";
import { PDF_FONT_FAMILY, registerPdfFonts } from "../Helpers/pdfFonts";
import { profilePhotoUrl } from "../Helpers/profilePhoto";

registerPdfFonts();

// Professional palette inspired by modern open-source resume templates
const ACCENT = "#0f766e";
const ACCENT_LIGHT = "#ccfbf1";
const ACCENT_DARK = "#134e4a";
const INK = "#0f172a";
const MUTED = "#475569";
const SOFT = "#f1f5f9";
const BORDER = "#cbd5e1";
const WHITE = "#ffffff";

const styles = StyleSheet.create({
    page: {
        fontSize: 9.5,
        fontFamily: PDF_FONT_FAMILY,
        color: INK,
        lineHeight: 1.5,
        backgroundColor: WHITE,
    },

    // ── Header ──────────────────────────────────────────────
    header: {
        backgroundColor: ACCENT_DARK,
        padding: "30 34",
        flexDirection: "row",
        alignItems: "center",
    },
    photoWrap: {
        width: 78,
        height: 78,
        borderRadius: 39,
        borderWidth: 3,
        borderColor: WHITE,
        overflow: "hidden",
        marginRight: 20,
        flexShrink: 0,
    },
    photo: { width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", borderRadius: 39 },
    headerInfo: { flex: 1, minWidth: 0 },
    name: {
        fontSize: 20,
        fontWeight: "bold",
        color: WHITE,
        letterSpacing: 0.4,
        marginBottom: 4,
        lineHeight: 1.15,
    },
    role: { fontSize: 10.5, color: "#99f6e4", marginBottom: 8, lineHeight: 1.3 },
    contactRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
    },
    contactChip: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "rgba(255,255,255,0.12)",
        borderRadius: 10,
        padding: "3 9",
        marginRight: 6,
        marginBottom: 4,
    },
    contactIcon: { fontSize: 8.5, color: "#99f6e4", marginRight: 5 },
    contactText: { fontSize: 8.5, color: "#e2e8f0" },

    // ── Body ────────────────────────────────────────────────
    body: {
        flexDirection: "row",
        padding: "22 30",
    },
    left: { width: "33%", paddingRight: 18 },
    right: { width: "67%", paddingLeft: 6 },

    // ── Section ─────────────────────────────────────────────
    section: { marginBottom: 16 },
    sectionTitle: {
        fontSize: 11,
        fontWeight: "bold",
        color: ACCENT_DARK,
        textTransform: "uppercase",
        letterSpacing: 1.2,
        marginBottom: 8,
        paddingBottom: 4,
        borderBottomWidth: 2,
        borderBottomColor: ACCENT,
    },

    // ── Items ───────────────────────────────────────────────
    item: { marginBottom: 10 },
    itemTitle: {
        fontSize: 10.5,
        fontWeight: "bold",
        color: INK,
        marginBottom: 1,
    },
    itemMeta: {
        fontSize: 9,
        color: MUTED,
        marginBottom: 3,
    },
    itemBody: {
        fontSize: 9.5,
        color: "#334155",
        textAlign: "justify",
        lineHeight: 1.45,
    },

    // ── Sidebar extras ──────────────────────────────────────
    sideLabel: {
        fontSize: 8,
        fontWeight: "bold",
        color: ACCENT_DARK,
        textTransform: "uppercase",
        letterSpacing: 0.8,
        marginTop: 10,
        marginBottom: 3,
    },
    sideValue: {
        fontSize: 9,
        color: INK,
        marginBottom: 6,
        lineHeight: 1.4,
    },
    skillTag: {
        fontSize: 8.5,
        color: ACCENT_DARK,
        backgroundColor: ACCENT_LIGHT,
        borderRadius: 8,
        padding: "3 8",
        marginRight: 4,
        marginBottom: 4,
        borderWidth: 1,
        borderColor: "#99f6e4",
    },
    sideBlock: {
        backgroundColor: SOFT,
        borderRadius: 6,
        padding: "8 10",
        marginBottom: 8,
        borderLeftWidth: 3,
        borderLeftColor: ACCENT,
    },

    // ── Timeline ────────────────────────────────────────────
    timelineItem: {
        flexDirection: "row",
        marginBottom: 12,
    },
    timelineMarker: {
        width: 10,
        alignItems: "center",
        marginRight: 10,
    },
    timelineDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: ACCENT,
        borderWidth: 2,
        borderColor: WHITE,
        marginTop: 3,
    },
    timelineLine: {
        width: 1.5,
        backgroundColor: "#99f6e4",
        flex: 1,
        marginTop: 2,
        marginLeft: 3.25,
    },
    timelineContent: { flex: 1 },

    // ── Footer ──────────────────────────────────────────────
    footer: {
        position: "absolute",
        bottom: 14,
        left: 30,
        right: 30,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        borderTopWidth: 1,
        borderTopColor: BORDER,
        paddingTop: 6,
    },
    footerText: { fontSize: 7.5, color: "#94a3b8" },
    footerAccent: { fontSize: 7.5, color: ACCENT, fontWeight: "bold" },
});

export default function CVTemplate({ profile, institutionName = "Master Timetable" }) {
    const photoUrl =
        profile?.photo_path && typeof window !== "undefined"
            ? `${window.location.origin}${profilePhotoUrl(profile.photo_path)}`
            : null;

    const skills = (profile?.skills || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const hasExperience = Array.isArray(profile?.experience) && profile.experience.length > 0;
    const hasQualifications = Array.isArray(profile?.qualifications) && profile.qualifications.length > 0;
    const hasPublications = Array.isArray(profile?.publications) && profile.publications.length > 0;

    const Section = ({ title, children }) => (
        <View style={styles.section}>
            <Text style={styles.sectionTitle}>{title}</Text>
            {children}
        </View>
    );

    return (
        <Document>
            <Page size="A4" style={styles.page}>
                {/* ── Header ─────────────────────────────── */}
                <View style={styles.header}>
                    {photoUrl && (
                        <View style={styles.photoWrap}>
                            <Image src={photoUrl} style={styles.photo} />
                        </View>
                    )}
                    <View style={styles.headerInfo}>
                        <Text style={styles.name}>{profile?.name || "Staff Member"}</Text>
                        <Text style={styles.role}>
                            {profile?.designation || "Faculty Member"}
                            {profile?.department?.name ? `  •  ${profile.department.name}` : ""}
                        </Text>
                        <View style={styles.contactRow}>
                            {profile?.email && (
                                <View style={styles.contactChip}>
                                    <Text style={styles.contactIcon}>✉</Text>
                                    <Text style={styles.contactText}>{profile.email}</Text>
                                </View>
                            )}
                            {profile?.phone && (
                                <View style={styles.contactChip}>
                                    <Text style={styles.contactIcon}>☎</Text>
                                    <Text style={styles.contactText}>{profile.phone}</Text>
                                </View>
                            )}
                            {profile?.emp_id && (
                                <View style={styles.contactChip}>
                                    <Text style={styles.contactIcon}>#</Text>
                                    <Text style={styles.contactText}>{profile.emp_id}</Text>
                                </View>
                            )}
                            <View style={styles.contactChip}>
                                <Text style={styles.contactIcon}>⌂</Text>
                                <Text style={styles.contactText}>{institutionName}</Text>
                            </View>
                        </View>
                    </View>
                </View>

                {/* ── Body ───────────────────────────────── */}
                <View style={styles.body}>
                    {/* ── Left column ────────────────────── */}
                    <View style={styles.left}>
                        {skills.length > 0 && (
                            <Section title="Skills">
                                <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                                    {skills.map((skill, i) => (
                                        <Text key={i} style={styles.skillTag}>
                                            {skill}
                                        </Text>
                                    ))}
                                </View>
                            </Section>
                        )}

                        {profile?.research_interests && (
                            <Section title="Research Interests">
                                <View style={styles.sideBlock}>
                                    <Text style={styles.itemBody}>{profile.research_interests}</Text>
                                </View>
                            </Section>
                        )}

                        {hasQualifications && (
                            <Section title="Education">
                                {profile.qualifications.map((q, i) => (
                                    <View key={i} style={styles.item}>
                                        <Text style={styles.itemTitle}>{q.degree || "Degree"}</Text>
                                        <Text style={styles.itemMeta}>
                                            {q.institution || "Institution"}
                                            {q.year ? `  •  ${q.year}` : ""}
                                        </Text>
                                    </View>
                                ))}
                            </Section>
                        )}

                        <Section title="Details">
                            {profile?.email && (
                                <>
                                    <Text style={styles.sideLabel}>Email</Text>
                                    <Text style={styles.sideValue}>{profile.email}</Text>
                                </>
                            )}
                            {profile?.phone && (
                                <>
                                    <Text style={styles.sideLabel}>Phone</Text>
                                    <Text style={styles.sideValue}>{profile.phone}</Text>
                                </>
                            )}
                            <Text style={styles.sideLabel}>Employee ID</Text>
                            <Text style={styles.sideValue}>{profile?.emp_id || "—"}</Text>
                            <Text style={styles.sideLabel}>Institution</Text>
                            <Text style={styles.sideValue}>{institutionName}</Text>
                        </Section>
                    </View>

                    {/* ── Right column ───────────────────── */}
                    <View style={styles.right}>
                        {profile?.bio && (
                            <Section title="Professional Summary">
                                <Text style={styles.itemBody}>{profile.bio}</Text>
                            </Section>
                        )}

                        {hasExperience && (
                            <Section title="Professional Experience">
                                {profile.experience.map((e, i) => (
                                    <View key={i} style={styles.timelineItem}>
                                        <View style={styles.timelineMarker}>
                                            <View style={styles.timelineDot} />
                                            {i < profile.experience.length - 1 && (
                                                <View style={styles.timelineLine} />
                                            )}
                                        </View>
                                        <View style={styles.timelineContent}>
                                            <Text style={styles.itemTitle}>{e.title || "Role"}</Text>
                                            <Text style={styles.itemMeta}>
                                                {e.organization || "Organization"}
                                                {e.from || e.to ? `  •  ${e.from || ""} – ${e.to || "Present"}` : ""}
                                            </Text>
                                            {e.description && <Text style={styles.itemBody}>{e.description}</Text>}
                                        </View>
                                    </View>
                                ))}
                            </Section>
                        )}

                        {hasPublications && (
                            <Section title="Publications">
                                {profile.publications.map((p, i) => (
                                    <View key={i} style={styles.item}>
                                        <Text style={styles.itemTitle}>{p.title || "Publication"}</Text>
                                        <Text style={styles.itemMeta}>
                                            {p.journal || "Journal / Conference"}
                                            {p.year ? `  •  ${p.year}` : ""}
                                            {p.url ? `  •  ${p.url}` : ""}
                                        </Text>
                                    </View>
                                ))}
                            </Section>
                        )}

                        <Text style={{ fontSize: 9, color: MUTED, fontStyle: "italic", marginTop: 4 }}>
                            References available upon request.
                        </Text>
                    </View>
                </View>

                {/* ── Footer ─────────────────────────────── */}
                <View style={styles.footer} fixed>
                    <Text style={styles.footerText}>
                        Curriculum Vitae  •  {profile?.name || "Staff"}
                    </Text>
                    <Text style={styles.footerAccent}>{institutionName}</Text>
                    <Text
                        style={styles.footerText}
                        render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
                    />
                </View>
            </Page>
        </Document>
    );
}
