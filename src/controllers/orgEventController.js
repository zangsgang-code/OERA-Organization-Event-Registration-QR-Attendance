/* ==========================================================================
   controllers/orgEventController.js — Officers manage events, advisers review
   Routes: src/routes/org.js  (base path /api/org)
   The rules themselves live in services/eventRules.js.
   ========================================================================== */

import { isoDate } from "../utils/dates.js";
import { text } from "../utils/validators.js";
import { getEvent, orgEvents } from "../db/queries.js";
import {
  validateEventInput, checkNotPast, checkEditable, checkCapacity, statusAfterEdit, reviewDecision, checkDelete,
} from "../services/eventRules.js";
import { ownEvent } from "./organizationController.js";

const advisersOf = (db, orgId) =>
  db.prepare("SELECT full_name, email FROM users WHERE organization_id = ? AND role = 'adviser'").all(orgId);

const studentsOf = (db, eventId) => db.prepare(`
  SELECT u.full_name, u.email FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.event_id = ?`).all(eventId);

// GET /api/org/events?status=pending|approved|rejected
export function listOrgEvents(req, res) {
  let events = orgEvents(req.app.locals.db, req.user.organization.id);
  if (req.query.status) events = events.filter((e) => e.status === req.query.status);
  res.json({ events });
}

// GET /api/org/events/:id
export function getOrgEvent(req, res) {
  res.json({ event: ownEvent(req, req.params.id) });
}

// POST /api/org/events (officer) — new events always start as "pending"
export function createEvent(req, res) {
  const db = req.app.locals.db;
  const v = validateEventInput(req.body);
  checkNotPast(v.date, isoDate(0));

  const id = db.prepare(`
    INSERT INTO events (organization_id, title, description, venue, date, start_time, end_time, capacity, allowed_courses, category, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`)
    .run(req.user.organization.id, v.title, v.description, v.venue, v.date, v.startTime, v.endTime, v.capacity, v.allowedCourses, v.category, req.user.id)
    .lastInsertRowid;
  const created = getEvent(db, id);
  req.app.locals.notify.emit("needsReview", { advisers: advisersOf(db, req.user.organization.id), event: created });
  res.status(201).json({ event: created });
}

// PUT /api/org/events/:id (officer)
export function updateEvent(req, res) {
  const db = req.app.locals.db;
  const event = ownEvent(req, req.params.id);
  checkEditable(event);
  const v = validateEventInput(req.body);
  checkCapacity(event, v.capacity);
  const status = statusAfterEdit(event.status); // fixing a rejected event sends it back

  db.prepare(`
    UPDATE events SET title = ?, description = ?, venue = ?, date = ?, start_time = ?, end_time = ?, capacity = ?,
                      allowed_courses = ?, category = ?, status = ?, review_note = CASE WHEN ? = 'pending' THEN NULL ELSE review_note END,
                      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?`)
    .run(v.title, v.description, v.venue, v.date, v.startTime, v.endTime, v.capacity, v.allowedCourses, v.category, status, status, event.id);
  const updated = getEvent(db, event.id);

  const { notify } = req.app.locals;
  if (event.status === "rejected") {
    notify.emit("needsReview", { advisers: advisersOf(db, req.user.organization.id), event: updated });
  } else if (event.status === "approved" &&
             ["title", "venue", "date", "startTime", "endTime"].some((k) => event[k] !== updated[k])) {
    notify.emit("eventChanged", { students: studentsOf(db, event.id), event: updated });
  }
  res.json({ event: updated });
}

// DELETE /api/org/events/:id (officer) -> 204 No Content
export function deleteEvent(req, res) {
  const db = req.app.locals.db;
  const event = ownEvent(req, req.params.id);
  checkDelete(event); // events with check-ins keep their history
  const students = event.status === "approved" ? studentsOf(db, event.id) : [];
  db.prepare("DELETE FROM events WHERE id = ?").run(event.id);
  req.app.locals.notify.emit("eventDeleted", { students, event });
  res.status(204).end();
}

// POST /api/org/events/:id/review (adviser)  { decision: "approve" | "reject", note }
export function reviewEvent(req, res) {
  const db = req.app.locals.db;
  const event = ownEvent(req, req.params.id);
  const note = text(req.body?.note, 500);
  const newStatus = reviewDecision(event, req.body?.decision, note);

  db.prepare(`
    UPDATE events SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?`).run(newStatus, note || null, req.user.id, event.id);
  const reviewed = getEvent(db, event.id);
  const creator = db.prepare("SELECT u.full_name, u.email FROM events e JOIN users u ON u.id = e.created_by WHERE e.id = ?").get(event.id);
  req.app.locals.notify.emit("reviewed", { creator, event: reviewed, approved: newStatus === "approved" });
  res.json({ event: reviewed });
}
