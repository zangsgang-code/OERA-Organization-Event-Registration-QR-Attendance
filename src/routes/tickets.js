/* ==========================================================================
   routes/tickets.js — A student's tickets and QR code images
   Base path: /api/tickets
   --------------------------------------------------------------------------
   GET /mine           all my tickets with event info + attendance summary
   GET /:id/qr.png     the QR code image (made with the `qrcode` npm package)
                       Allowed: the ticket owner, or staff of the event's org
   ========================================================================== */

const express = require("express");
const QRCode = require("qrcode");
const { requireRole } = require("../middleware/auth");
const { EVENT_SELECT, toEvent } = require("../queries");
const { HttpError } = require("../utils");

const router = express.Router();

router.get("/mine", requireRole("student"), (req, res) => {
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

  const attended = tickets.filter((t) => t.checkedInAt).length;
  const missed = tickets.filter((t) => !t.checkedInAt && t.event.timeStatus === "ended").length;
  res.json({
    tickets,
    summary: {
      registered: tickets.length,
      attended,
      missed,
      upcoming: tickets.length - attended - missed,
      rate: attended + missed ? Math.round((attended / (attended + missed)) * 100) : null,
    },
  });
});

router.get("/:id/qr.png", requireRole(), async (req, res) => {
  const db = req.app.locals.db;
  const t = db.prepare(`
    SELECT r.code, r.user_id, e.organization_id
    FROM registrations r JOIN events e ON e.id = r.event_id WHERE r.id = ?`).get(Number(req.params.id));
  if (!t) throw new HttpError(404, "Ticket not found.");

  const isOwner = req.user.id === t.user_id;
  const isOrgStaff = req.user.role !== "student" && req.user.organization?.id === t.organization_id;
  if (!isOwner && !isOrgStaff) throw new HttpError(403, "This is not your ticket.");

  const png = await QRCode.toBuffer(t.code, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 4,          // the white "quiet zone" scanners need
    width: Math.min(Number(req.query.size) || 360, 1024),
    color: { dark: "#17191cff", light: "#ffffffff" },
  });
  res.set("Cache-Control", "private, max-age=3600").type("png").send(png);
});

module.exports = router;
