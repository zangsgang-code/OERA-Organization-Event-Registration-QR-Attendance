/* ==========================================================================
   services/eventRules.js — Rules for creating, editing and reviewing events
   Pure functions: they get plain values and either return a result or throw
   an HttpError (400) with a message for each wrong field.
   ========================================================================== */

import { HttpError } from "../utils/httpError.js";
import { isDate, isTime, text } from "../utils/validators.js";
import { COURSES } from "../utils/courses.js";
import { CATEGORY_IDS, DEFAULT_CATEGORY } from "../utils/categories.js";

export const MAX_CAPACITY = 10000;

/**
 * Reads and checks the create/edit event form.
 * Returns clean values, or throws HttpError(400) listing every wrong field.
 *   audience: "all" (default) or "courses" + courses: ["BSIT", ...]
 *   category: one of utils/categories.js (default "academic")
 */
export function validateEventInput(body) {
  const b = body || {};
  const v = {
    title: text(b.title, 120),
    description: text(b.description, 2000),
    venue: text(b.venue, 120),
    date: b.date,
    startTime: b.startTime,
    endTime: b.endTime,
    capacity: Number(b.capacity),
    category: b.category === undefined || b.category === "" ? DEFAULT_CATEGORY : text(b.category, 20),
    audience: b.audience === "courses" ? "courses" : "all",
    courses: Array.isArray(b.courses) ? [...new Set(b.courses.map((c) => text(c, 20)))] : [],
  };

  const fields = {};
  if (v.title.length < 3) fields.title = "Please enter a title (3+ characters).";
  if (v.venue.length < 2) fields.venue = "Please enter a venue.";
  if (!isDate(v.date)) fields.date = "Please choose a valid date.";
  if (!isTime(v.startTime)) fields.startTime = "Please enter a start time.";
  if (!isTime(v.endTime) || (isTime(v.startTime) && v.endTime <= v.startTime)) {
    fields.endTime = "End time must be after the start time.";
  }
  if (!Number.isInteger(v.capacity) || v.capacity < 1 || v.capacity > MAX_CAPACITY) {
    fields.capacity = "Capacity must be a whole number from 1 to 10,000.";
  }
  if (!CATEGORY_IDS.includes(v.category)) fields.category = "Please choose a category.";
  if (v.audience === "courses") {
    if (!v.courses.length) fields.courses = "Pick at least one course, or choose \"Open to all courses\".";
    else if (v.courses.some((c) => !COURSES.includes(c))) fields.courses = "Unknown course selected.";
  }
  if (Object.keys(fields).length) throw new HttpError(400, "Please fix the highlighted fields.", fields);

  // Saved as "BSCS,BSIT" (in the order of the course list), or NULL for everyone
  v.allowedCourses = v.audience === "courses" ? COURSES.filter((c) => v.courses.includes(c)).join(",") : null;
  return v;
}

// A new event can't be in the past
export function checkNotPast(date, today) {
  if (date < today) throw new HttpError(400, "The event date can't be in the past.", { date: "Choose today or a future date." });
}

// Past events are locked (their attendance is history)
export function checkEditable(event) {
  if (event.timeStatus === "ended") throw new HttpError(400, "Past events can't be edited.");
}

// Capacity can't drop below the students already registered
export function checkCapacity(event, newCapacity) {
  if (newCapacity < event.stats.registered) {
    throw new HttpError(400, `Capacity can't be lower than the ${event.stats.registered} students already registered.`,
      { capacity: `At least ${event.stats.registered}.` });
  }
}

// Fixing a rejected event sends it back to the adviser; other statuses stay
export const statusAfterEdit = (status) => (status === "rejected" ? "pending" : status);

/**
 * The adviser's approve / reject decision.
 * Returns the new status ("approved" | "rejected") or throws HttpError(400).
 */
export function reviewDecision(event, decision, note = "") {
  if (event.status !== "pending") throw new HttpError(400, "Only events waiting for approval can be reviewed.");
  if (!["approve", "reject"].includes(decision)) throw new HttpError(400, "Decision must be approve or reject.");
  if (decision === "reject" && note.trim().length < 5) {
    throw new HttpError(400, "Please tell the officers why (at least 5 characters).", { note: "Reason is required." });
  }
  if (decision === "approve" && event.timeStatus === "ended") throw new HttpError(400, "This event's date has already passed.");
  return decision === "approve" ? "approved" : "rejected";
}

// Events with check-ins keep their attendance history: they can't be deleted
export function checkDelete(event) {
  if (event.stats.present > 0) throw new HttpError(400, "This event already has check-ins, so it can't be deleted.");
}
