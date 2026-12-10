/* ==========================================================================
   controllers/organizationController.js — Dashboard + invitation codes
   Routes: src/routes/org.js  (base path /api/org, officers and advisers only)
   ========================================================================== */

import { HttpError } from "../utils/httpError.js";
import { REG_SELECT, toAttendee, orgEvents, getEvent } from "../db/queries.js";
import { averageRate, sumStats } from "../services/attendance.js";
import { inviteCode } from "../services/invites.js";

// Load an event and make sure it belongs to the user's organization (else 404)
export function ownEvent(req, id) {
  const event = getEvent(req.app.locals.db, Number(id));
  if (!event || event.organization.id !== req.user.organization.id) throw new HttpError(404, "Event not found.");
  return event;
}

// GET /api/org/dashboard
export function dashboard(req, res) {
  const db = req.app.locals.db;
  const events = orgEvents(db, req.user.organization.id);
  const approved = events.filter((e) => e.status === "approved");

  const recentCheckIns = db.prepare(`${REG_SELECT}
    JOIN events e ON e.id = r.event_id
    WHERE e.organization_id = ? AND r.checked_in_at IS NOT NULL
    ORDER BY r.checked_in_at DESC LIMIT 7`).all(req.user.organization.id)
    .map((row) => ({ ...toAttendee(row), eventTitle: events.find((e) => e.id === row.event_id)?.title }));

  res.json({
    counts: {
      events: events.length,
      approved: approved.length,
      pending: events.filter((e) => e.status === "pending").length,
      rejected: events.filter((e) => e.status === "rejected").length,
      upcoming: approved.filter((e) => e.timeStatus !== "ended").length,
      registrations: sumStats(approved, "registered"),
      checkedIn: sumStats(approved, "present"),
      avgAttendance: averageRate(approved),
      endedEvents: approved.filter((e) => e.timeStatus === "ended").length,
    },
    today: approved.find((e) => e.timeStatus === "today") || null,
    upcoming: approved.filter((e) => e.timeStatus !== "ended").slice(0, 6),
    pending: events.filter((e) => e.status === "pending"),
    recentCheckIns,
  });
}

// GET /api/org/invites (adviser) — codes that let people join this organization.
// Calculated from the server secret with HMAC (nothing stored). To replace
// them all, change the INVITE_SALT environment variable.
export function invites(req, res) {
  const { inviteSecret } = req.app.locals;
  const orgId = req.user.organization.id;
  res.json({
    organization: req.user.organization.name,
    officer: inviteCode(inviteSecret, orgId, "officer"),
    adviser: inviteCode(inviteSecret, orgId, "adviser"),
  });
}
