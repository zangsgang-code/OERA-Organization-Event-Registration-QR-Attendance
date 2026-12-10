/* ==========================================================================
   controllers/eventController.js — Events for students + registering
   Routes: src/routes/events.js  (base path /api/events)
   ========================================================================== */

import { HttpError } from "../utils/httpError.js";
import { text } from "../utils/validators.js";
import { isoDate } from "../utils/dates.js";
import { makeTicketCode } from "../utils/codes.js";
import { EVENT_SELECT, toEvent, getEvent, myTicket } from "../db/queries.js";
import { checkRegistration, checkCancel } from "../services/registrationRules.js";
import { getPosterQr } from "../services/qrService.js";
import { appUrl } from "../services/notify.js";
import { suggestEvents, similarEvents } from "../services/suggestions.js";

// Approved events from today on; for a student each one says if they registered
function upcomingEvents(db, user) {
  const events = db.prepare(`${EVENT_SELECT}
    WHERE e.status = 'approved' AND e.date >= ?
    ORDER BY e.date, e.start_time`).all(isoDate(0)).map(toEvent);
  if (user?.role === "student") {
    const mine = new Set(db.prepare("SELECT event_id FROM registrations WHERE user_id = ?")
      .all(user.id).map((r) => r.event_id));
    events.forEach((e) => (e.isRegistered = mine.has(e.id)));
  }
  return events;
}

// GET /api/events?q=search&org=organizationId&category=tech — approved events, today or later
export function listEvents(req, res) {
  const db = req.app.locals.db;
  const q = text(req.query.q, 100).toLowerCase();
  const org = Number(req.query.org) || null;
  const category = text(req.query.category, 20);
  const today = isoDate(0);

  let events = upcomingEvents(db, req.user);

  // Array methods with callbacks: filter by organization, category and search words
  if (org) events = events.filter((e) => e.organization.id === org);
  if (category) events = events.filter((e) => e.category === category);
  if (q) events = events.filter((e) =>
    `${e.title} ${e.organization.name} ${e.venue} ${e.description}`.toLowerCase().includes(q));

  const organizations = db.prepare(`
    SELECT DISTINCT o.id, o.name FROM organizations o JOIN events e ON e.organization_id = o.id
    WHERE e.status = 'approved' AND e.date >= ? ORDER BY o.name`).all(today);

  res.json({ events, organizations });
}

// GET /api/events/suggestions?limit=8 — "Suggested for you"
// Students get personal suggestions; visitors and staff get popular events.
export function suggestions(req, res) {
  const db = req.app.locals.db;
  const limit = Math.min(Math.max(Number(req.query.limit) || 8, 1), 20);
  const student = req.user?.role === "student" ? req.user : null;
  let history = [], courseCounts = new Map();

  if (student) {
    // What this student registered for before (any date): organizations + categories
    history = db.prepare(`
      SELECT e.organization_id AS organizationId, e.category FROM registrations r
      JOIN events e ON e.id = r.event_id WHERE r.user_id = ?`).all(student.id);
    // How many students of the same course registered for each event
    courseCounts = new Map(db.prepare(`
      SELECT r.event_id, COUNT(*) AS n FROM registrations r JOIN users u ON u.id = r.user_id
      WHERE u.course = ? AND u.id <> ? GROUP BY r.event_id`).all(student.course, student.id).map((r) => [r.event_id, r.n]));
  }

  const picks = suggestEvents({ events: upcomingEvents(db, req.user), student, history, courseCounts, today: isoDate(0), limit });
  res.json({
    personal: !!student,
    suggestions: picks.map(({ event, reason }) => ({ ...event, reason })),
  });
}

// GET /api/events/:id/similar — "You may also like" on an event page
export function similar(req, res) {
  const event = visibleEvent(req);
  const student = req.user?.role === "student" ? req.user : null;
  const picks = similarEvents(event, upcomingEvents(req.app.locals.db, req.user), { student, limit: 4 });
  res.json({ suggestions: picks.map(({ event: e, reason }) => ({ ...e, reason })) });
}

// Students only see approved events; staff can preview their own org's events
function visibleEvent(req) {
  const event = getEvent(req.app.locals.db, Number(req.params.id));
  const isOwnStaff = req.user && req.user.role !== "student" && event?.organization.id === req.user.organization?.id;
  if (!event || (event.status !== "approved" && !isOwnStaff)) throw new HttpError(404, "Event not found.");
  return event;
}

// GET /api/events/:id — one event (+ my ticket if I'm a registered student)
export function getOne(req, res) {
  const event = visibleEvent(req);
  res.json({ event, ticket: myTicket(req.app.locals.db, req.user, event.id) });
}

// POST /api/events/:id/register — student registers and gets a ticket (QR code)
export function register(req, res) {
  const db = req.app.locals.db;
  const id = Number(req.params.id);

  // A transaction so two students can't take the last slot at the same time
  const ticket = db.transaction(() => {
    const event = getEvent(db, id);
    checkRegistration(event, req.user, !!myTicket(db, req.user, id)); // throws if not allowed
    db.prepare("INSERT INTO registrations (event_id, user_id, code) VALUES (?, ?, ?)")
      .run(id, req.user.id, makeTicketCode());
    return myTicket(db, req.user, id);
  })();

  // Fire-and-forget e-mail: the student gets the answer right away
  const { notify, mailer } = req.app.locals;
  notify.emit("registered", { user: req.user, event: getEvent(db, id), ticket, base: appUrl(req) });
  res.status(201).json({ ticket, email: { sent: mailer.enabled, to: req.user.email } });
}

// DELETE /api/events/:id/register — cancel (only before check-in and before the event ends)
export function cancel(req, res) {
  const db = req.app.locals.db;
  const id = Number(req.params.id);
  const event = getEvent(db, id);
  const ticket = myTicket(db, req.user, id);
  checkCancel(event, ticket);
  db.prepare("DELETE FROM registrations WHERE id = ?").run(ticket.id);
  res.status(204).end();
}

// GET /api/events/:id/poster-qr.png — QR of the event's public link (goQR external API)
export async function posterQr(req, res) {
  const event = visibleEvent(req);
  const base = appUrl(req) || `${req.protocol}://${req.get("host")}`;
  const { png, source } = await getPosterQr(`${base}/events/${event.id}`, req.query.size);
  res.set("X-QR-Source", source);          // goqr | cache | local (fallback)
  res.set("Cache-Control", "public, max-age=3600");
  if (req.query.download) res.attachment(`oera-event-${event.id}-qr.png`);
  res.type("png").send(png);
}
