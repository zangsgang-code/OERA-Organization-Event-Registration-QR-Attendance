/* ==========================================================================
   controllers/checkinController.js — Scanning tickets at the door
   Routes: src/routes/org.js  (officers only)
   ========================================================================== */

import { HttpError } from "../utils/httpError.js";
import { text } from "../utils/validators.js";
import { REG_SELECT, toAttendee, getEvent, getAttendee } from "../db/queries.js";
import { classifyScan } from "../services/registrationRules.js";
import { ownEvent } from "./organizationController.js";

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

/**
 * POST /api/org/checkin   { eventId, code }
 * Reply status: ok | duplicate | wrong-event | invalid  (always HTTP 200:
 * a fake ticket is a normal answer for the scanner screen, not a server error)
 */
export function checkIn(req, res) {
  const db = req.app.locals.db;
  const event = ownEvent(req, req.body?.eventId);
  if (event.status !== "approved") throw new HttpError(400, "This event is not approved yet.");

  const code = text(req.body?.code, 40).toUpperCase();
  const reg = db.prepare(`${REG_SELECT} WHERE r.code = ?`).get(code);
  const reply = (status, extra = {}) => res.json({ status, code, stats: getEvent(db, event.id).stats, ...extra });

  const result = classifyScan(reg, event.id);
  if (result === "invalid") return reply("invalid");
  if (result === "wrong-event") {
    const other = db.prepare("SELECT title FROM events WHERE id = ?").get(reg.event_id);
    return reply("wrong-event", { attendee: toAttendee(reg), otherEventTitle: other?.title });
  }

  // Only updates if not checked in yet (safe even if two phones scan at once)
  const changed = db.prepare(`
    UPDATE registrations SET checked_in_at = ${NOW}, check_in_method = 'scan', checked_in_by = ?
    WHERE id = ? AND checked_in_at IS NULL`).run(req.user.id, reg.id).changes;

  reply(changed ? "ok" : "duplicate", { attendee: getAttendee(db, reg.id) });
}

// A registration of an event of my organization (else 404)
function regOfMyOrg(req) {
  const row = req.app.locals.db.prepare(`${REG_SELECT} WHERE r.id = ?`).get(Number(req.params.id));
  if (!row) throw new HttpError(404, "Registration not found.");
  ownEvent(req, row.event_id);
  return row;
}

// POST /api/org/registrations/:id/manual — mark present without scanning
export function manualCheckIn(req, res) {
  const db = req.app.locals.db;
  const row = regOfMyOrg(req);
  if (row.checked_in_at) throw new HttpError(400, "Already checked in.");
  db.prepare(`UPDATE registrations SET checked_in_at = ${NOW}, check_in_method = 'manual', checked_in_by = ? WHERE id = ?`)
    .run(req.user.id, row.id);
  res.json({ attendee: getAttendee(db, row.id) });
}

// POST /api/org/registrations/:id/undo — undo a mistaken check-in
export function undoCheckIn(req, res) {
  const db = req.app.locals.db;
  const row = regOfMyOrg(req);
  db.prepare("UPDATE registrations SET checked_in_at = NULL, check_in_method = NULL, checked_in_by = NULL WHERE id = ?").run(row.id);
  res.json({ attendee: getAttendee(db, row.id) });
}
