/* ==========================================================================
   test/rules.test.js — services/eventRules.js and services/registrationRules.js
   Positive, negative and boundary cases for every rule.
   ========================================================================== */

import "./env.js";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  validateEventInput, checkNotPast, checkEditable, checkCapacity, statusAfterEdit, reviewDecision, checkDelete,
} from "../src/services/eventRules.js";
import { checkRegistration, checkCancel, classifyScan } from "../src/services/registrationRules.js";
import { HttpError } from "../src/utils/httpError.js";

const good = { title: "Hackathon", venue: "AVR", date: "2030-01-15", startTime: "09:00", endTime: "11:00", capacity: 50 };
const fieldsOf = (fn) => { try { fn(); } catch (err) { return err.fields || {}; } return null; };

describe("validateEventInput()", () => {
  test("positive: clean values, open to all courses", () => {
    const v = validateEventInput({ ...good, title: "  Hackathon  " });
    assert.equal(v.title, "Hackathon");
    assert.equal(v.capacity, 50);
    assert.equal(v.allowedCourses, null);
  });
  test("positive: course-exclusive events keep the course-list order", () => {
    assert.equal(validateEventInput({ ...good, audience: "courses", courses: ["BSIT", "BSCS"] }).allowedCourses, "BSCS,BSIT");
  });
  test("negative: lists every wrong field at once", () => {
    const fields = fieldsOf(() => validateEventInput({ title: "x", capacity: 0, startTime: "10:00", endTime: "09:00" }));
    assert.deepEqual(Object.keys(fields).sort(), ["capacity", "date", "endTime", "title", "venue"]);
  });
  test("negative: unknown course or no course picked", () => {
    assert.ok(fieldsOf(() => validateEventInput({ ...good, audience: "courses", courses: ["BSXYZ"] })).courses);
    assert.ok(fieldsOf(() => validateEventInput({ ...good, audience: "courses", courses: [] })).courses);
  });
  test("category: defaults to Academic, accepts the list, refuses anything else", () => {
    assert.equal(validateEventInput(good).category, "academic");
    assert.equal(validateEventInput({ ...good, category: "sports" }).category, "sports");
    assert.equal(fieldsOf(() => validateEventInput({ ...good, category: "parties" })).category, "Please choose a category.");
  });
  test("boundary: capacity 1 and 10,000 are fine, 0 and 10,001 are not; end must be AFTER start", () => {
    assert.equal(validateEventInput({ ...good, capacity: 1 }).capacity, 1);
    assert.equal(validateEventInput({ ...good, capacity: 10000 }).capacity, 10000);
    assert.ok(fieldsOf(() => validateEventInput({ ...good, capacity: 10001 })).capacity);
    assert.ok(fieldsOf(() => validateEventInput({ ...good, capacity: 1.5 })).capacity);
    assert.ok(fieldsOf(() => validateEventInput({ ...good, endTime: "09:00" })).endTime);
  });
});

describe("dates, editing and deleting", () => {
  test("checkNotPast: today is fine (boundary), yesterday is not", () => {
    assert.doesNotThrow(() => checkNotPast("2026-12-09", "2026-12-09"));
    assert.throws(() => checkNotPast("2026-12-08", "2026-12-09"), /past/);
  });
  test("checkEditable: ended events are locked", () => {
    assert.doesNotThrow(() => checkEditable({ timeStatus: "today" }));
    assert.throws(() => checkEditable({ timeStatus: "ended" }), /Past events/);
  });
  test("checkCapacity: can't go below the registered students (equal is the boundary)", () => {
    const e = { stats: { registered: 12 } };
    assert.doesNotThrow(() => checkCapacity(e, 12));
    assert.throws(() => checkCapacity(e, 11), (err) => err instanceof HttpError && err.fields.capacity === "At least 12.");
  });
  test("statusAfterEdit: a rejected event goes back to pending; others keep their status", () => {
    assert.equal(statusAfterEdit("rejected"), "pending");
    assert.equal(statusAfterEdit("approved"), "approved");
    assert.equal(statusAfterEdit("pending"), "pending");
  });
  test("checkDelete: only events without check-ins", () => {
    assert.doesNotThrow(() => checkDelete({ stats: { present: 0 } }));
    assert.throws(() => checkDelete({ stats: { present: 1 } }), /check-ins/);
  });
});

