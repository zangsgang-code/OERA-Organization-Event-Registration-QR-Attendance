/* ==========================================================================
   utils.js — Small helpers shared by the routes
   ========================================================================== */

const crypto = require("crypto");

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

module.exports = { isoDate, timeStatus, makeTicketCode, isEmail, isDate, isTime, text, HttpError };
