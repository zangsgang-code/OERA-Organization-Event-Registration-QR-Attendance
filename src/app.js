/* ==========================================================================
   app.js — Builds the Express app (used by src/server.js AND by the tests)
   --------------------------------------------------------------------------
   Request-response cycle, in order:
     helmet (3rd-party security headers) -> express.json (built-in body parser)
     -> cookie-session (login cookie) -> loadUser (custom) -> requestLogger
     (custom) -> sameOriginOnly (custom CSRF check) -> static files -> routes
     -> 404 -> errorHandler (error-handling middleware, always last)
   ========================================================================== */

import path from "node:path";
import express from "express";
import helmet from "helmet";
import cookieSession from "cookie-session";

import { loadUser } from "./middleware/auth.js";
import { requestLogger } from "./middleware/logger.js";
import { sameOriginOnly } from "./middleware/security.js";
import { apiNotFound, pageNotFound, errorHandler } from "./middleware/errorHandler.js";
import { createMailer } from "./services/mailer.js";
import { createNotifier } from "./services/notify.js";
import { createLockout } from "./services/lockout.js";

import systemRoutes from "./routes/system.js";
import authRoutes from "./routes/auth.js";
import eventRoutes from "./routes/events.js";
import ticketRoutes from "./routes/tickets.js";
import orgRoutes from "./routes/org.js";
import pageRoutes from "./routes/pages.js";

const ROOT = path.join(import.meta.dirname, "..");
const DEV_SECRET = "dev-only-secret-change-me";

export function createApp({
  db,
  sessionSecret = process.env.SESSION_SECRET || DEV_SECRET,
  orgSignupKey = process.env.ORG_SIGNUP_KEY || "",
  mailer = createMailer(),
  logRequests = process.env.NODE_ENV !== "test",
} = {}) {
  const app = express();
  const isProd = process.env.NODE_ENV === "production";

  // A public site must never run with the well-known development secret:
  // anyone could forge a login cookie with it.
  if (isProd && sessionSecret === DEV_SECRET) {
    throw new Error("SESSION_SECRET is not set. Set a long random value in the environment before starting in production.");
  }

  app.set("trust proxy", 1); // Render (and most hosts) sit behind a proxy
  app.locals.db = db;
  app.locals.inviteSecret = `${sessionSecret}|${process.env.INVITE_SALT || ""}`; // invite codes + reset links
  app.locals.orgSignupKey = orgSignupKey;
  app.locals.mailer = mailer;
  app.locals.notify = createNotifier(mailer);
  app.locals.lockout = createLockout();

  /* ---------------- security headers (third-party: helmet) ---------------- */
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        "img-src": ["'self'", "data:", "blob:"],          // QR images + scanned files
        "upgrade-insecure-requests": isProd ? [] : null,  // allow plain http on localhost
      },
    },
  }));

  /* ---------------- body + session (built-in + third-party) --------------- */
  app.use(express.json({ limit: "50kb" }));
  app.use(cookieSession({
    name: "oera.sid",
    keys: [sessionSecret],
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,           // cookies only over https in production
  }));
  app.use(loadUser(db));

  /* ---------------- custom middleware ---------------- */
  if (logRequests) app.use("/api", requestLogger());
  app.use("/api", sameOriginOnly);

  /* ---------------- static files + small system routes ---------------- */
  app.use(systemRoutes);
  app.use(express.static(path.join(ROOT, "public"), { index: false }));

  /* ---------------- REST API ---------------- */
  app.use("/api/auth", authRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/tickets", ticketRoutes);
  app.use("/api/org", orgRoutes);
  app.use("/api", apiNotFound);

  /* ---------------- HTML pages ---------------- */
  app.use(pageRoutes);
  app.use(pageNotFound);

  /* ---------------- errors (must be last) ---------------- */
  app.use(errorHandler);

  return app;
}
