/* ==========================================================================
   routes/org.js — Everything for officers and advisers
   Base path: /api/org      (always limited to the user's own organization)
   --------------------------------------------------------------------------
   WHO CAN DO WHAT
                                         officer   adviser
   GET    /dashboard                        ✔         ✔
   GET    /events        (?status=...)      ✔         ✔
   POST   /events        create             ✔
   PUT    /events/:id    edit               ✔
   DELETE /events/:id    delete             ✔
   POST   /events/:id/review  approve/reject           ✔
   GET    /events/:id/report                ✔         ✔
   POST   /checkin       scan a QR code     ✔
   POST   /registrations/:id/manual         ✔
   POST   /registrations/:id/undo           ✔
   GET    /students      attendance records ✔         ✔
   GET    /invites       sign-up invite codes           ✔
   ========================================================================== */

const express = require("express");
const { requireRole } = require("../middleware/auth");
const { EVENT_SELECT, toEvent, getEvent, REG_SELECT, toAttendee } = require("../queries");
const { isoDate, isDate, isTime, text, HttpError, COURSES } = require("../utils");
const { inviteCode } = require("../invites");

const router = express.Router();
const STAFF = ["officer", "adviser"];

// Everything here needs an officer or adviser
router.use(requireRole(...STAFF));

// Load an event and make sure it belongs to the user's organization
function ownEvent(req, id) {
  const event = getEvent(req.app.locals.db, Number(id));
  if (!event || event.organization.id !== req.user.organization.id) throw new HttpError(404, "Event not found.");
  return event;
}

const advisersOf = (db, orgId) =>
  db.prepare("SELECT full_name, email FROM users WHERE organization_id = ? AND role = 'adviser'").all(orgId);

const studentsOf = (db, eventId) => db.prepare(`
  SELECT u.full_name, u.email FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.event_id = ?`).all(eventId);

function orgEvents(db, orgId) {
  return db.prepare(`${EVENT_SELECT} WHERE e.organization_id = ? ORDER BY e.date, e.start_time`).all(orgId).map(toEvent);
}

/* =============================================================== DASHBOARD */
router.get("/dashboard", (req, res) => {
  const db = req.app.locals.db;
  const events = orgEvents(db, req.user.organization.id);
  const approved = events.filter((e) => e.status === "approved");
  const ended = approved.filter((e) => e.timeStatus === "ended");
  const sum = (list, key) => list.reduce((n, e) => n + e.stats[key], 0);

  const recent = db.prepare(`${REG_SELECT}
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
      registrations: sum(approved, "registered"),
      checkedIn: sum(approved, "present"),
      avgAttendance: ended.length ? Math.round(ended.reduce((n, e) => n + e.stats.rate, 0) / ended.length) : null,
      endedEvents: ended.length,
    },
    today: approved.find((e) => e.timeStatus === "today") || null,
    upcoming: approved.filter((e) => e.timeStatus !== "ended").slice(0, 6),
    pending: events.filter((e) => e.status === "pending"),
    recentCheckIns: recent,
  });
});

/* =============================================================== EVENTS */
router.get("/events", (req, res) => {
  let events = orgEvents(req.app.locals.db, req.user.organization.id);
  if (req.query.status) events = events.filter((e) => e.status === req.query.status);
  res.json({ events });
});

// Shared by create + edit
function readEventBody(body) {
  const b = body || {};
  const v = {
    title: text(b.title, 120),
    description: text(b.description, 2000),
    venue: text(b.venue, 120),
    date: b.date,
    startTime: b.startTime,
    endTime: b.endTime,
    capacity: Number(b.capacity),
    // Who can register: "all" (default) or "courses" + a list of courses
    audience: b.audience === "courses" ? "courses" : "all",
    courses: Array.isArray(b.courses) ? [...new Set(b.courses.map((c) => text(c, 20)))] : [],
  };
  const fields = {};
  if (v.title.length < 3) fields.title = "Please enter a title (3+ characters).";
  if (v.venue.length < 2) fields.venue = "Please enter a venue.";
  if (!isDate(v.date)) fields.date = "Please choose a valid date.";
  if (!isTime(v.startTime)) fields.startTime = "Please enter a start time.";
  if (!isTime(v.endTime) || (isTime(v.startTime) && v.endTime <= v.startTime)) fields.endTime = "End time must be after the start time.";
  if (!Number.isInteger(v.capacity) || v.capacity < 1 || v.capacity > 10000) fields.capacity = "Capacity must be a whole number from 1 to 10,000.";
  if (v.audience === "courses") {
    if (!v.courses.length) fields.courses = "Pick at least one course, or choose \"Open to all courses\".";
    else if (v.courses.some((c) => !COURSES.includes(c))) fields.courses = "Unknown course selected.";
  }
  if (Object.keys(fields).length) throw new HttpError(400, "Please fix the highlighted fields.", fields);
  // Saved as "BSCS,BSIT" (in the order of the course list), or NULL for everyone
  v.allowedCourses = v.audience === "courses" ? COURSES.filter((c) => v.courses.includes(c)).join(",") : null;
  return v;
}

router.post("/events", requireRole("officer"), (req, res) => {
  const db = req.app.locals.db;
  const v = readEventBody(req.body);
  if (v.date < isoDate(0)) throw new HttpError(400, "The event date can't be in the past.", { date: "Choose today or a future date." });

  // New events always start as "pending" until the adviser approves them
  const id = db.prepare(`
    INSERT INTO events (organization_id, title, description, venue, date, start_time, end_time, capacity, allowed_courses, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`)
    .run(req.user.organization.id, v.title, v.description, v.venue, v.date, v.startTime, v.endTime, v.capacity, v.allowedCourses, req.user.id)
    .lastInsertRowid;
  const created = getEvent(db, id);
  req.app.locals.notify.needsReview(advisersOf(db, req.user.organization.id), created);
  res.status(201).json({ event: created });
});

router.put("/events/:id", requireRole("officer"), (req, res) => {
  const db = req.app.locals.db;
  const event = ownEvent(req, req.params.id);
  if (event.timeStatus === "ended") throw new HttpError(400, "Past events can't be edited.");
  const v = readEventBody(req.body);
  if (v.capacity < event.stats.registered) {
    throw new HttpError(400, `Capacity can't be lower than the ${event.stats.registered} students already registered.`,
      { capacity: `At least ${event.stats.registered}.` });
  }
  // Fixing a rejected event sends it back to the adviser
  const status = event.status === "rejected" ? "pending" : event.status;

  db.prepare(`
    UPDATE events SET title = ?, description = ?, venue = ?, date = ?, start_time = ?, end_time = ?, capacity = ?,
                      allowed_courses = ?, status = ?, review_note = CASE WHEN ? = 'pending' THEN NULL ELSE review_note END,
                      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?`)
    .run(v.title, v.description, v.venue, v.date, v.startTime, v.endTime, v.capacity, v.allowedCourses, status, status, event.id);
  const updated = getEvent(db, event.id);
  const { notify } = req.app.locals;
  if (event.status === "rejected") notify.needsReview(advisersOf(db, req.user.organization.id), updated);
  else if (event.status === "approved" &&
           ["title", "venue", "date", "startTime", "endTime"].some((k) => event[k] !== updated[k])) {
    notify.eventChanged(studentsOf(db, event.id), updated);
  }
  res.json({ event: updated });
});

