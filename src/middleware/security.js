/* ==========================================================================
   middleware/security.js — CSRF check and per-IP rate limits
   ========================================================================== */

import rateLimit from "express-rate-limit";
import { HttpError } from "../utils/httpError.js";

// Rejects cross-site browser requests that change data (CSRF).
// Browsers always send an Origin header on such requests; it must match this site.
export function sameOriginOnly(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin) {
    let host = null;
    try { host = new URL(origin).host; } catch { /* malformed -> rejected below */ }
    if (host !== req.get("host")) return next(new HttpError(403, "Cross-site request blocked."));
  }
  next();
}

// Per-IP limits (third-party middleware, off during tests)
const limit = (max, message) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: max,
  skip: () => process.env.NODE_ENV === "test",
  message: { error: message },
});
export const loginLimiter = limit(40, "Too many attempts. Please wait a few minutes and try again.");
export const signupLimiter = limit(15, "Too many sign-up attempts. Please wait a few minutes and try again.");
export const forgotLimiter = limit(8, "Too many requests. Please wait a few minutes and try again.");
