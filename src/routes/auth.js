/* ==========================================================================
   routes/auth.js — Sign up, log in, log out, profile, password
   Base path: /api/auth
   --------------------------------------------------------------------------
   POST /signup/student      create a student account (+ logs in)
   POST /signup/staff        create an officer or adviser account (+ logs in)
                             joining an organization needs its invite code
   POST /login               { email, password, remember }
   POST /logout
   GET  /me                  { user } (user is null when logged out)
   PUT  /me                  update profile
   PUT  /password            { currentPassword, newPassword }
   POST /forgot              { email }  e-mails a reset link
   POST /reset               { token, password }
   GET  /organizations       list of organizations (for the sign-up form)
   ========================================================================== */

const express = require("express");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const { requireRole, publicUser, homeFor } = require("../middleware/auth");
const { isEmail, text, HttpError, hashPassword, passwordProblem, COURSES } = require("../utils");
const { checkInviteCode, makeResetToken, readResetToken, passwordFingerprint } = require("../invites");
const { appUrl } = require("../notify");

const router = express.Router();

const POSITIONS = ["President", "Vice President", "Secretary", "Treasurer", "Auditor",
                   "Committee Head", "Faculty Adviser", "Member"];

// Per-IP limits (off during tests)
const limit = (max, message) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: max,
  skip: () => process.env.NODE_ENV === "test",
  message: { error: message },
});
const loginLimiter = limit(40, "Too many attempts. Please wait a few minutes and try again.");
const signupLimiter = limit(15, "Too many sign-up attempts. Please wait a few minutes and try again.");
const forgotLimiter = limit(8, "Too many requests. Please wait a few minutes and try again.");

function getUserRow(db, id) {
  return db.prepare(`
    SELECT u.*, o.name AS organization_name
    FROM users u LEFT JOIN organizations o ON o.id = u.organization_id
    WHERE u.id = ?`).get(id);
}

function logIn(req, row, remember = false) {
  req.session.userId = row.id;
  // Changes with the password, so changing it logs out every other device
  req.session.pv = passwordFingerprint(row.password_hash);
  // "Remember me" keeps the cookie for 30 days; otherwise it ends with the browser
  req.sessionOptions.maxAge = remember ? 30 * 24 * 60 * 60 * 1000 : undefined;
}

// Collects field errors, then throws one 400 error with all of them
function validate(checks) {
  const fields = {};
  for (const [field, bad, message] of checks) if (bad) fields[field] = message;
  if (Object.keys(fields).length) throw new HttpError(400, "Please fix the highlighted fields.", fields);
}

const pwCheck = (password, email) => ["password", passwordProblem(password, email), passwordProblem(password, email)];

/* --------------------------------------------------------- sign up */

router.post("/signup/student", signupLimiter, (req, res) => {
  const db = req.app.locals.db;
  const b = req.body || {};
  const v = {
    fullName: text(b.fullName, 100),
    studentNo: text(b.studentNo, 30),
    email: text(b.email, 120).toLowerCase(),
    course: text(b.course, 20),
    courseOther: text(b.courseOther, 80),
    yearLevel: Number(b.yearLevel),
    password: typeof b.password === "string" ? b.password : "",
  };
  validate([
    ["fullName", v.fullName.length < 3, "Please enter your full name."],
    ["studentNo", v.studentNo.length < 4, "Please enter your Student ID."],
    ["email", !isEmail(v.email), "Please enter a valid email."],
    ["course", !COURSES.includes(v.course), "Please choose your course."],
    ["courseOther", v.course === "Other" && v.courseOther.length < 2, "Please specify your course."],
    ["yearLevel", !(v.yearLevel >= 1 && v.yearLevel <= 5), "Please choose your year level."],
    pwCheck(v.password, v.email),
  ]);
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(v.email)) {
    throw new HttpError(409, "An account with this email already exists.", { email: "Email already registered." });
  }
  if (db.prepare("SELECT 1 FROM users WHERE student_no = ?").get(v.studentNo)) {
    throw new HttpError(409, "This Student ID already has an account.", { studentNo: "Student ID already registered." });
  }

  const hash = hashPassword(v.password);
  const id = db.prepare(`
    INSERT INTO users (role, full_name, email, password_hash, student_no, course, course_other, year_level)
    VALUES ('student', ?, ?, ?, ?, ?, ?, ?)`)
    .run(v.fullName, v.email, hash, v.studentNo, v.course,
      v.course === "Other" ? v.courseOther : null, // only kept for "Other"
      v.yearLevel).lastInsertRowid;

  logIn(req, { id, password_hash: hash });
  const user = publicUser(getUserRow(db, id));
  res.status(201).json({ user, redirect: homeFor(user) });
});

