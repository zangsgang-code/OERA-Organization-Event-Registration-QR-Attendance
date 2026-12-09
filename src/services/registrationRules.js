/* ==========================================================================
   services/registrationRules.js — Who may register, cancel, or check in
   Pure functions (no database): easy to unit-test and to explain.
   This is also the "one feature" compared with its AI-slop version
   (ai-slop/feature/canRegister.js and ai-slop/compare.slop.js).
   ========================================================================== */

import { HttpError } from "../utils/httpError.js";

/**
 * Throws an HttpError when the student may NOT register; returns true otherwise.
 *   event:   { status, timeStatus, capacity, stats: { registered }, allowedCourses }
 *   student: { role, course }
 *   alreadyRegistered: boolean
 */
export function checkRegistration(event, student, alreadyRegistered = false) {
  if (!student || student.role !== "student") throw new HttpError(403, "Only students can register for events.");
  if (!event || event.status !== "approved") throw new HttpError(404, "Event not found.");
  if (event.timeStatus === "ended") throw new HttpError(400, "Registration is closed — this event has ended.");
  if (alreadyRegistered) throw new HttpError(409, "You are already registered for this event.");
  if (event.stats.registered >= event.capacity) throw new HttpError(400, "Sorry, this event is already full.");

  // Course-exclusive event: only students of the listed courses may register
  const only = event.allowedCourses || [];
  if (only.length && !only.includes(student.course)) {
    throw new HttpError(403, `This event is only for ${only.join(", ")} students.`);
  }
  return true;
}

// A student can cancel before checking in and before the event ends
export function checkCancel(event, ticket) {
  if (!event || !ticket) throw new HttpError(404, "You are not registered for this event.");
  if (ticket.checkedInAt) throw new HttpError(400, "You already checked in, so this can't be cancelled.");
  if (event.timeStatus === "ended") throw new HttpError(400, "This event has already ended.");
  return true;
}

/**
 * What a scanned code means for the event being checked in:
 *   "invalid"     no ticket with this code (fake or mistyped)
 *   "wrong-event" a real ticket, but for another event
 *   "duplicate"   this ticket was already used
 *   "ok"          let them in
 */
export function classifyScan(registration, eventId) {
  if (!registration) return "invalid";
  if (registration.event_id !== eventId) return "wrong-event";
  if (registration.checked_in_at) return "duplicate";
  return "ok";
}
