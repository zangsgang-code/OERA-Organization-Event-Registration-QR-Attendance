/* ==========================================================================
   services/suggestions.js — "Suggested for you" and "You may also like"
   --------------------------------------------------------------------------
   Pure functions (no database): every upcoming event gets points, the best
   ones are suggested, and each suggestion carries ONE short reason that the
   page shows on the card ("Made for BSIT students", "Filling up fast"...).

   Points                                                     reason shown
     +4  course-exclusive event that includes my course       Made for BSIT students
     +3  organization I registered with before                You joined CSS before
     +2  category I registered for before                     Because you like Tech & Innovation
     +2  3+ students of my course already registered          Popular with BSCS students
     +1  60%+ of the seats are taken                          Filling up fast
     +1  happens within 7 days                                Happening this week
     +0..1 how full it is (tie-breaker)                        Popular on campus
   Never suggested: events I registered for, ended or full events, and
   course-exclusive events my course can't join.
   ========================================================================== */

import { categoryName } from "../utils/categories.js";

const DAY = 24 * 60 * 60 * 1000;
const daysUntil = (date, today) => Math.round((Date.parse(date) - Date.parse(today)) / DAY);
const fillRate = (e) => (e.capacity ? e.stats.registered / e.capacity : 0);

// Can this student register at all? (guests: yes, they log in first)
export function canJoin(event, student) {
  if (event.isRegistered || event.timeStatus === "ended" || event.stats.slotsLeft <= 0) return false;
  const only = event.allowedCourses || [];
  return !(student && only.length && !only.includes(student.course));
}

/**
 * Scores one event for one student. Returns { score, reason }.
 *   history:     [{ organizationId, organizationName, category }] — the student's registrations
 *   courseCount: how many students of the same course registered for this event
 */
export function scoreEvent(event, { student = null, history = [], courseCount = 0, today }) {
  const reasons = []; // [points, label]
  const course = student ? (student.course === "Other" ? "your course" : `${student.course} students`) : null;

  if (student && (event.allowedCourses || []).includes(student.course)) reasons.push([4, `Made for ${course}`]);
  const sameOrg = history.find((h) => h.organizationId === event.organization.id);
  if (sameOrg) reasons.push([3, `You joined ${event.organization.name} before`]);
  if (history.some((h) => h.category === event.category)) reasons.push([2, `Because you like ${categoryName(event.category)}`]);
  if (student && courseCount >= 3) reasons.push([2, `Popular with ${course}`]);
  if (fillRate(event) >= 0.6) reasons.push([1, "Filling up fast"]);
  const days = daysUntil(event.date, today);
  if (days >= 0 && days <= 7) reasons.push([1, days === 0 ? "Happening today" : "Happening this week"]);

  const score = reasons.reduce((sum, [points]) => sum + points, 0) + fillRate(event);
  const best = reasons.sort((a, b) => b[0] - a[0])[0];
  return { score: Math.round(score * 100) / 100, reason: best ? best[1] : "Popular on campus" };
}

/**
 * "Suggested for you": the best `limit` events, with a reason each.
 *   events:       upcoming approved events (with isRegistered for a student)
 *   courseCounts: Map(eventId -> students of my course registered)
 */
export function suggestEvents({ events, student = null, history = [], courseCounts = new Map(), today, limit = 8 }) {
  if (!Array.isArray(events)) throw new TypeError("events must be an array");
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError("limit must be a whole number ≥ 1");
  return events
    .filter((e) => canJoin(e, student))
    .map((e) => ({ event: e, ...scoreEvent(e, { student, history, courseCount: courseCounts.get(e.id) || 0, today }) }))
    .sort((a, b) => b.score - a.score || a.event.date.localeCompare(b.event.date) || a.event.id - b.event.id)
    .slice(0, limit);
}

/**
 * "You may also like" on an event page: same category or same organization
 * first, then the soonest other events, so the row is never empty.
 */
export function similarEvents(event, events, { student = null, limit = 4 } = {}) {
  const points = (e) => (e.category === event.category ? 2 : 0) + (e.organization.id === event.organization.id ? 1 : 0);
  return events
    .filter((e) => e.id !== event.id && canJoin(e, student))
    .map((e) => ({ event: e, score: points(e),
      reason: e.category === event.category ? `More ${categoryName(e.category)}`
        : e.organization.id === event.organization.id ? `More from ${e.organization.name}` : "Coming up soon" }))
    .sort((a, b) => b.score - a.score || a.event.date.localeCompare(b.event.date))
    .slice(0, limit);
}
