/* ==========================================================================
   controllers/reportController.js — Attendance and no-show reports
   Routes: src/routes/org.js  (officers and advisers)
   ========================================================================== */

import { isoDate } from "../utils/dates.js";
import { REG_SELECT, toAttendee } from "../db/queries.js";
import { percent } from "../services/attendance.js";
import { attendanceCsv, csvFileName } from "../services/csvService.js";
import { ownEvent } from "./organizationController.js";

const attendeesOf = (db, eventId) =>
  db.prepare(`${REG_SELECT} WHERE r.event_id = ? ORDER BY u.full_name`).all(eventId).map(toAttendee);

// GET /api/org/events/:id/report
export function eventReport(req, res) {
  const event = ownEvent(req, req.params.id);
  res.json({ event, attendees: attendeesOf(req.app.locals.db, event.id) });
}

// GET /api/org/events/:id/report.csv — download for Excel / Google Sheets
export function eventReportCsv(req, res) {
  const event = ownEvent(req, req.params.id);
  const csv = attendanceCsv(event, attendeesOf(req.app.locals.db, event.id));
  res.attachment(csvFileName(event)).type("text/csv").send("﻿" + csv); // BOM so Excel reads UTF-8
}

// GET /api/org/students — one row per student across the organization's approved events
export function students(req, res) {
  const db = req.app.locals.db;
  const today = isoDate(0);
  const rows = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.student_no, u.course, u.course_other, u.year_level,
           COUNT(*)                                      AS registered,
           SUM(r.checked_in_at IS NOT NULL)              AS attended,
           SUM(r.checked_in_at IS NULL AND e.date < ?)   AS no_shows,
           SUM(r.checked_in_at IS NULL AND e.date >= ?)  AS upcoming,
           MAX(r.checked_in_at)                          AS last_seen
    FROM registrations r
    JOIN events e ON e.id = r.event_id
    JOIN users u  ON u.id = r.user_id
    WHERE e.organization_id = ? AND e.status = 'approved'
    GROUP BY u.id
    ORDER BY u.full_name`).all(today, today, req.user.organization.id);

  res.json({
    students: rows.map((s) => ({
      id: s.id, fullName: s.full_name, email: s.email, studentNo: s.student_no,
      course: s.course, courseOther: s.course_other || null, yearLevel: s.year_level,
      registered: s.registered, attended: s.attended, noShows: s.no_shows, upcoming: s.upcoming,
      lastSeen: s.last_seen,
      rate: percent(s.attended, s.attended + s.no_shows),
    })),
  });
}
