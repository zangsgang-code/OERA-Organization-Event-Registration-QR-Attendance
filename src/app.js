/* ==========================================================================
   app.js — Builds the Express app (used by server.js AND by the tests)
   ========================================================================== */

const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cookieSession = require("cookie-session");

const { loadUser } = require("./middleware/auth");
const { HttpError } = require("./utils");
const { createMailer } = require("./mailer");
const notifyModule = require("./notify");
const { createLockout } = require("./lockout");

const authRoutes = require("./routes/auth");
const eventRoutes = require("./routes/events");
const ticketRoutes = require("./routes/tickets");
const orgRoutes = require("./routes/org");
const pageRoutes = require("./routes/pages");

const DEV_SECRET = "dev-only-secret-change-me";

// Rejects cross-site browser requests that change data (CSRF).
// Browsers always send an Origin header on such requests; it must match this site.
function sameOriginOnly(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin) {
    let host = null;
    try { host = new URL(origin).host; } catch { /* malformed -> rejected below */ }
    if (host !== req.get("host")) return next(new HttpError(403, "Cross-site request blocked."));
  }
  next();
}

function createApp({
  db,
  sessionSecret = process.env.SESSION_SECRET || DEV_SECRET,
  orgSignupKey = process.env.ORG_SIGNUP_KEY || "",
  mailer = createMailer(),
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
  app.locals.notify = notifyModule.make(mailer);
  app.locals.lockout = createLockout();

  /* ---------------- security headers ---------------- */
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        "img-src": ["'self'", "data:", "blob:"],          // QR images + scanned files
        "upgrade-insecure-requests": isProd ? [] : null,  // allow plain http on localhost
      },
    },
  }));

  /* ---------------- body + session ---------------- */
  app.use(express.json({ limit: "50kb" }));
  app.use(cookieSession({
    name: "oera.sid",
    keys: [sessionSecret],
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,           // cookies only over https in production
  }));
  app.use(loadUser(db));

  /* ---------------- request log (API only) ---------------- */
  if (process.env.NODE_ENV !== "test") {
    app.use("/api", (req, res, next) => {
      const t = Date.now();
      res.on("finish", () => {
        if (req.path !== "/health") console.log(`${req.method} /api${req.path} ${res.statusCode} ${Date.now() - t}ms`);
      });
      next();
    });
  }
  app.use("/api", sameOriginOnly);

  /* ---------------- static files ---------------- */
  const pub = path.join(__dirname, "..", "public");
  app.use(express.static(pub, { index: false }));
  // QR scanner library, served straight from node_modules
  app.get("/vendor/html5-qrcode.min.js", (req, res) =>
    res.sendFile(require.resolve("html5-qrcode/html5-qrcode.min.js")));

  /* ---------------- API ---------------- */
  app.use("/api/auth", authRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/tickets", ticketRoutes);
  app.use("/api/org", orgRoutes);
  app.get("/api/health", (req, res) => res.json({ ok: true }));
  app.use("/api", (req, res, next) => next(new HttpError(404, "Not found.")));

  /* ---------------- HTML pages ---------------- */
  app.use(pageRoutes);

  /* ---------------- 404 page ---------------- */
  app.use((req, res) => res.status(404).sendFile(path.join(__dirname, "..", "views", "404.html")));

  /* ---------------- errors ---------------- */
  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") err = new HttpError(400, "Invalid JSON.");
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
      error: status >= 500 ? "Something went wrong on the server." : err.message,
      fields: err.fields,
    });
  });

  return app;
}

module.exports = { createApp };
