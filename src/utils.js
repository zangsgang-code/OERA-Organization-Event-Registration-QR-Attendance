/* ==========================================================================
   utils.js — Small helpers shared by the routes
   ========================================================================== */

const crypto = require("crypto");
const bcrypt = require("bcryptjs");

/* ---------------------------------------------------------- passwords */

// bcrypt cost: 12 in real use, 4 in tests so the suite stays fast
const BCRYPT_ROUNDS = process.env.NODE_ENV === "test" ? 4 : 12;
const hashPassword = (pw) => bcrypt.hashSync(pw, BCRYPT_ROUNDS);

// Returns a message when the password is not acceptable, otherwise null.
// bcrypt only reads the first 72 bytes, so longer passwords are refused.
function passwordProblem(pw, email = "") {
  if (typeof pw !== "string" || pw.length < 8) return "Password must be at least 8 characters.";
  if (Buffer.byteLength(pw) > 72) return "Password can be at most 72 characters.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Password needs at least one letter and one number.";
  if (email && pw.toLowerCase() === String(email).toLowerCase()) return "Password can't be the same as your email.";
  return null;
}

/* ----------------------------------------------------------- courses */

// The programs students can pick at sign-up (also used for course-exclusive events).
// The list lives in public/js/courses.js so the browser and the server share it.
const COURSES = require("../public/js/courses.js").CODES;

// "BSCS,BSIT" (database) -> ["BSCS", "BSIT"];  NULL / "" -> [] (= open to all)
const parseCourses = (value) => (value ? String(value).split(",").filter(Boolean) : []);

/* ------------------------------------------------------------- dates */

// Local date as "YYYY-MM-DD" (uses the TZ environment variable), +/- N days
function isoDate(offsetDays = 0, from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "upcoming" | "today" | "ended" (based on the event date)
function timeStatus(event) {
  const today = isoDate(0);
  if (event.date > today) return "upcoming";
  if (event.date < today) return "ended";
  return "today";
}

/* ------------------------------------------------------- ticket codes */

// Random, hard-to-guess ticket code like "OERA-7KXM-P42H".
// Look-alike characters (0/O, 1/I) are left out so codes can be typed by hand.
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeTicketCode() {
  let s = "";
  for (let i = 0; i < 8; i++) s += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  return `OERA-${s.slice(0, 4)}-${s.slice(4)}`;
}

/* -------------------------------------------------------- validation */

const isEmail = (v) => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isTime = (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const text = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Throw this from a route to send a clean 4xx error to the browser
class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields; // optional { fieldName: "message" }
  }
}

module.exports = {
  isoDate, timeStatus, makeTicketCode, isEmail, isDate, isTime, text, HttpError,
  hashPassword, passwordProblem, COURSES, parseCourses,
};