router.delete("/events/:id", requireRole("officer"), (req, res) => {
  const db = req.app.locals.db;
  const event = ownEvent(req, req.params.id);
  // Keep attendance history safe: events with check-ins can't be deleted
  if (event.stats.present > 0) throw new HttpError(400, "This event already has check-ins, so it can't be deleted.");
  const students = event.status === "approved" ? studentsOf(db, event.id) : [];
  db.prepare("DELETE FROM events WHERE id = ?").run(event.id);
  req.app.locals.notify.eventDeleted(students, event);
  res.json({ ok: true });
});

/* ----------------------------------------------- adviser: approve / reject */
router.post("/events/:id/review", requireRole("adviser"), (req, res) => {
  const db = req.app.locals.db;
  const event = ownEvent(req, req.params.id);
  const decision = req.body?.decision;
  const note = text(req.body?.note, 500);

  if (event.status !== "pending") throw new HttpError(400, "Only events waiting for approval can be reviewed.");
  if (!["approve", "reject"].includes(decision)) throw new HttpError(400, "Decision must be approve or reject.");
  if (decision === "reject" && note.length < 5) {
    throw new HttpError(400, "Please tell the officers why (at least 5 characters).", { note: "Reason is required." });
  }
  if (decision === "approve" && event.timeStatus === "ended") throw new HttpError(400, "This event's date has already passed.");

  db.prepare(`
    UPDATE events SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?`)
    .run(decision === "approve" ? "approved" : "rejected", note || null, req.user.id, event.id);
  const reviewed = getEvent(db, event.id);
  const creator = db.prepare("SELECT u.full_name, u.email FROM events e JOIN users u ON u.id = e.created_by WHERE e.id = ?").get(event.id);
  req.app.locals.notify.reviewed(creator, reviewed, decision === "approve");
  res.json({ event: reviewed });
});

/* =============================================================== REPORT */
router.get("/events/:id/report", (req, res) => {
  const db = req.app.locals.db;
  const event = ownEvent(req, req.params.id);
  const attendees = db.prepare(`${REG_SELECT} WHERE r.event_id = ? ORDER BY u.full_name`).all(event.id).map(toAttendee);
  res.json({ event, attendees });
});

