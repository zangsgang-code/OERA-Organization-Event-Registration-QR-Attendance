/* ==========================================================================
   utils/validators.js — Small input checks used by every POST/PUT handler
   ========================================================================== */

import { HttpError } from "./httpError.js";

export const isEmail = (v) => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
export const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export const isTime = (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

// Trimmed string, cut to `max` characters; anything that is not a string -> ""
export const text = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * Collects every failed check, then throws ONE 400 error listing all of them,
 * so a form can highlight every wrong field at once.
 *   validate([["email", !isEmail(email), "Please enter a valid email."], ...])
 */
export function validate(checks) {
  const fields = {};
  for (const [field, bad, message] of checks) {
    if (bad) fields[field] = message;
  }
  if (Object.keys(fields).length) throw new HttpError(400, "Please fix the highlighted fields.", fields);
}
