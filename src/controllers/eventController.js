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

// GET /api/events?q=search&org=organizationId — approved events, today or later
export function listEvents(req, res) {
  const db = req.app.locals.db;
  const q = text(req.query.q, 100).toLowerCase();
  const org = Number(req.query.org) || null;
  const today = isoDate(0);

  let events = db.prepare(`${EVENT_SELECT}
    WHERE e.status = 'approved' AND e.date >= ?
    ORDER BY e.date, e.start_time`).all(today).map(toEvent);

  // Array methods with callbacks: filter by organization and search words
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
    WHERE e.status = 'approved' AND e.date >= ? ORDER BY o.name`).all(today);

  res.json({ events, organizations });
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
  req.app.locals.notify.emit("registered", { user: req.user, event: getEvent(db, id), base: appUrl(req) });
  res.status(201).json({ ticket });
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