/* =============================================================== CHECK-IN */
/**
 * Body: { eventId, code }
 * Result status:
 *   ok          -> checked in now
 *   duplicate   -> this ticket was already used
 *   wrong-event -> real ticket, but for another event
 *   invalid     -> no ticket with this code (fake or mistyped)
 */
router.post("/checkin", requireRole("officer"), (req, res) => {
  const db = req.app.locals.db;
  const event = ownEvent(req, req.body?.eventId);
  if (event.status !== "approved") throw new HttpError(400, "This event is not approved yet.");

  const code = text(req.body?.code, 40).toUpperCase();
  const reg = db.prepare(`${REG_SELECT} WHERE r.code = ?`).get(code);
  const reply = (status, extra = {}) =>
    res.json({ status, code, stats: getEvent(db, event.id).stats, ...extra });

  if (!reg) return reply("invalid");
  if (reg.event_id !== event.id) {
    const other = db.prepare("SELECT title FROM events WHERE id = ?").get(reg.event_id);
    return reply("wrong-event", { attendee: toAttendee(reg), otherEventTitle: other?.title });
  }

  // Only updates if not checked in yet (safe even if two phones scan at once)
  const changed = db.prepare(`
    UPDATE registrations SET checked_in_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), check_in_method = 'scan', checked_in_by = ?
    WHERE id = ? AND checked_in_at IS NULL`).run(req.user.id, reg.id).changes;

  const fresh = toAttendee(db.prepare(`${REG_SELECT} WHERE r.id = ?`).get(reg.id));
  reply(changed ? "ok" : "duplicate", { attendee: fresh });
});

// Mark present without scanning (e.g. phone battery died) / undo a check-in
function regOfMyOrg(req) {
  const db = req.app.locals.db;
  const row = db.prepare(`${REG_SELECT} WHERE r.id = ?`).get(Number(req.params.id));
  if (!row) throw new HttpError(404, "Registration not found.");
  ownEvent(req, row.event_id);
  return row;
}

router.post("/registrations/:id/manual", requireRole("officer"), (req, res) => {
  const db = req.app.locals.db;
  const row = regOfMyOrg(req);
  if (row.checked_in_at) throw new HttpError(400, "Already checked in.");
  db.prepare(`UPDATE registrations SET checked_in_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), check_in_method = 'manual', checked_in_by = ?
              WHERE id = ?`).run(req.user.id, row.id);
  res.json({ attendee: toAttendee(db.prepare(`${REG_SELECT} WHERE r.id = ?`).get(row.id)) });
});

router.post("/registrations/:id/undo", requireRole("officer"), (req, res) => {
  const db = req.app.locals.db;
  const row = regOfMyOrg(req);
  db.prepare("UPDATE registrations SET checked_in_at = NULL, check_in_method = NULL, checked_in_by = NULL WHERE id = ?").run(row.id);
  res.json({ attendee: toAttendee(db.prepare(`${REG_SELECT} WHERE r.id = ?`).get(row.id)) });
});

/* =============================================================== STUDENTS */
// One row per student across all approved events of the organization
router.get("/students", (req, res) => {
  const db = req.app.locals.db;
  const today = isoDate(0);
  const students = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.student_no, u.course, u.course_other, u.year_level,
           COUNT(*)                                                         AS registered,
           SUM(r.checked_in_at IS NOT NULL)                                 AS attended,
           SUM(r.checked_in_at IS NULL AND e.date < ?)                      AS no_shows,
           SUM(r.checked_in_at IS NULL AND e.date >= ?)                     AS upcoming,
           MAX(r.checked_in_at)                                             AS last_seen
    FROM registrations r
    JOIN events e ON e.id = r.event_id
    JOIN users u  ON u.id = r.user_id
    WHERE e.organization_id = ? AND e.status = 'approved'
    GROUP BY u.id
    ORDER BY u.full_name`).all(today, today, req.user.organization.id)
    .map((s) => {
      const finished = s.attended + s.no_shows;
      return {
        id: s.id, fullName: s.full_name, email: s.email, studentNo: s.student_no,
        course: s.course, courseOther: s.course_other || null, yearLevel: s.year_level,
        registered: s.registered, attended: s.attended, noShows: s.no_shows, upcoming: s.upcoming,
        lastSeen: s.last_seen,
        rate: finished ? Math.round((s.attended / finished) * 100) : null,
      };
    });
  res.json({ students });
});

/* =============================================================== INVITES */
// Codes an adviser hands out so people can join this organization at sign-up.
// They are calculated from the server secret (nothing is stored). To replace
// them all, change the INVITE_SALT environment variable.
router.get("/invites", requireRole("adviser"), (req, res) => {
  const { inviteSecret } = req.app.locals;
  const orgId = req.user.organization.id;
  res.json({
    organization: req.user.organization.name,
    officer: inviteCode(inviteSecret, orgId, "officer"),
    adviser: inviteCode(inviteSecret, orgId, "adviser"),
  });
});

module.exports = router;
