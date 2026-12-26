const DAY_NAMES = ["", "I", "II", "III", "IV", "V", "VI"];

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

const escapeHtml = (val) =>
    String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const fmtDate = (d) => (d ? String(d).split("-").reverse().join("/") : d);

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

export function buildLessonReportPrintHtml({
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

    const dateRange =
        fromDate && toDate
            ? `${fmtDate(fromDate)} – ${fmtDate(toDate)}`
            : fromDate
              ? `From ${fmtDate(fromDate)}`
              : toDate
                ? `Until ${fmtDate(toDate)}`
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

    const headingUrl = `${window.location.origin}/images/heading.png`;

    const tableRowsHtml =
        rows.length === 0
            ? `<tr><td colspan="8" class="empty">No lesson reports match the selected filters.</td></tr>`
            : rows
                  .map((r, i) => {
                      const classLabel = `${r.class?.name || "—"}${
                          r.class?.department?.name
                              ? ` - ${r.class.department.name}`
                              : ""
                      }${r.class?.year ? ` - ${r.class.year}` : ""}`;
                      const subjectLabel = `${r.subject?.name || "—"}${
                          r.subject?.code ? ` (${r.subject.code})` : ""
                      }`;
                      return `
                        <tr class="${i % 2 === 1 ? "alt" : ""}">
                            <td class="center bold">${i + 1}</td>
                            <td>${escapeHtml(r.plan_date ? fmtDate(r.plan_date) : "—")}</td>
                            <td class="center bold">${escapeHtml(r.day ? DAY_NAMES[r.day] || r.day : "—")}</td>
                            <td class="center">${escapeHtml(r.period || "—")}</td>
                            <td>${escapeHtml(classLabel)}</td>
                            <td class="subject">${escapeHtml(subjectLabel)}</td>
                            <td>${escapeHtml(r.topic || "—")}</td>
                            <td class="center">${escapeHtml(r.unit || "—")}</td>
                        </tr>`;
                  })
                  .join("");

    const finalRowsHtml = finalStatementsFor(semester).map(
        (particular, i) => `
            <tr class="${i % 2 === 1 ? "alt" : ""}">
                <td class="center">${i + 1}</td>
                <td>${escapeHtml(particular)}</td>
                <td class="center bold">${
                    finalStatementValues[i] == null
                        ? ""
                        : escapeHtml(finalStatementValues[i])
                }</td>
            </tr>`,
    ).join("");

    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Lesson Reports</title>
<style>
    @page {
        size: A4 portrait;
        margin: 12mm 10mm;
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
        margin: 0;
        font-family: Arial, Helvetica, sans-serif;
        font-size: 10px;
        color: #111827;
    }
    .heading-img {
        display: block;
        width: 88%;
        margin: 0 auto 10px auto;
    }
    .header-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        background: #1e1b4b;
        color: #fff;
        padding: 12px 16px;
        margin-bottom: 12px;
        border-radius: 6px;
        border-left: 5px solid #f59e0b;
    }
    .header-title { font-size: 18px; font-weight: bold; letter-spacing: 0.4px; }
    .header-sub { font-size: 9px; color: #c7d2fe; margin-top: 2px; }
    .header-right { text-align: right; }
    .header-staff { font-size: 11px; font-weight: bold; }
    .header-staff-label { font-size: 8px; color: #c7d2fe; }
    .info-section {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 12px;
        padding-bottom: 8px;
        border-bottom: 1px solid #e2e8f0;
    }
    .info-item { display: flex; flex-direction: column; }
    .info-label { font-size: 8px; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px; }
    .info-value { font-size: 10px; font-weight: bold; color: #111827; }
    .semester-bar {
        background: #4f46e5;
        color: #fff;
        text-align: center;
        font-size: 12px;
        font-weight: bold;
        padding: 6px 10px;
        border-radius: 4px;
        margin-bottom: 8px;
    }
    table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 12px;
        border: 1px solid #c7d2fe;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th {
        background: #4f46e5;
        color: #fff;
        font-size: 9px;
        font-weight: bold;
        padding: 7px 4px;
        border-right: 1px solid #6366f1;
        text-align: center;
    }
    th:last-child { border-right: none; }
    td {
        font-size: 9px;
        padding: 6px 5px;
        border-bottom: 1px solid #e5e7eb;
        border-right: 1px solid #c7d2fe;
        vertical-align: middle;
    }
    td:last-child { border-right: none; }
    tr.alt td { background: #eef2ff; }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .subject { font-weight: bold; color: #4f46e5; }
    .empty { text-align: center; color: #94a3b8; padding: 12px; }
    .final-wrap { break-inside: avoid; page-break-inside: avoid; margin-top: 8px; }
    .final-title {
        font-size: 12px;
        font-weight: bold;
        text-align: center;
        text-transform: uppercase;
        letter-spacing: 1px;
        margin: 8px 0;
    }
    .signatures {
        display: flex;
        justify-content: space-between;
        margin-top: 64px;
        padding: 0 8px;
        break-inside: avoid;
        page-break-inside: avoid;
    }
    .sig-block { width: 23%; text-align: center; }
    .sig-line { border-top: 1.5px solid #111827; margin-bottom: 5px; }
    .sig-label { font-size: 10px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.8px; }
    .sig-sub { font-size: 8px; color: #6b7280; margin-top: 2px; }
    .footer {
        margin-top: 14px;
        padding-top: 8px;
        border-top: 1px solid #e5e7eb;
        font-size: 8px;
        color: #9ca3af;
        display: flex;
        justify-content: space-between;
    }
</style>
</head>
<body>
    <img class="heading-img" src="${escapeHtml(headingUrl)}" alt="" />
    <div class="header-bar">
        <div>
            <div class="header-title">Lesson Reports</div>
            <div class="header-sub">${escapeHtml(institutionName)} – College Management System</div>
        </div>
        <div class="header-right">
            <div class="header-staff">${escapeHtml(empInfo?.name || "All Employees")}</div>
            <div class="header-staff-label">Approved Lesson Plans</div>
        </div>
    </div>
    <div class="info-section">
        <div class="info-item"><span class="info-label">Employee</span><span class="info-value">${escapeHtml(empInfo?.name || "All Employees")}</span></div>
        <div class="info-item"><span class="info-label">Employee ID</span><span class="info-value">${escapeHtml(empInfo?.emp_id || "—")}</span></div>
        <div class="info-item"><span class="info-label">Department</span><span class="info-value">${escapeHtml(empInfo?.department?.name || "—")}</span></div>
        <div class="info-item"><span class="info-label">Designation</span><span class="info-value">${escapeHtml(empInfo?.designation || "—")}</span></div>
        ${className ? `<div class="info-item"><span class="info-label">Class</span><span class="info-value">${escapeHtml(className)}</span></div>` : ""}
        ${subjectName ? `<div class="info-item"><span class="info-label">Subject</span><span class="info-value">${escapeHtml(subjectName)}</span></div>` : ""}
        <div class="info-item"><span class="info-label">Date Range</span><span class="info-value">${escapeHtml(dateRange)}</span></div>
        <div class="info-item"><span class="info-label">Entries</span><span class="info-value">${rows.length}</span></div>
    </div>
    <div class="semester-bar">${escapeHtml(semesterTitle)}</div>
    <table>
        <thead>
            <tr>
                <th style="width:5%">S.No</th>
                <th style="width:11%">Date</th>
                <th style="width:6%">Day</th>
                <th style="width:7%">Period</th>
                <th style="width:13%">Class</th>
                <th style="width:20%">Subject</th>
                <th style="width:33%">Topic</th>
                <th style="width:5%">Unit</th>
            </tr>
        </thead>
        <tbody>${tableRowsHtml}</tbody>
    </table>
    <div class="final-wrap">
        <div class="final-title">Final Statements</div>
        <table>
            <thead>
                <tr>
                    <th style="width:8%">S.No</th>
                    <th style="width:72%">Particulars</th>
                    <th style="width:20%"> </th>
                </tr>
            </thead>
            <tbody>${finalRowsHtml}</tbody>
        </table>
    </div>
    <div class="signatures">
        <div class="sig-block"><div class="sig-line"></div><div class="sig-label">Staff</div><div class="sig-sub">Subject Staff</div></div>
        <div class="sig-block"><div class="sig-line"></div><div class="sig-label">HOD</div><div class="sig-sub">Head of Department</div></div>
        <div class="sig-block"><div class="sig-line"></div><div class="sig-label">Vice Principal</div><div class="sig-sub">Vice Principal</div></div>
        <div class="sig-block"><div class="sig-line"></div><div class="sig-label">Principal</div><div class="sig-sub">Principal</div></div>
    </div>
    <div class="footer">
        <span>Generated: ${escapeHtml(generatedDate)}</span>
    </div>
</body>
</html>`;
}

export function printLessonReport(props) {
    const html = buildLessonReportPrintHtml(props);
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.style.visibility = "hidden";

    let printed = false;
    const cleanup = () => {
        setTimeout(() => iframe.remove(), 1000);
    };

    const triggerPrint = () => {
        if (printed) return;
        printed = true;
        try {
            const win = iframe.contentWindow;
            if (!win) return;
            win.onafterprint = cleanup;
            win.focus();
            win.print();
        } finally {
            setTimeout(cleanup, 60000);
        }
    };

    iframe.onload = () => {
        const img = iframe.contentDocument?.querySelector("img");
        if (img && !img.complete) {
            const fallback = setTimeout(triggerPrint, 1500);
            img.onload = () => {
                clearTimeout(fallback);
                triggerPrint();
            };
            img.onerror = () => {
                clearTimeout(fallback);
                triggerPrint();
            };
        } else {
            triggerPrint();
        }
    };

    document.body.appendChild(iframe);
    iframe.srcdoc = html;
}
