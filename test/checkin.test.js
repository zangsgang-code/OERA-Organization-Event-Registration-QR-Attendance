/* ==========================================================================
   checkin.test.js — registration, QR tickets, check-in and reports
   ========================================================================== */

import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { request, makeApp, loginAs, eventBody, eventByTitle } from "./helpers.js";

let app, db, officer, adviser, student, councilOfficer;
beforeEach(async () => {
  ({ app, db } = await makeApp());
  officer = await loginAs(app, "officer@oera.edu");
  adviser = await loginAs(app, "adviser@oera.edu");
  councilOfficer = await loginAs(app, "council@oera.edu");
  student = await loginAs(app, "student@oera.edu");
});

// Officer creates + adviser approves an event, returns its id
async function approvedEvent(overrides = {}) {
  const id = (await officer.post("/api/org/events", eventBody(overrides))).body.event.id;
  await adviser.post(`/api/org/events/${id}/review`, { decision: "approve" });
  return id;
}

describe("Registering", () => {
  test("student gets a ticket with a random OERA code", async () => {
    const id = await approvedEvent();
    const res = await student.post(`/api/events/${id}/register`);
    assert.equal(res.status, 201);
    assert.match(res.body.ticket.code, /^OERA-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  });

  test("can't register twice", async () => {
    const id = await approvedEvent();
    await student.post(`/api/events/${id}/register`);
    assert.equal((await student.post(`/api/events/${id}/register`)).status, 409);
  });

  test("can't register when the event is full", async () => {
    const id = await approvedEvent({ capacity: 1 });
    await student.post(`/api/events/${id}/register`);
    const other = await loginAs(app, "miguel.reyes@school.edu");
    const res = await other.post(`/api/events/${id}/register`);
    assert.equal(res.status, 400);
    assert.match(res.body.error, /full/);
  });

  test("only students can register", async () => {
    const id = await approvedEvent();
    assert.equal((await officer.post(`/api/events/${id}/register`)).status, 403);
    assert.equal((await request(app).post(`/api/events/${id}/register`)).status, 401);
  });

  test("student can cancel before check-in", async () => {
    const id = await approvedEvent();
    await student.post(`/api/events/${id}/register`);
    assert.equal((await student.delete(`/api/events/${id}/register`)).status, 204); // 204 No Content
    assert.equal((await student.get(`/api/events/${id}`)).body.ticket, null);
  });

  test("My Tickets lists tickets with a summary", async () => {
    const res = await student.get("/api/tickets/mine");
    assert.equal(res.status, 200);
    assert.equal(res.body.tickets.length, res.body.summary.registered);
    assert.ok(res.body.summary.attended > 0);
  });
});

describe("QR code image", () => {
  test("owner and staff of the organization can load it; others can't", async () => {
    const id = await approvedEvent();
    const { ticket } = (await student.post(`/api/events/${id}/register`)).body;

    const own = await student.get(`/api/tickets/${ticket.id}/qr.png`);
    assert.equal(own.status, 200);
    assert.equal(own.headers["content-type"], "image/png");

    assert.equal((await officer.get(`/api/tickets/${ticket.id}/qr.png`)).status, 200);
    assert.equal((await councilOfficer.get(`/api/tickets/${ticket.id}/qr.png`)).status, 403);
    const otherStudent = await loginAs(app, "miguel.reyes@school.edu");
    assert.equal((await otherStudent.get(`/api/tickets/${ticket.id}/qr.png`)).status, 403);
  });
});

describe("Check-in", () => {
  let eventId, code;
  beforeEach(async () => {
    eventId = await approvedEvent();
    code = (await student.post(`/api/events/${eventId}/register`)).body.ticket.code;
  });

  test("first scan -> ok, second scan -> duplicate", async () => {
    const first = await officer.post("/api/org/checkin", { eventId, code });
    assert.equal(first.body.status, "ok");
    assert.equal(first.body.attendee.student.fullName, "Andrea Santos");
    assert.equal(first.body.stats.present, 1);

    const second = await officer.post("/api/org/checkin", { eventId, code });
    assert.equal(second.body.status, "duplicate");
    assert.equal(second.body.stats.present, 1);
  });

  test("codes are not case-sensitive (typed by hand)", async () => {
    const res = await officer.post("/api/org/checkin", { eventId, code: code.toLowerCase() });
    assert.equal(res.body.status, "ok");
  });

  test("fake code -> invalid", async () => {
    const res = await officer.post("/api/org/checkin", { eventId, code: "OERA-FAKE-0000" });
    assert.equal(res.body.status, "invalid");
  });

  test("ticket for another event -> wrong-event", async () => {
    const hackathon = eventByTitle(db, "Hackathon Orientation");
    const res = await officer.post("/api/org/checkin", { eventId: hackathon.id, code });
    assert.equal(res.body.status, "wrong-event");
    assert.equal(res.body.otherEventTitle, "Test Event");
  });

  test("advisers can't scan; other organizations can't use my event", async () => {
    assert.equal((await adviser.post("/api/org/checkin", { eventId, code })).status, 403);
    assert.equal((await councilOfficer.post("/api/org/checkin", { eventId, code })).status, 404);
  });

  test("can't check in to an event that isn't approved", async () => {
    const pendingId = (await officer.post("/api/org/events", eventBody())).body.event.id;
    assert.equal((await officer.post("/api/org/checkin", { eventId: pendingId, code })).status, 400);
  });

  test("student can't cancel after checking in", async () => {
    await officer.post("/api/org/checkin", { eventId, code });
    assert.equal((await student.delete(`/api/events/${eventId}/register`)).status, 400);
  });

  test("manual mark-present and undo (officers only)", async () => {
    const report = (await officer.get(`/api/org/events/${eventId}/report`)).body;
    const regId = report.attendees[0].id;

    assert.equal((await adviser.post(`/api/org/registrations/${regId}/manual`)).status, 403);
    const manual = await officer.post(`/api/org/registrations/${regId}/manual`);
    assert.equal(manual.body.attendee.checkInMethod, "manual");

    const undo = await officer.post(`/api/org/registrations/${regId}/undo`);
    assert.equal(undo.body.attendee.checkedInAt, null);
  });
});

describe("Reports", () => {
  test("report lists attendees with present / absent counts", async () => {
    const assembly = eventByTitle(db, "CSS General Assembly");
    const res = await adviser.get(`/api/org/events/${assembly.id}/report`);
    assert.equal(res.status, 200);
    const present = res.body.attendees.filter((a) => a.checkedInAt).length;
    assert.equal(res.body.event.stats.present, present);
    assert.equal(res.body.event.stats.absent, res.body.attendees.length - present);
  });

  test("students summary counts no-shows only for past events", async () => {
    const res = await adviser.get("/api/org/students");
    assert.equal(res.status, 200);
    const andrea = res.body.students.find((s) => s.fullName === "Andrea Santos");
    assert.ok(andrea.registered >= 3);
    for (const s of res.body.students) {
      assert.equal(s.attended + s.noShows + s.upcoming, s.registered);
    }
  });

  test("dashboard counts pending events for the adviser", async () => {
    const res = await adviser.get("/api/org/dashboard");
    assert.equal(res.body.counts.pending, 1);
    assert.equal(res.body.today.title, "CSS General Assembly");
  });

  test("students can't open organizer APIs", async () => {
    assert.equal((await student.get("/api/org/dashboard")).status, 403);
    assert.equal((await student.get("/api/org/students")).status, 403);
  });
});
