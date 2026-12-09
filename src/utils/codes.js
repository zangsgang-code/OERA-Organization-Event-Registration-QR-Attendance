/* ==========================================================================
   utils/codes.js — Ticket codes (built-in `crypto` module)
   ========================================================================== */

import crypto from "node:crypto";

// Look-alike characters (0/O, 1/I) are left out so codes can be typed by hand
export const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Random, hard-to-guess ticket code like "OERA-7KXM-P42H"
export function makeTicketCode() {
  let s = "";
  for (let i = 0; i < 8; i++) s += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  return `OERA-${s.slice(0, 4)}-${s.slice(4)}`;
}

export const isTicketCode = (v) => /^OERA-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(String(v));
