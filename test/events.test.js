/* ==========================================================================
   events.test.js — event visibility, permissions and the approval workflow
   ========================================================================== */

import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { request, makeApp, loginAs, eventBody, eventByTitle, assertFields } from "./helpers.js";
import { isoDate } from "../src/utils/dates.js";

let app, db, officer, adviser, student, otherAdviser;
beforeEach(async () => {
  ({ app, db } = await makeApp());
  officer = await loginAs(app, "officer@oera.edu");          // Computer Science Society
  adviser = await loginAs(app, "adviser@oera.edu");          // Computer Science Society
  otherAdviser = await loginAs(app, "council.adviser@oera.edu"); // Student Council
  student = await loginAs(app, "student@oera.edu");
});

describe("Public event list", () => {
  test("shows only approved events from today onward", async () => {
    const res = await request(app).get("/api/events");
    assert.equal(res.status, 200);
    const titles = res.body.events.map((e) => e.title);
    assert.ok(titles.includes("CSS General Assembly"));             // today
    assert.ok(!titles.includes("Intro to Web Development Workshop")); // ended
    assert.ok(!titles.includes("Cybersecurity Awareness Talk"));  // pending
    assert.ok(!titles.includes("Esports Night"));                 // rejected
    res.body.events.forEach((e) => assert.equal(e.status, "approved"));
  });

  test("a pending event is hidden from students but visible to its own staff", async () => {
    const pending = eventByTitle(db, "Cybersecurity Awareness Talk");
    assert.equal((await request(app).get(`/api/events/${pending.id}`)).status, 404);
    assert.equal((await student.get(`/api/events/${pending.id}`)).status, 404);
    assert.equal((await adviser.get(`/api/events/${pending.id}`)).status, 200);
    assert.equal((await otherAdviser.get(`/api/events/${pending.id}`)).status, 404);
  });

  test("marks events the student registered for", async () => {
    const res = await student.get("/api/events");
    const hackathon = res.body.events.find((e) => e.title === "Hackathon Orientation");
    assert.equal(hackathon.isRegistered, true);
  });
});

describe("Who can create events", () => {
  test("officer creates -> status is pending", async () => {
    const res = await officer.post("/api/org/events", eventBody());
    assert.equal(res.status, 201);
    assert.equal(res.body.event.status, "pending");
    assert.equal(res.body.event.organization.name, "Computer Science Society");
  });

  test("adviser and student cannot create events", async () => {
    assert.equal((await adviser.post("/api/org/events", eventBody())).status, 403);
    assert.equal((await student.post("/api/org/events", eventBody())).status, 403);
    assert.equal((await request(app).post("/api/org/events", eventBody())).status, 401);
  });

  test("validates the form", async () => {
    const res = await officer.post("/api/org/events", eventBody({ title: "", endTime: "08:00", capacity: 0 }));
    assert.equal(res.status, 400);
    for (const field of ["title", "endTime", "capacity"]) assert.ok(field in res.body.fields, `${field} should have an error`);
  });

  test("cannot create an event in the past", async () => {
    const res = await officer.post("/api/org/events", eventBody({ date: isoDate(-1) }));
    assert.equal(res.status, 400);
  });

  test("staff only see their own organization's events", async () => {
    const res = await otherAdviser.get("/api/org/events");
    res.body.events.forEach((e) => assert.equal(e.organization.name, "Student Council"));
  });
});

describe("Adviser approval workflow", () => {
  let eventId;
  beforeEach(async () => {
    eventId = (await officer.post("/api/org/events", eventBody({ title: "Bootcamp" }))).body.event.id;
  });

  test("only an adviser of the same organization can review", async () => {
    assert.equal((await officer.post(`/api/org/events/${eventId}/review`, { decision: "approve" })).status, 403);
    assert.equal((await otherAdviser.post(`/api/org/events/${eventId}/review`, { decision: "approve" })).status, 404);
  });

  test("approve -> students can see and register", async () => {
    assert.equal((await student.post(`/api/events/${eventId}/register`)).status, 404); // not approved yet

    const res = await adviser.post(`/api/org/events/${eventId}/review`, { decision: "approve" });
    assert.equal(res.status, 200);
    assertFields(res.body.event, { status: "approved", reviewedBy: "Prof. Maria Lopez" });

    const list = await request(app).get("/api/events");
    assert.ok(list.body.events.map((e) => e.title).includes("Bootcamp"));
    assert.equal((await student.post(`/api/events/${eventId}/register`)).status, 201);
  });

  test("reject needs a reason, then officer edits -> back to pending", async () => {
    const noReason = await adviser.post(`/api/org/events/${eventId}/review`, { decision: "reject" });
    assert.equal(noReason.status, 400);

    const rejected = await adviser.post(`/api/org/events/${eventId}/review`, { decision: "reject", note: "Add the speaker please" });
    assertFields(rejected.body.event, { status: "rejected", reviewNote: "Add the speaker please" });

    const edited = await officer.put(`/api/org/events/${eventId}`, eventBody({ title: "Bootcamp (with speaker)" }));
    assert.equal(edited.body.event.status, "pending");
    assert.equal(edited.body.event.reviewNote, null);
  });

  test("an event can only be reviewed once while pending", async () => {
    await adviser.post(`/api/org/events/${eventId}/review`, { decision: "approve" });
    const again = await adviser.post(`/api/org/events/${eventId}/review`, { decision: "reject", note: "changed my mind" });
    assert.equal(again.status, 400);
  });
});

describe("Editing and deleting", () => {
  test("capacity can't go below current registrations", async () => {
    const hackathon = eventByTitle(db, "Hackathon Orientation"); // 11 registered
    const res = await officer.put(`/api/org/events/${hackathon.id}`, eventBody({ date: hackathon.date, capacity: 5 }));
    assert.equal(res.status, 400);
    assert.notEqual(res.body.fields.capacity, undefined);
  });

  test("events with check-ins can't be deleted (keeps attendance history)", async () => {
    const assembly = eventByTitle(db, "CSS General Assembly");
    assert.equal((await officer.delete(`/api/org/events/${assembly.id}`)).status, 400);
  });

  test("an event without check-ins can be deleted", async () => {
    const hackathon = eventByTitle(db, "Hackathon Orientation");
    assert.equal((await officer.delete(`/api/org/events/${hackathon.id}`)).status, 204); // 204 No Content
    assert.equal(eventByTitle(db, "Hackathon Orientation"), undefined);
  });
});

describe("Event categories", () => {
  test("an officer picks a category; it comes back on the event and can be changed", async () => {
    const { app } = await makeApp();
    const officer = await loginAs(app, "officer@oera.edu");
    const created = await officer.post("/api/org/events", eventBody({ title: "Intramurals Opening", category: "sports" }));
    assert.equal(created.status, 201);
    assert.equal(created.body.event.category, "sports");
    const edited = await officer.put(`/api/org/events/${created.body.event.id}`, eventBody({ title: "Intramurals Opening", category: "social" }));
    assert.equal(edited.body.event.category, "social");
    const bad = await officer.post("/api/org/events", eventBody({ category: "nope" }));
    assert.equal(bad.status, 400);
    assert.ok(bad.body.fields.category);
  });

  test("the browser gets the category list in /js/courses.js", async () => {
    const { app } = await makeApp();
    const res = await request(app).get("/js/courses.js");
    assert.match(res.text, /window\.Categories = \[\{"id":"academic"/);
  });
});

