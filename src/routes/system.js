/* ==========================================================================
   routes/system.js — Small public endpoints
   --------------------------------------------------------------------------
   GET /api/health                 { ok, uptime, mail }  (Render health check)
   GET /js/courses.js              the course list for the browser
   GET /vendor/html5-qrcode.min.js QR scanner library from node_modules
   GET /fonts/*.woff2              Plus Jakarta Sans font from node_modules
   ========================================================================== */

import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { Router } from "express";
import { coursesBrowserScript } from "../utils/courses.js";
import { CATEGORIES } from "../utils/categories.js";

const router = Router();
const scannerLib = fileURLToPath(import.meta.resolve("html5-qrcode/html5-qrcode.min.js"));
const fontDir = path.join(path.dirname(fileURLToPath(import.meta.resolve("@fontsource-variable/plus-jakarta-sans"))), "files");
const coursesJs = coursesBrowserScript(CATEGORIES); // built once at start-up

router.get("/api/health", (req, res) =>
  res.json({ ok: true, uptime: Math.round(process.uptime()), mail: req.app.locals.mailer.provider }));

router.get("/js/courses.js", (req, res) =>
  res.type("js").set("Cache-Control", "public, max-age=300").send(coursesJs));

router.get("/vendor/html5-qrcode.min.js", (req, res) => res.sendFile(scannerLib));

router.use("/fonts", express.static(fontDir, { maxAge: "30d", immutable: true }));

// Browsers ask for /favicon.ico by themselves: send them to the current tab icon.
// (The icon has a new file name, so browsers can't keep showing an old cached one.)
router.get("/favicon.ico", (req, res) => res.redirect(301, "/img/oera-icon.svg"));

export default router;
