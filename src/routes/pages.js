/* ==========================================================================
   routes/pages.js — Which URL shows which HTML page, and who may open it
   --------------------------------------------------------------------------
   The HTML files live in /views (NOT in /public), so the only way to open
   a protected page is through these routes, which check the login first.
   ========================================================================== */

const path = require("path");
const express = require("express");
const { pageGuard, homeFor } = require("../middleware/auth");

const router = express.Router();
const view = (file) => (req, res) => res.sendFile(path.join(__dirname, "..", "..", "views", file));

// Login/sign-up pages: if already logged in, go to your home instead
const guestOnly = (req, res, next) => (req.user ? res.redirect(homeFor(req.user)) : next());

const STUDENT = ["student"];
const STAFF = ["officer", "adviser"];
const studentPage = pageGuard(STUDENT, "/login");
const staffPage = (roles = STAFF) => pageGuard(roles, "/organizer");

// Password reset (students and organizers share these two pages)
router.get("/forgot-password", view("forgot-password.html"));
router.get("/reset-password", view("reset-password.html"));

/* ---------------------------------------------------------- STUDENTS */
router.get("/", view("student/index.html"));                       // public
router.get("/events/:id", view("student/event.html"));             // public
router.get("/login", guestOnly, view("student/login.html"));
router.get("/signup", guestOnly, view("student/signup.html"));
router.get("/my-tickets", studentPage, view("student/my-tickets.html"));
router.get("/profile", studentPage, view("student/profile.html"));

/* ---------------------------------------------- OFFICERS & ADVISERS */
router.get("/organizer", guestOnly, view("organizer/login.html"));
router.get("/organizer/signup", guestOnly, view("organizer/signup.html"));
router.get("/organizer/dashboard", staffPage(), view("organizer/dashboard.html"));
router.get("/organizer/events", staffPage(), view("organizer/events.html"));
router.get("/organizer/approvals", staffPage(["adviser"]), view("organizer/approvals.html"));
router.get("/organizer/checkin", staffPage(["officer"]), view("organizer/checkin.html"));
router.get("/organizer/reports", staffPage(), view("organizer/reports.html"));
router.get("/organizer/students", staffPage(), view("organizer/students.html"));
router.get("/organizer/account", staffPage(), view("organizer/account.html"));

module.exports = router;
