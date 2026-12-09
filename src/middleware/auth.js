/* ==========================================================================
   middleware/auth.js — Who is logged in, and what are they allowed to do?
   --------------------------------------------------------------------------
   The login is kept in a signed cookie (cookie-session). It only stores the
   user's id; the user is loaded fresh from the database on every request.
   ========================================================================== */

import { HttpError } from "../utils/httpError.js";
import { passwordFingerprint } from "../services/invites.js";
import { USER_SELECT, publicUser } from "../db/queries.js";

// Runs on every request: sets req.user (or null)
export function loadUser(db) {
  const findUser = db.prepare(`${USER_SELECT} WHERE u.id = ?`);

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
export function homeFor(user) {
  if (!user) return "/";
  return user.role === "student" ? "/" : "/organizer/dashboard";
}

/* ---------------------------------------------------------------- API */

// Example: router.post("/events", requireRole("officer"), handler)
// No roles = any logged-in user.  401 = not logged in, 403 = wrong role.
export function requireRole(...roles) {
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
export function pageGuard(roles, loginPath) {
  return (req, res, next) => {
    if (!req.user) {
      return res.redirect(`${loginPath}?next=${encodeURIComponent(req.originalUrl)}`);
    }
    if (!roles.includes(req.user.role)) return res.redirect(homeFor(req.user));
    next();
  };
}

// Login/sign-up pages: if already logged in, go to your home instead
export const guestOnly = (req, res, next) => (req.user ? res.redirect(homeFor(req.user)) : next());
