/* ==========================================================================
   test/suggestions.test.js — services/suggestions.js + the two endpoints
   ========================================================================== */

import "./env.js";
import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { suggestEvents, similarEvents, scoreEvent, canJoin } from "../src/services/suggestions.js";
import { makeApp, request, loginAs, eventByTitle } from "./helpers.js";

const TODAY = "2026-12-10";
let nextId = 1;
const ev = (o = {}) => ({
  id: nextId++, title: "Event", date: "2026-12-20", timeStatus: "upcoming", capacity: 50, category: "academic",
  allowedCourses: [], isRegistered: false, organization: { id: 1, name: "CSS" },
  ...o, stats: { registered: 5, slotsLeft: 45, ...o.stats },
});
const bscs = { course: "BSCS" };

describe("canJoin()", () => {
  test("positive: an open upcoming event", () => assert.equal(canJoin(ev(), bscs), true));
  test("negative: registered, ended, full or not for my course", () => {
    assert.equal(canJoin(ev({ isRegistered: true }), bscs), false);
    assert.equal(canJoin(ev({ timeStatus: "ended" }), bscs), false);
    assert.equal(canJoin(ev({ stats: { slotsLeft: 0 } }), bscs), false);
    assert.equal(canJoin(ev({ allowedCourses: ["BSIT"] }), bscs), false);
  });
  test("boundary: one seat left is still joinable; guests may see exclusive events", () => {
    assert.equal(canJoin(ev({ stats: { slotsLeft: 1 } }), bscs), true);
    assert.equal(canJoin(ev({ allowedCourses: ["BSIT"] }), null), true);
  });
});

describe("scoreEvent() reasons", () => {
  test("a course-exclusive event for my course is the strongest reason", () => {
    const r = scoreEvent(ev({ allowedCourses: ["BSCS"] }), { student: bscs, today: TODAY });
    assert.equal(r.reason, "Made for BSCS students");
  });
  test("an organization or category I joined before", () => {
    const history = [{ organizationId: 1, category: "tech" }];
    assert.equal(scoreEvent(ev(), { student: bscs, history, today: TODAY }).reason, "You joined CSS before");
    const other = ev({ organization: { id: 9, name: "Dance Troupe" }, category: "tech" });
    assert.equal(scoreEvent(other, { student: bscs, history, today: TODAY }).reason, "Because you like Tech & Innovation");
  });
  test("popular with my course, filling up, soon, or just popular", () => {
    assert.equal(scoreEvent(ev(), { student: bscs, courseCount: 3, today: TODAY }).reason, "Popular with BSCS students");
    assert.equal(scoreEvent(ev({ stats: { registered: 30 } }), { today: TODAY }).reason, "Filling up fast");
    assert.equal(scoreEvent(ev({ date: "2026-12-12" }), { today: TODAY }).reason, "Happening this week");
    assert.equal(scoreEvent(ev({ date: "2026-12-10" }), { today: TODAY }).reason, "Happening today");
    assert.equal(scoreEvent(ev(), { today: TODAY }).reason, "Popular on campus");
  });
  test("boundary: exactly 3 classmates and exactly 60% full count; 2 and 59% don't", () => {
    assert.equal(scoreEvent(ev(), { student: bscs, courseCount: 2, today: TODAY }).reason, "Popular on campus");
    assert.equal(scoreEvent(ev({ stats: { registered: 30 } }), { today: TODAY }).reason, "Filling up fast"); // 30/50 = 60%
    assert.equal(scoreEvent(ev({ stats: { registered: 29 } }), { today: TODAY }).reason, "Popular on campus");
    assert.equal(scoreEvent(ev({ date: "2026-12-17" }), { today: TODAY }).reason, "Happening this week"); // day 7
    assert.equal(scoreEvent(ev({ date: "2026-12-18" }), { today: TODAY }).reason, "Popular on campus"); // day 8
  });
  test("'Other' students read 'your course'", () => {
    const r = scoreEvent(ev({ allowedCourses: ["Other"] }), { student: { course: "Other" }, today: TODAY });
    assert.equal(r.reason, "Made for your course");
  });
});

