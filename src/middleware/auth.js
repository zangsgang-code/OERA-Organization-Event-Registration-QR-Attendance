/* ==========================================================================
   middleware/auth.js — Who is logged in, and what are they allowed to do?
   --------------------------------------------------------------------------
   The login is kept in a signed cookie (cookie-session). It only stores the
   user's id; the user is loaded fresh from the database on every request.
   ========================================================================== */

const { HttpError } = require("../utils");
const { passwordFingerprint } = require("../invites");

// Turn a database row into the safe object sent to the browser (no password!)
function publicUser(row) {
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

// Runs on every request: sets req.user (or null)
function loadUser(db) {
  const findUser = db.prepare(`
    SELECT u.*, o.name AS organization_name
    FROM users u LEFT JOIN organizations o ON o.id = u.organization_id
    WHERE u.id = ?`);

  return (req, res, next) => {
    req.user = null;
    const id = req.session && req.session.userId;
    if (id) {
      const row = findUser.get(id);
      // The cookie also carries a fingerprint of the password it was issued for,
      // so changing or resetting the password logs out every other device.
      if (row && req.session.pv === passwordFingerprint(row.password_hash)) req.user = publicUser(row);
      else req.session = null; // account deleted or password changed -> log out
    }
    next();
  };
}

// The page each role lands on after logging in
function homeFor(user) {
  if (!user) return "/";
  return user.role === "student" ? "/" : "/organizer/dashboard";
}

/* ---------------------------------------------------------------- API */

// Example: router.post("/events", requireRole("officer"), handler)
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new HttpError(401, "Please log in first."));
    if (roles.length && !roles.includes(req.user.role)) {
      return next(new HttpError(403, "You don't have permission to do that."));
    }
    next();
  };
}

/* -------------------------------------------------------------- PAGES */

// For HTML pages: not logged in -> login page, wrong role -> their own home
function pageGuard(roles, loginPath) {
  return (req, res, next) => {
    if (!req.user) {
      return res.redirect(`${loginPath}?next=${encodeURIComponent(req.originalUrl)}`);
    }
    if (!roles.includes(req.user.role)) return res.redirect(homeFor(req.user));
    next();
  };
}

module.exports = { loadUser, requireRole, pageGuard, publicUser, homeFor };
