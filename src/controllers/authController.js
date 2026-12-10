/* ==========================================================================
   controllers/authController.js — Sign up, log in, profile, password
   Routes: src/routes/auth.js  (base path /api/auth)
   Handlers are async because password hashing is async (non-blocking).
   Express 5 sends any thrown error to middleware/errorHandler.js.
   ========================================================================== */

import { HttpError } from "../utils/httpError.js";
import { isEmail, text, validate } from "../utils/validators.js";
import { hashPassword, verifyPassword, passwordProblem } from "../utils/passwords.js";
import { COURSES } from "../utils/courses.js";
import { checkInviteCode, makeResetToken, readResetToken, passwordFingerprint } from "../services/invites.js";
import { appUrl } from "../services/notify.js";
import { getUserRow, publicUser } from "../db/queries.js";
import { homeFor } from "../middleware/auth.js";

export const POSITIONS = ["President", "Vice President", "Secretary", "Treasurer", "Auditor",
                          "Committee Head", "Faculty Adviser", "Member"];

function logIn(req, row, remember = false) {
  req.session.userId = row.id;
  // Changes with the password, so changing it logs out every other device
  req.session.pv = passwordFingerprint(row.password_hash);
  // "Remember me" keeps the cookie for 30 days; otherwise it ends with the browser
  req.sessionOptions.maxAge = remember ? 30 * 24 * 60 * 60 * 1000 : undefined;
}

const pwCheck = (password, email) => ["password", passwordProblem(password, email), passwordProblem(password, email)];

/* --------------------------------------------------------- sign up */

// POST /api/auth/signup/student
export async function signupStudent(req, res) {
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

  const hash = await hashPassword(v.password);
  const id = db.prepare(`
    INSERT INTO users (role, full_name, email, password_hash, student_no, course, course_other, year_level)
    VALUES ('student', ?, ?, ?, ?, ?, ?, ?)`)
    .run(v.fullName, v.email, hash, v.studentNo, v.course,
      v.course === "Other" ? v.courseOther : null, // only kept for "Other"
      v.yearLevel).lastInsertRowid;

  logIn(req, { id, password_hash: hash });
  const user = publicUser(getUserRow(db, id));
  res.status(201).json({ user, redirect: homeFor(user) });
}

/*
  POST /api/auth/signup/staff — officer / adviser sign-up.
  - Joining an EXISTING organization needs that organization's invitation code
    (advisers get the codes on their Dashboard). Without it, anybody could
    make themselves an adviser of any club.
  - Creating a NEW organization is only for advisers, and when the server has
    ORG_SIGNUP_KEY set, that key must be typed in the same code box.
*/
export async function signupStaff(req, res) {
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
      throw new HttpError(403, "This organization already exists. Ask its adviser for the invitation code.",
        { inviteCode: "Enter the invitation code from your adviser." });
    }
    if (!checkInviteCode(inviteSecret, existing.id, v.role, v.inviteCode)) {
      throw new HttpError(403, "That invitation code is not valid for this organization and role.",
        { inviteCode: "Invitation code is not valid for this role." });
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

  const hash = await hashPassword(v.password);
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
}

/* --------------------------------------------------------- log in / out */

// POST /api/auth/login   { email, password, remember }
export async function login(req, res) {
  const { db, lockout } = req.app.locals;
  const email = text(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  const locked = lockout.lockedMinutes(email);
  if (locked) {
    throw new HttpError(429, `Too many wrong passwords. Try again in ${locked} minute${locked === 1 ? "" : "s"}, or reset your password.`);
  }

  const row = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email);
  // Same message for "no such email" and "wrong password" (don't leak which)
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    lockout.fail(email);
    throw new HttpError(401, "Incorrect email or password.");
  }
  lockout.clear(email);
  logIn(req, row, !!req.body.remember);
  const user = publicUser(getUserRow(db, row.id));
  res.json({ user, redirect: homeFor(user) });
}

// POST /api/auth/logout
export function logout(req, res) {
  req.session = null;
  res.json({ ok: true });
}

// GET /api/auth/me   ({ user: null } when logged out)
export const me = (req, res) => res.json({ user: req.user });

/* --------------------------------------------------------- profile */

// PUT /api/auth/me
export function updateProfile(req, res) {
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
    db.prepare("UPDATE users SET full_name = ?, year_level = ? WHERE id = ?").run(fullName, yearLevel, req.user.id);
  } else {
    const position = text(b.position, 50);
    validate([["position", !POSITIONS.includes(position), "Please choose your position."]]);
    db.prepare("UPDATE users SET full_name = ?, position = ? WHERE id = ?").run(fullName, position, req.user.id);
  }
  res.json({ user: publicUser(getUserRow(db, req.user.id)) });
}

// PUT /api/auth/password   { currentPassword, newPassword }
export async function changePassword(req, res) {
  const db = req.app.locals.db;
  const { currentPassword = "", newPassword = "" } = req.body || {};
  const row = db.prepare("SELECT id, password_hash FROM users WHERE id = ?").get(req.user.id);
  const currentOk = await verifyPassword(currentPassword, row.password_hash);
  validate([
    ["currentPassword", !currentOk, "Current password is incorrect."],
    ["newPassword", passwordProblem(String(newPassword), req.user.email), passwordProblem(String(newPassword), req.user.email)],
  ]);
  const hash = await hashPassword(String(newPassword));
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, req.user.id);
  // Keep THIS browser logged in; every other session stops working
  req.session.pv = passwordFingerprint(hash);
  res.json({ ok: true });
}

/* --------------------------------------------------------- forgot / reset */

const FORGOT_REPLY = { ok: true, message: "If that email has an account, a reset link is on its way." };

// POST /api/auth/forgot   { email }
export function forgotPassword(req, res) {
  const { db, inviteSecret, notify } = req.app.locals;
  const email = text(req.body?.email, 120).toLowerCase();
  const user = isEmail(email) && db.prepare("SELECT id, full_name, email, password_hash FROM users WHERE email = ?").get(email);
  if (user) {
    const base = appUrl(req);
    if (!base) {
      console.error("Password reset skipped: set PUBLIC_URL so reset links can be built.");
    } else {
      notify.emit("passwordReset", { user, link: `${base}/reset-password?token=${makeResetToken(inviteSecret, user)}` });
    }
  }
  // Same answer whether or not the account exists
  res.json(FORGOT_REPLY);
}

// POST /api/auth/reset   { token, password }
export async function resetPassword(req, res) {
  const { db, inviteSecret } = req.app.locals;
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const bad = new HttpError(400, "This reset link is invalid or has expired. Please request a new one.");

  const t = readResetToken(inviteSecret, req.body?.token);
  if (!t) throw bad;
  const user = db.prepare("SELECT id, email, password_hash FROM users WHERE id = ?").get(t.uid);
  // The link only works while the password is still the one it was made for
  if (!user || passwordFingerprint(user.password_hash) !== t.pv) throw bad;

  validate([["password", passwordProblem(password, user.email), passwordProblem(password, user.email)]]);
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(await hashPassword(password), user.id);
  req.app.locals.lockout.clear(user.email);
  res.json({ ok: true });
}

// GET /api/auth/organizations  (for the organizer sign-up form)
export function listOrganizations(req, res) {
  const db = req.app.locals.db;
  res.json({ organizations: db.prepare("SELECT id, name FROM organizations ORDER BY name").all() });
}