describe("suggestEvents()", () => {
  test("positive: best score first, never registered / full / blocked events", () => {
    const mine = ev({ title: "Mine", allowedCourses: ["BSCS"] });
    const plain = ev({ title: "Plain", date: "2026-12-30" });
    const list = suggestEvents({
      events: [plain, ev({ isRegistered: true }), ev({ stats: { slotsLeft: 0 } }), ev({ allowedCourses: ["BSIT"] }), mine],
      student: bscs, today: TODAY,
    });
    assert.deepEqual(list.map((s) => s.event.title), ["Mine", "Plain"]);
  });
  test("negative: bad input is refused", () => {
    assert.throws(() => suggestEvents({ events: null, today: TODAY }), TypeError);
    assert.throws(() => suggestEvents({ events: [], today: TODAY, limit: 0 }), RangeError);
  });
  test("boundary: limit is respected; ties go to the sooner event", () => {
    const later = ev({ title: "Later", date: "2026-12-29" }), sooner = ev({ title: "Sooner", date: "2026-12-28" });
    const list = suggestEvents({ events: [later, sooner, ev(), ev()], today: TODAY, limit: 2 });
    assert.equal(list.length, 2);
    assert.deepEqual(suggestEvents({ events: [later, sooner], today: TODAY }).map((s) => s.event.title), ["Sooner", "Later"]);
    assert.deepEqual(suggestEvents({ events: [], today: TODAY }), []);
  });
});

describe("similarEvents()", () => {
  test("same category first, then same organization, never the event itself", () => {
    const base = ev({ category: "tech", organization: { id: 1, name: "CSS" } });
    const sameOrg = ev({ title: "Same org", category: "arts" });
    const sameCat = ev({ title: "Same category", category: "tech", organization: { id: 2, name: "Robotics" } });
    const other = ev({ title: "Other", category: "faith", organization: { id: 3, name: "Ministry" } });
    const list = similarEvents(base, [other, sameOrg, base, sameCat]);
    assert.deepEqual(list.map((s) => s.event.title), ["Same category", "Same org", "Other"]);
    assert.deepEqual(list.map((s) => s.reason), ["More Tech & Innovation", "More from CSS", "Coming up soon"]);
  });
});

describe("GET /api/events/suggestions and /:id/similar", () => {
  let app, db;
  beforeEach(async () => ({ app, db } = await makeApp()));

  test("visitors get popular events with a reason each", async () => {
    const res = await request(app).get("/api/events/suggestions?limit=5");
    assert.equal(res.status, 200);
    assert.equal(res.body.personal, false);
    assert.equal(res.body.suggestions.length, 5);
    assert.ok(res.body.suggestions.every((s) => typeof s.reason === "string" && s.timeStatus !== "ended"));
  });

  test("a BSIT student gets the BSIT-only lab first, and nothing they already registered for", async () => {
    const miguel = await loginAs(app, "miguel.reyes@school.edu");
    const { body } = await miguel.get("/api/events/suggestions");
    assert.equal(body.personal, true);
    assert.equal(body.suggestions[0].title, "Networking Fundamentals Lab");
    assert.equal(body.suggestions[0].reason, "Made for BSIT students");
    assert.ok(body.suggestions.every((s) => !s.isRegistered));
  });

  test("a BSCS student never gets the BSIT-only lab", async () => {
    const andrea = await loginAs(app, "student@oera.edu");
    const { body } = await andrea.get("/api/events/suggestions?limit=20");
    assert.ok(!body.suggestions.some((s) => s.title === "Networking Fundamentals Lab"));
  });

  test("similar events: other events, same category first; 404 for an unknown event", async () => {
    const hackathon = eventByTitle(db, "Hackathon Orientation");
    const res = await request(app).get(`/api/events/${hackathon.id}/similar`);
    assert.equal(res.status, 200);
    assert.ok(res.body.suggestions.length > 0 && res.body.suggestions.length <= 4);
    assert.ok(!res.body.suggestions.some((s) => s.id === hackathon.id));
    assert.equal(res.body.suggestions[0].category, "tech");
    assert.equal((await request(app).get("/api/events/99999/similar")).status, 404);
  });

  test("events can be filtered by category", async () => {
    const { body } = await request(app).get("/api/events?category=tech");
    assert.ok(body.events.length > 0 && body.events.every((e) => e.category === "tech"));
  });
});
