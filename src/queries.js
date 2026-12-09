/* ==========================================================================
   queries.js — Reusable database reads for events and tickets
   Rows from SQLite use snake_case; the browser gets camelCase objects.
   ========================================================================== */

const { timeStatus, parseCourses } = require("./utils");

// Every event query starts from this (adds organization name + live counts)
const EVENT_SELECT = `
  SELECT e.*,
         o.name       AS organization_name,
         rv.full_name AS reviewer_name,
         cb.full_name AS creator_name,
         (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered,
         (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.checked_in_at IS NOT NULL) AS present
  FROM events e
  JOIN organizations o ON o.id = e.organization_id
  LEFT JOIN users rv ON rv.id = e.reviewed_by
  LEFT JOIN users cb ON cb.id = e.created_by`;

function toEvent(row) {
  if (!row) return null;
  const registered = row.registered || 0;
  const present = row.present || 0;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    venue: row.venue,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    capacity: row.capacity,
    allowedCourses: parseCourses(row.allowed_courses), // [] = open to all courses
    organization: { id: row.organization_id, name: row.organization_name },
    status: row.status,                    // pending | approved | rejected
    timeStatus: timeStatus(row),           // upcoming | today | ended
    reviewNote: row.review_note,
    reviewedBy: row.reviewer_name || null,
    reviewedAt: row.reviewed_at,
    createdBy: row.creator_name || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    stats: {
      registered,
      present,
      absent: registered - present,
      slotsLeft: Math.max(0, row.capacity - registered),
      rate: registered ? Math.round((present / registered) * 100) : 0,
    },
  };
}

function getEvent(db, id) {
  return toEvent(db.prepare(`${EVENT_SELECT} WHERE e.id = ?`).get(id));
}

// A registration joined with its student, for reports and check-in results
const REG_SELECT = `
  SELECT r.*, u.full_name, u.email, u.student_no, u.course, u.course_other, u.year_level
  FROM registrations r JOIN users u ON u.id = r.user_id`;

function toAttendee(row) {
  if (!row) return null;
  return {
    id: row.id,
    eventId: row.event_id,
    code: row.code,
    registeredAt: row.registered_at,
    checkedInAt: row.checked_in_at,
    checkInMethod: row.check_in_method,
    student: {
      id: row.user_id,
      fullName: row.full_name,
      email: row.email,
      studentNo: row.student_no,
      course: row.course,
      courseOther: row.course_other || null,
      yearLevel: row.year_level,
    },
  };
}

module.exports = { EVENT_SELECT, toEvent, getEvent, REG_SELECT, toAttendee };
