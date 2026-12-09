/* ==========================================================================
   routes/org.js — Base path /api/org  (officers and advisers, own organization only)
   --------------------------------------------------------------------------
                                              officer  adviser
   GET    /dashboard                             ✔        ✔
   GET    /events            ?status=            ✔        ✔
   GET    /events/:id                            ✔        ✔
   POST   /events            create  -> 201      ✔
   PUT    /events/:id        edit                ✔
   DELETE /events/:id        delete  -> 204      ✔
   POST   /events/:id/review approve / reject             ✔
   GET    /events/:id/report                     ✔        ✔
   GET    /events/:id/report.csv                 ✔        ✔
   POST   /checkin           scan a QR code      ✔
   POST   /registrations/:id/manual              ✔
   POST   /registrations/:id/undo                ✔
   GET    /students          attendance records  ✔        ✔
   GET    /invites           sign-up codes                ✔
   GET    /holidays          ?date= or ?year=    ✔        ✔   (Nager.Date)
   ========================================================================== */

import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import * as org from "../controllers/organizationController.js";
import * as orgEvents from "../controllers/orgEventController.js";
import * as checkin from "../controllers/checkinController.js";
import * as reports from "../controllers/reportController.js";
import { holidays } from "../controllers/holidayController.js";

const router = Router();
const officer = requireRole("officer");
const adviser = requireRole("adviser");

// Everything here needs an officer or adviser
router.use(requireRole("officer", "adviser"));

router.get("/dashboard", org.dashboard);
router.get("/invites", adviser, org.invites);
router.get("/holidays", holidays);

router.get("/events", orgEvents.listOrgEvents);
router.post("/events", officer, orgEvents.createEvent);
router.get("/events/:id", orgEvents.getOrgEvent);
router.put("/events/:id", officer, orgEvents.updateEvent);
router.delete("/events/:id", officer, orgEvents.deleteEvent);
router.post("/events/:id/review", adviser, orgEvents.reviewEvent);

router.get("/events/:id/report", reports.eventReport);
router.get("/events/:id/report.csv", reports.eventReportCsv);
router.get("/students", reports.students);

router.post("/checkin", officer, checkin.checkIn);
router.post("/registrations/:id/manual", officer, checkin.manualCheckIn);
router.post("/registrations/:id/undo", officer, checkin.undoCheckIn);

export default router;
