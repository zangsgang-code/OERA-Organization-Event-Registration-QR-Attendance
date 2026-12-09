/* ==========================================================================
   routes/tickets.js — Base path /api/tickets
   --------------------------------------------------------------------------
   GET /mine          my tickets + attendance summary          (student)
   GET /:id/qr.png    the ticket's QR picture  (owner, or staff of the event's org)
   ========================================================================== */

import { Router } from "express";
import * as tickets from "../controllers/ticketController.js";
import { requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/mine", requireRole("student"), tickets.myTickets);
router.get("/:id/qr.png", requireRole(), tickets.ticketQr);

export default router;
