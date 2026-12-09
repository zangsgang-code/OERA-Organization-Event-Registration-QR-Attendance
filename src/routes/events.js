/* ==========================================================================
   routes/events.js — Events for students (public) + registering
   Base path: /api/events
   --------------------------------------------------------------------------
   GET    /                 approved events that are today or later
                            ?q=search  &org=organizationId
   GET    /:id              one event (+ my ticket if I'm a registered student)
   POST   /:id/register     student registers -> gets a ticket (QR code)
   DELETE /:id/register     student cancels (only before check-in & event end)
   ========================================================================== */

const express = require("express");
const { requireRole } = require("../middleware/auth");
const { EVENT_SELECT, toEvent, getEvent } = require("../queries");
const { isoDate, makeTicketCode, text, HttpError } = require("../utils");
const { appUrl } = require("../notify");

const router = express.Router();

// The logged-in student's ticket for an event (or null)
function myTicket(db, user, eventId) {
  if (!user || user.role !== "student") return null;
  const t = db.prepare("SELECT id, code, registered_at, checked_in_at FROM registrations WHERE event_id = ? AND user_id = ?")
    .get(eventId, user.id);
  return t ? { id: t.id, code: t.code, registeredAt: t.registered_at, checkedInAt: t.checked_in_at } : null;
}

/* ------------------------------------------------------------- list */
router.get("/", (req, res) => {
  const db = req.app.locals.db;
  const q = text(req.query.q, 100).toLowerCase();
  const org = Number(req.query.org) || null;

  const rows = db.prepare(`${EVENT_SELECT}
    WHERE e.status = 'approved' AND e.date >= ?
    ORDER BY e.date, e.start_time`).all(isoDate(0));

  let events = rows.map(toEvent);
  if (org) events = events.filter((e) => e.organization.id === org);
  if (q) events = events.filter((e) =>
    `${e.title} ${e.organization.name} ${e.venue} ${e.description}`.toLowerCase().includes(q));

  // Mark the events the logged-in student already registered for
  if (req.user?.role === "student") {
    const mine = new Set(db.prepare("SELECT event_id FROM registrations WHERE user_id = ?")
      .all(req.user.id).map((r) => r.event_id));
    events.forEach((e) => (e.isRegistered = mine.has(e.id)));
  }

  const organizations = db.prepare(`
    SELECT DISTINCT o.id, o.name FROM organizations o JOIN events e ON e.organization_id = o.id
    WHERE e.status = 'approved' AND e.date >= ? ORDER BY o.name`).all(isoDate(0));

  res.json({ events, organizations });
});

/* ------------------------------------------------------------- one */
router.get("/:id", (req, res) => {
  const db = req.app.locals.db;
  const event = getEvent(db, Number(req.params.id));
  // Students only see approved events; staff can preview their own org's events
  const isOwnStaff = req.user && req.user.role !== "student" && event?.organization.id === req.user.organization?.id;
  if (!event || (event.status !== "approved" && !isOwnStaff)) throw new HttpError(404, "Event not found.");
  res.json({ event, ticket: myTicket(db, req.user, event.id) });
});

/* ------------------------------------------------------------- register */
router.post("/:id/register", requireRole("student"), (req, res) => {
  const db = req.app.locals.db;
  const id = Number(req.params.id);

  // A transaction so two students can't take the last slot at the same time
  const result = db.transaction(() => {
    const event = getEvent(db, id);
    if (!event || event.status !== "approved") throw new HttpError(404, "Event not found.");
    if (event.timeStatus === "ended") throw new HttpError(400, "Registration is closed — this event has ended.");
    if (myTicket(db, req.user, id)) throw new HttpError(409, "You are already registered for this event.");
    if (event.stats.slotsLeft <= 0) throw new HttpError(400, "Sorry, this event is already full.");
    // Course-exclusive event: only students of the listed courses may register
    const only = event.allowedCourses;
    if (only.length && !only.includes(req.user.course)) {
      throw new HttpError(403, `This event is only for ${only.join(", ")} students.`);
    }

    db.prepare("INSERT INTO registrations (event_id, user_id, code) VALUES (?, ?, ?)")
      .run(id, req.user.id, makeTicketCode());
    return myTicket(db, req.user, id);
  })();

  req.app.locals.notify.registered(req.user, getEvent(db, id), appUrl(req));
  res.status(201).json({ ticket: result });
});

/* ------------------------------------------------------------- cancel */
router.delete("/:id/register", requireRole("student"), (req, res) => {
  const db = req.app.locals.db;
  const id = Number(req.params.id);
  const event = getEvent(db, id);
  const ticket = myTicket(db, req.user, id);
  if (!event || !ticket) throw new HttpError(404, "You are not registered for this event.");
  if (ticket.checkedInAt) throw new HttpError(400, "You already checked in, so this can't be cancelled.");
  if (event.timeStatus === "ended") throw new HttpError(400, "This event has already ended.");

  db.prepare("DELETE FROM registrations WHERE id = ?").run(ticket.id);
  res.json({ ok: true });
});

module.exports = router;