describe("reviewDecision()", () => {
  const pending = { status: "pending", timeStatus: "upcoming" };
  test("positive: approve and reject (with a reason)", () => {
    assert.equal(reviewDecision(pending, "approve"), "approved");
    assert.equal(reviewDecision(pending, "reject", "Move to Saturday"), "rejected");
  });
  test("negative: unknown decision, already reviewed, or approving a past event", () => {
    assert.throws(() => reviewDecision(pending, "maybe"), /approve or reject/);
    assert.throws(() => reviewDecision({ ...pending, status: "approved" }, "approve"), /waiting/);
    assert.throws(() => reviewDecision({ ...pending, timeStatus: "ended" }, "approve"), /passed/);
  });
  test("boundary: a reason needs at least 5 characters", () => {
    assert.throws(() => reviewDecision(pending, "reject", "four"), /why/);
    assert.equal(reviewDecision(pending, "reject", "fives"), "rejected");
  });
});

describe("checkRegistration()", () => {
  const event = { status: "approved", timeStatus: "upcoming", capacity: 10, stats: { registered: 3 }, allowedCourses: [] };
  const student = { role: "student", course: "BSCS" };
  const statusOf = (fn) => { try { fn(); return 200; } catch (err) { return err.status; } };

  test("positive: an open, approved event with free seats", () => {
    assert.equal(checkRegistration(event, student, false), true);
    assert.equal(checkRegistration({ ...event, allowedCourses: ["BSCS"] }, student), true);
  });
  test("negative: each reason gets its own status code", () => {
    assert.equal(statusOf(() => checkRegistration(null, student)), 404);
    assert.equal(statusOf(() => checkRegistration({ ...event, status: "pending" }, student)), 404);
    assert.equal(statusOf(() => checkRegistration({ ...event, timeStatus: "ended" }, student)), 400);
    assert.equal(statusOf(() => checkRegistration(event, student, true)), 409);
    assert.equal(statusOf(() => checkRegistration({ ...event, allowedCourses: ["BSIT"] }, student)), 403);
    assert.equal(statusOf(() => checkRegistration(event, { role: "officer" })), 403);
  });
  test("boundary: the last seat can be taken; after that the event is full", () => {
    assert.equal(checkRegistration({ ...event, stats: { registered: 9 } }, student), true);
    assert.throws(() => checkRegistration({ ...event, stats: { registered: 10 } }, student), /full/);
    assert.equal(checkRegistration({ ...event, timeStatus: "today" }, student), true); // same-day sign-up is allowed
  });
});

describe("checkCancel() and classifyScan()", () => {
  test("cancel: allowed before check-in; not after check-in or after the event", () => {
    assert.equal(checkCancel({ timeStatus: "upcoming" }, { checkedInAt: null }), true);
    assert.throws(() => checkCancel({ timeStatus: "today" }, { checkedInAt: "2026-12-09T09:00Z" }), /checked in/);
    assert.throws(() => checkCancel({ timeStatus: "ended" }, { checkedInAt: null }), /ended/);
    assert.throws(() => checkCancel(null, null), (err) => err.status === 404);
  });
  test("scan: ok, duplicate, wrong event, invalid", () => {
    assert.equal(classifyScan({ event_id: 7, checked_in_at: null }, 7), "ok");
    assert.equal(classifyScan({ event_id: 7, checked_in_at: "2026-12-09T09:00Z" }, 7), "duplicate");
    assert.equal(classifyScan({ event_id: 8, checked_in_at: null }, 7), "wrong-event");
    assert.equal(classifyScan(undefined, 7), "invalid");
  });
});