/*
  Officer / adviser sign-up.
  - Joining an EXISTING organization needs that organization's invite code
    (advisers get the codes on their Dashboard). Without it, anybody could
    make themselves an adviser of any club.
  - Creating a NEW organization is only for advisers, and when the server has
    ORG_SIGNUP_KEY set, that key must be typed in the same code box.
*/
router.post("/signup/staff", signupLimiter, (req, res) => {
  const db = req.app.locals.db;
  const { inviteSecret, orgSignupKey } = req.app.locals;
  const b = req.body || {};
  const v = {
    role: b.role,
    fullName: text(b.fullName, 100),
    email: text(b.email, 120).toLowerCase(),
    organization: text(b.organization, 100),
    position: text(b.position, 50),
    inviteCode: text(b.inviteCode, 60),
    password: typeof b.password === "string" ? b.password : "",
  };
  validate([
    ["role", !["officer", "adviser"].includes(v.role), "Choose Officer or Adviser."],
    ["fullName", v.fullName.length < 3, "Please enter your full name."],
    ["email", !isEmail(v.email), "Please enter a valid email."],
    ["organization", v.organization.length < 2, "Please enter your organization."],
    ["position", !POSITIONS.includes(v.position), "Please choose your position."],
    pwCheck(v.password, v.email),
  ]);
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(v.email)) {
    throw new HttpError(409, "An account with this email already exists.", { email: "Email already registered." });
  }

  const existing = db.prepare("SELECT id FROM organizations WHERE name = ?").get(v.organization);
  if (existing) {
    if (!v.inviteCode) {
      throw new HttpError(403, "This organization already exists. Ask its adviser for the invite code.",
        { inviteCode: "Enter the invite code from your adviser." });
    }
    if (!checkInviteCode(inviteSecret, existing.id, v.role, v.inviteCode)) {
      throw new HttpError(403, "That invite code is not valid for this organization and role.",
        { inviteCode: "Invite code is not valid for this role." });
    }
  } else {
    if (v.role !== "adviser") {
      throw new HttpError(403, "Only an adviser can register a new organization. Ask your adviser to sign up first.",
        { role: "Only an adviser can start a new organization." });
    }
    if (orgSignupKey && v.inviteCode !== orgSignupKey) {
      throw new HttpError(403, "A registration key is needed to start a new organization.",
        { inviteCode: "Enter the registration key from the OERA administrator." });
    }
  }

  const hash = hashPassword(v.password);
  const create = db.transaction(() => {
    let org = db.prepare("SELECT id FROM organizations WHERE name = ?").get(v.organization);
    if (!org) org = { id: db.prepare("INSERT INTO organizations (name) VALUES (?)").run(v.organization).lastInsertRowid };
    return db.prepare(`
      INSERT INTO users (role, full_name, email, password_hash, organization_id, position)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run(v.role, v.fullName, v.email, hash, org.id, v.position).lastInsertRowid;
  });
  const id = create();

  logIn(req, { id, password_hash: hash });
  const user = publicUser(getUserRow(db, id));
  res.status(201).json({ user, redirect: homeFor(user) });
});

/* --------------------------------------------------------- log in / out */

router.post("/login", loginLimiter, (req, res) => {
  const { db, lockout } = req.app.locals;
  const email = text(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  const locked = lockout.lockedMinutes(email);
  if (locked) {
    throw new HttpError(429, `Too many wrong passwords. Try again in ${locked} minute${locked === 1 ? "" : "s"}, or reset your password.`);
  }

  const row = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email);
  // Same message for "no such email" and "wrong password" (don't leak which)
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    lockout.fail(email);
    throw new HttpError(401, "Incorrect email or password.");
  }
  lockout.clear(email);
  logIn(req, row, !!req.body.remember);
  const user = publicUser(getUserRow(db, row.id));
  res.json({ user, redirect: homeFor(user) });
});

router.post("/logout", (req, res) => {
  req.session = null;
  res.json({ ok: true });
});

router.get("/me", (req, res) => res.json({ user: req.user }));

/* --------------------------------------------------------- profile */

router.put("/me", requireRole(), (req, res) => {
  const db = req.app.locals.db;
  const b = req.body || {};
  const fullName = text(b.fullName, 100);
  validate([["fullName", fullName.length < 3, "Please enter your full name."]]);

  if (req.user.role === "student") {
    // The course is locked after sign-up: some events are only for certain
    // courses, so switching course would let a student skip that rule.
    const yearLevel = Number(b.yearLevel);
    const course = b.course === undefined ? req.user.course : text(b.course, 20);
    validate([
      ["course", course !== req.user.course, "Your course can't be changed here. Ask an officer of your organization if it is wrong."],
      ["yearLevel", !(yearLevel >= 1 && yearLevel <= 5), "Please choose your year level."],
    ]);
    db.prepare("UPDATE users SET full_name = ?, year_level = ? WHERE id = ?")
      .run(fullName, yearLevel, req.user.id);
  } else {
    const position = text(b.position, 50);
    validate([["position", !POSITIONS.includes(position), "Please choose your position."]]);
    db.prepare("UPDATE users SET full_name = ?, position = ? WHERE id = ?").run(fullName, position, req.user.id);
  }
  res.json({ user: publicUser(getUserRow(db, req.user.id)) });
});

router.put("/password", requireRole(), (req, res) => {
  const db = req.app.locals.db;
  const { currentPassword = "", newPassword = "" } = req.body || {};
  const row = db.prepare("SELECT id, password_hash FROM users WHERE id = ?").get(req.user.id);
  validate([
    ["currentPassword", !bcrypt.compareSync(String(currentPassword), row.password_hash), "Current password is incorrect."],
    ["newPassword", passwordProblem(String(newPassword), req.user.email), passwordProblem(String(newPassword), req.user.email)],
  ]);
  const hash = hashPassword(String(newPassword));
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, req.user.id);
  // Keep THIS browser logged in; every other session stops working
  req.session.pv = passwordFingerprint(hash);
  res.json({ ok: true });
});

/* --------------------------------------------------------- forgot / reset */

const FORGOT_REPLY = { ok: true, message: "If that email has an account, a reset link is on its way." };

router.post("/forgot", forgotLimiter, (req, res) => {
  const { db, inviteSecret, notify } = req.app.locals;
  const email = text(req.body?.email, 120).toLowerCase();
  const user = isEmail(email) && db.prepare("SELECT id, full_name, email, password_hash FROM users WHERE email = ?").get(email);
  if (user) {
    const base = appUrl(req);
    if (!base) {
      console.error("Password reset skipped: set PUBLIC_URL so reset links can be built.");
    } else {
      notify.passwordReset(user, `${base}/reset-password?token=${makeResetToken(inviteSecret, user)}`);
    }
  }
  // Same answer whether or not the account exists
  res.json(FORGOT_REPLY);
});

router.post("/reset", forgotLimiter, (req, res) => {
  const { db, inviteSecret } = req.app.locals;
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const bad = new HttpError(400, "This reset link is invalid or has expired. Please request a new one.");

  const t = readResetToken(inviteSecret, req.body?.token);
  if (!t) throw bad;
  const user = db.prepare("SELECT id, email, password_hash FROM users WHERE id = ?").get(t.uid);
  // The link only works while the password is still the one it was made for
  if (!user || passwordFingerprint(user.password_hash) !== t.pv) throw bad;

  validate([["password", passwordProblem(password, user.email), passwordProblem(password, user.email)]]);
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), user.id);
  req.app.locals.lockout.clear(user.email);
  res.json({ ok: true });
});

/* --------------------------------------------------------- organizations */

router.get("/organizations", (req, res) => {
  const db = req.app.locals.db;
  res.json({ organizations: db.prepare("SELECT id, name FROM organizations ORDER BY name").all() });
});

module.exports = router;
module.exports.COURSES = COURSES;
module.exports.POSITIONS = POSITIONS;
