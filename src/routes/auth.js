/* ==========================================================================
   routes/auth.js — Sign up, log in, log out, profile, password
   Base path: /api/auth
   --------------------------------------------------------------------------
   POST /signup/student      create a student account (+ logs in)
   POST /signup/staff        create an officer or adviser account (+ logs in)
   POST /login               { email, password, remember }
   POST /logout
   GET  /me                  { user } (user is null when logged out)
   PUT  /me                  update profile
   PUT  /password            { currentPassword, newPassword }
   GET  /organizations       list of organizations (for the sign-up form)
   ========================================================================== */

const express = require("express");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const { requireRole, publicUser, homeFor } = require("../middleware/auth");
const { isEmail, text, HttpError } = require("../utils");

const router = express.Router();

const COURSES = ["BSCS", "BSIT", "BSIS", "BSEMC", "Other"];
const POSITIONS = ["President", "Vice President", "Secretary", "Treasurer", "Auditor",
                   "Committee Head", "Faculty Adviser", "Member"];

// Max 20 login/sign-up attempts per 15 minutes per IP (off during tests)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skip: () => process.env.NODE_ENV === "test",
  message: { error: "Too many attempts. Please wait a few minutes and try again." },
});

function getUserRow(db, id) {
  return db.prepare(`
    SELECT u.*, o.name AS organization_name
    FROM users u LEFT JOIN organizations o ON o.id = u.organization_id
    WHERE u.id = ?`).get(id);
}

function logIn(req, userId, remember = false) {
  req.session.userId = userId;
  // "Remember me" keeps the cookie for 30 days; otherwise it ends with the browser
  req.sessionOptions.maxAge = remember ? 30 * 24 * 60 * 60 * 1000 : undefined;
}

// Collects field errors, then throws one 400 error with all of them
function validate(checks) {
  const fields = {};
  for (const [field, bad, message] of checks) if (bad) fields[field] = message;
  if (Object.keys(fields).length) throw new HttpError(400, "Please fix the highlighted fields.", fields);
}

/* --------------------------------------------------------- sign up */

router.post("/signup/student", limiter, (req, res) => {
  const db = req.app.locals.db;
  const b = req.body || {};
  const v = {
    fullName: text(b.fullName, 100),
    studentNo: text(b.studentNo, 30),
    email: text(b.email, 120).toLowerCase(),
    course: text(b.course, 20),
    yearLevel: Number(b.yearLevel),
    password: typeof b.password === "string" ? b.password : "",
  };
  validate([
    ["fullName", v.fullName.length < 3, "Please enter your full name."],
    ["studentNo", v.studentNo.length < 4, "Please enter your Student ID."],
    ["email", !isEmail(v.email), "Please enter a valid email."],
    ["course", !COURSES.includes(v.course), "Please choose your course."],
    ["yearLevel", !(v.yearLevel >= 1 && v.yearLevel <= 5), "Please choose your year level."],
    ["password", v.password.length < 8, "Password must be at least 8 characters."],
  ]);
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(v.email)) {
    throw new HttpError(409, "An account with this email already exists.", { email: "Email already registered." });
  }
  if (db.prepare("SELECT 1 FROM users WHERE student_no = ?").get(v.studentNo)) {
    throw new HttpError(409, "This Student ID already has an account.", { studentNo: "Student ID already registered." });
  }

  const id = db.prepare(`
    INSERT INTO users (role, full_name, email, password_hash, student_no, course, year_level)
    VALUES ('student', ?, ?, ?, ?, ?, ?)`)
    .run(v.fullName, v.email, bcrypt.hashSync(v.password, 10), v.studentNo, v.course, v.yearLevel).lastInsertRowid;

  logIn(req, id);
  const user = publicUser(getUserRow(db, id));
  res.status(201).json({ user, redirect: homeFor(user) });
});

router.post("/signup/staff", limiter, (req, res) => {
  const db = req.app.locals.db;
  const b = req.body || {};
  const v = {
    role: b.role,
    fullName: text(b.fullName, 100),
    email: text(b.email, 120).toLowerCase(),
    organization: text(b.organization, 100),
    position: text(b.position, 50),
    password: typeof b.password === "string" ? b.password : "",
  };
  validate([
    ["role", !["officer", "adviser"].includes(v.role), "Choose Officer or Adviser."],
    ["fullName", v.fullName.length < 3, "Please enter your full name."],
    ["email", !isEmail(v.email), "Please enter a valid email."],
    ["organization", v.organization.length < 2, "Please enter your organization."],
    ["position", !POSITIONS.includes(v.position), "Please choose your position."],
    ["password", v.password.length < 8, "Password must be at least 8 characters."],
  ]);
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(v.email)) {
    throw new HttpError(409, "An account with this email already exists.", { email: "Email already registered." });
  }

  const create = db.transaction(() => {
    // Use the existing organization (case-insensitive) or create a new one
    let org = db.prepare("SELECT id FROM organizations WHERE name = ?").get(v.organization);
    if (!org) org = { id: db.prepare("INSERT INTO organizations (name) VALUES (?)").run(v.organization).lastInsertRowid };
    return db.prepare(`
      INSERT INTO users (role, full_name, email, password_hash, organization_id, position)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run(v.role, v.fullName, v.email, bcrypt.hashSync(v.password, 10), org.id, v.position).lastInsertRowid;
  });
  const id = create();

  logIn(req, id);
  const user = publicUser(getUserRow(db, id));
  res.status(201).json({ user, redirect: homeFor(user) });
});

/* --------------------------------------------------------- log in / out */

router.post("/login", limiter, (req, res) => {
  const db = req.app.locals.db;
  const email = text(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const row = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email);

  // Same message for "no such email" and "wrong password" (don't leak which)
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    throw new HttpError(401, "Incorrect email or password.");
  }
  logIn(req, row.id, !!req.body.remember);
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
    const course = text(b.course, 20), yearLevel = Number(b.yearLevel);
    validate([
      ["course", !COURSES.includes(course), "Please choose your course."],
      ["yearLevel", !(yearLevel >= 1 && yearLevel <= 5), "Please choose your year level."],
    ]);
    db.prepare("UPDATE users SET full_name = ?, course = ?, year_level = ? WHERE id = ?")
      .run(fullName, course, yearLevel, req.user.id);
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
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(req.user.id);
  validate([
    ["currentPassword", !bcrypt.compareSync(String(currentPassword), row.password_hash), "Current password is incorrect."],
    ["newPassword", String(newPassword).length < 8, "New password must be at least 8 characters."],
  ]);
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(bcrypt.hashSync(String(newPassword), 10), req.user.id);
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
