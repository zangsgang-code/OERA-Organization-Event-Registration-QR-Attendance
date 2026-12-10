/* ==========================================================================
   routes/events.js — Base path /api/events (students and visitors)
   --------------------------------------------------------------------------
   GET    /                   approved events, today or later  ?q=  &org=  &category=
   GET    /suggestions        "Suggested for you" (personal for students)
   GET    /:id                one event (+ my ticket if registered)
   GET    /:id/similar        "You may also like" (same category / organization)
   GET    /:id/poster-qr.png  QR code of the event link (goQR external API)
   POST   /:id/register       student registers -> ticket                201
   DELETE /:id/register       student cancels                            204
   ========================================================================== */

import { Router } from "express";
import * as events from "../controllers/eventController.js";
import { requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", events.listEvents);
router.get("/suggestions", events.suggestions); // before "/:id", or "suggestions" would be read as an id
router.get("/:id", events.getOne);
router.get("/:id/similar", events.similar);
router.get("/:id/poster-qr.png", events.posterQr);
router.post("/:id/register", requireRole("student"), events.register);
router.delete("/:id/register", requireRole("student"), events.cancel);

export default router;
