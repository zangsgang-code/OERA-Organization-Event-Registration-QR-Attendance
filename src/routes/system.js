/* ==========================================================================
   routes/system.js — Small public endpoints
   --------------------------------------------------------------------------
   GET /api/health                 { ok, uptime, mail }  (Render health check)
   GET /js/courses.js              the course list for the browser
   GET /vendor/html5-qrcode.min.js QR scanner library from node_modules
   ========================================================================== */

import { fileURLToPath } from "node:url";
import { Router } from "express";
import { coursesBrowserScript } from "../utils/courses.js";

const router = Router();
const scannerLib = fileURLToPath(import.meta.resolve("html5-qrcode/html5-qrcode.min.js"));
const coursesJs = coursesBrowserScript(); // built once at start-up

router.get("/api/health", (req, res) =>
  res.json({ ok: true, uptime: Math.round(process.uptime()), mail: req.app.locals.mailer.provider }));

router.get("/js/courses.js", (req, res) =>
  res.type("js").set("Cache-Control", "public, max-age=300").send(coursesJs));

router.get("/vendor/html5-qrcode.min.js", (req, res) => res.sendFile(scannerLib));

export default router;
