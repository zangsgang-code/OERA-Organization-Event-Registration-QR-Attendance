/* ==========================================================================
   controllers/ticketController.js — A student's tickets and their QR codes
   Routes: src/routes/tickets.js  (base path /api/tickets)
   ========================================================================== */

import { HttpError } from "../utils/httpError.js";
import { EVENT_SELECT, toEvent } from "../db/queries.js";
import { attendanceSummary } from "../services/attendance.js";
import { localQr } from "../services/qrService.js";

// GET /api/tickets/mine — all my tickets with event info + attendance summary
export function myTickets(req, res) {
  const db = req.app.locals.db;
  const rows = db.prepare(`
    SELECT r.id AS reg_id, r.code, r.registered_at, r.checked_in_at, r.check_in_method, ev.*
    FROM registrations r
    JOIN (${EVENT_SELECT}) ev ON ev.id = r.event_id
    WHERE r.user_id = ?
    ORDER BY ev.date, ev.start_time`).all(req.user.id);

  const tickets = rows.map((row) => ({
    id: row.reg_id,
    code: row.code,
    registeredAt: row.registered_at,
    checkedInAt: row.checked_in_at,
    checkInMethod: row.check_in_method,
    event: toEvent(row),
  }));
  res.json({ tickets, summary: attendanceSummary(tickets) });
}

// GET /api/tickets/:id/qr.png — the ticket's QR picture.
// Allowed: the ticket owner, or staff of the event's organization.
// Made LOCALLY (qrcode npm package): the code is a secret and never leaves OERA.
export async function ticketQr(req, res) {
  const db = req.app.locals.db;
  const t = db.prepare(`
    SELECT r.code, r.user_id, e.organization_id
    FROM registrations r JOIN events e ON e.id = r.event_id WHERE r.id = ?`).get(Number(req.params.id));
  if (!t) throw new HttpError(404, "Ticket not found.");

  const isOwner = req.user.id === t.user_id;
  const isOrgStaff = req.user.role !== "student" && req.user.organization?.id === t.organization_id;
  if (!isOwner && !isOrgStaff) throw new HttpError(403, "This is not your ticket.");

  const png = await localQr(t.code, req.query.size);
  res.set("Cache-Control", "private, max-age=3600").type("png").send(png);
}
