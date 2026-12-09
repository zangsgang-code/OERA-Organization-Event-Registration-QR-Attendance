/* ==========================================================================
   services/csvService.js — Attendance report as a CSV file (Excel/Sheets)
   ========================================================================== */

// One CSV cell. Text that a spreadsheet would run as a formula (=, +, -, @,
// tab, carriage return) gets a leading apostrophe so it stays plain text.
export function csvCell(value) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

// rows: array of arrays -> CSV text (Windows line endings for Excel)
export const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");

const courseLabel = (s) => (s.course === "Other" && s.courseOther ? s.courseOther : s.course);

// The attendance sheet of one event
export function attendanceCsv(event, attendees) {
  const header = ["Name", "Student ID", "Email", "Course", "Year", "Status", "Checked in at", "Method", "Ticket code"];
  const ended = event.timeStatus === "ended";
  const rows = attendees.map((a) => [
    a.student.fullName, a.student.studentNo, a.student.email, courseLabel(a.student), a.student.yearLevel,
    a.checkedInAt ? "Present" : ended ? "No-show" : "Not yet",
    a.checkedInAt || "", a.checkInMethod || "", a.code,
  ]);
  return toCsv([header, ...rows]);
}

// "CSS General Assembly" -> "css-general-assembly-2026-12-09-attendance.csv"
export const csvFileName = (event) =>
  `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${event.date}-attendance.csv`;
