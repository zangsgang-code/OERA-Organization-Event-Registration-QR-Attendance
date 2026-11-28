/* ==========================================================================
   app.js — Builds the Express app (used by server.js AND by the tests)
   ========================================================================== */

const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cookieSession = require("cookie-session");

const { loadUser } = require("./middleware/auth");
const { HttpError } = require("./utils");

const authRoutes = require("./routes/auth");
const eventRoutes = require("./routes/events");
const ticketRoutes = require("./routes/tickets");
const orgRoutes = require("./routes/org");
const pageRoutes = require("./routes/pages");

function createApp({ db, sessionSecret = process.env.SESSION_SECRET || "dev-only-secret-change-me" } = {}) {
  const app = express();
  const isProd = process.env.NODE_ENV === "production";

  app.set("trust proxy", 1); // Render (and most hosts) sit behind a proxy
  app.locals.db = db;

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
  // eslint-disable-next-line no-unused-vars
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
