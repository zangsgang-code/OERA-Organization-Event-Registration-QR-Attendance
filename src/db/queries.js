/* ==========================================================================
   db/queries.js — Reusable database reads + row -> JSON mappers
   Rows from SQLite use snake_case; the browser gets camelCase objects.
   ========================================================================== */

import { timeStatus } from "../utils/dates.js";
import { parseCourses } from "../utils/courses.js";
import { eventStats } from "../services/attendance.js";

/* --------------------------------------------------------------- users */

export const USER_SELECT = `
  SELECT u.*, o.name AS organization_name
  FROM users u LEFT JOIN organizations o ON o.id = u.organization_id`;

export const getUserRow = (db, id) => db.prepare(`${USER_SELECT} WHERE u.id = ?`).get(id);

// The safe object sent to the browser (never the password hash!)
export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    fullName: row.full_name,
    email: row.email,
    organization: row.organization_id ? { id: row.organization_id, name: row.organization_name } : null,
    position: row.position,
    studentNo: row.student_no,
    course: row.course,
    courseOther: row.course_other || null, // what they typed when course = "Other"
    yearLevel: row.year_level,
    createdAt: row.created_at,
  };
}

/* -------------------------------------------------------------- events */

// Every event query starts from this (adds organization name + live counts)
export const EVENT_SELECT = `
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

export function toEvent(row) {
  if (!row) return null;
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
    category: row.category || "academic",
    organization: { id: row.organization_id, name: row.organization_name },
    status: row.status,                    // pending | approved | rejected
    timeStatus: timeStatus(row),           // upcoming | today | ended
    reviewNote: row.review_note,
    reviewedBy: row.reviewer_name || null,
    reviewedAt: row.reviewed_at,
    createdBy: row.creator_name || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    stats: eventStats(row.capacity, row.registered || 0, row.present || 0),
  };
}

export const getEvent = (db, id) => toEvent(db.prepare(`${EVENT_SELECT} WHERE e.id = ?`).get(id));

export const orgEvents = (db, orgId) =>
  db.prepare(`${EVENT_SELECT} WHERE e.organization_id = ? ORDER BY e.date, e.start_time`).all(orgId).map(toEvent);

/* -------------------------------------------------------- registrations */

// A registration joined with its student, for reports and check-in results
export const REG_SELECT = `
  SELECT r.*, u.full_name, u.email, u.student_no, u.course, u.course_other, u.year_level
  FROM registrations r JOIN users u ON u.id = r.user_id`;

export function toAttendee(row) {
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

export const getAttendee = (db, regId) => toAttendee(db.prepare(`${REG_SELECT} WHERE r.id = ?`).get(regId));

// The logged-in student's ticket for an event (or null)
export function myTicket(db, user, eventId) {
  if (!user || user.role !== "student") return null;
  const t = db.prepare("SELECT id, code, registered_at, checked_in_at FROM registrations WHERE event_id = ? AND user_id = ?")
    .get(eventId, user.id);
  return t ? { id: t.id, code: t.code, registeredAt: t.registered_at, checkedInAt: t.checked_in_at } : null;
}
