/* ==========================================================================
   checkin.test.js — registration, QR tickets, check-in and reports
   ========================================================================== */

const { request, makeApp, loginAs, eventBody, eventByTitle } = require("./helpers");

let app, db, officer, adviser, student, councilOfficer;
beforeEach(async () => {
  ({ app, db } = makeApp());
  officer = await loginAs(app, "officer@oera.edu");
  adviser = await loginAs(app, "adviser@oera.edu");
  councilOfficer = await loginAs(app, "council@oera.edu");
  student = await loginAs(app, "student@oera.edu");
});

// Officer creates + adviser approves an event, returns its id
async function approvedEvent(overrides = {}) {
  const id = (await officer.post("/api/org/events").send(eventBody(overrides))).body.event.id;
  await adviser.post(`/api/org/events/${id}/review`).send({ decision: "approve" });
  return id;
}

describe("Registering", () => {
  test("student gets a ticket with a random OERA code", async () => {
    const id = await approvedEvent();
    const res = await student.post(`/api/events/${id}/register`);
    expect(res.status).toBe(201);
    expect(res.body.ticket.code).toMatch(/^OERA-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  });

  test("can't register twice", async () => {
    const id = await approvedEvent();
    await student.post(`/api/events/${id}/register`);
    expect((await student.post(`/api/events/${id}/register`)).status).toBe(409);
  });

  test("can't register when the event is full", async () => {
    const id = await approvedEvent({ capacity: 1 });
    await student.post(`/api/events/${id}/register`);
    const other = await loginAs(app, "miguel.reyes@school.edu");
    const res = await other.post(`/api/events/${id}/register`);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/full/);
  });

  test("only students can register", async () => {
    const id = await approvedEvent();
    expect((await officer.post(`/api/events/${id}/register`)).status).toBe(403);
    expect((await request(app).post(`/api/events/${id}/register`)).status).toBe(401);
  });

  test("student can cancel before check-in", async () => {
    const id = await approvedEvent();
    await student.post(`/api/events/${id}/register`);
    expect((await student.delete(`/api/events/${id}/register`)).status).toBe(200);
    expect((await student.get(`/api/events/${id}`)).body.ticket).toBeNull();
  });

  test("My Tickets lists tickets with a summary", async () => {
    const res = await student.get("/api/tickets/mine");
    expect(res.status).toBe(200);
    expect(res.body.tickets.length).toBe(res.body.summary.registered);
    expect(res.body.summary.attended).toBeGreaterThan(0);
  });
});

describe("QR code image", () => {
  test("owner and staff of the organization can load it; others can't", async () => {
    const id = await approvedEvent();
    const { ticket } = (await student.post(`/api/events/${id}/register`)).body;

    const own = await student.get(`/api/tickets/${ticket.id}/qr.png`);
    expect(own.status).toBe(200);
    expect(own.headers["content-type"]).toBe("image/png");

    expect((await officer.get(`/api/tickets/${ticket.id}/qr.png`)).status).toBe(200);
    expect((await councilOfficer.get(`/api/tickets/${ticket.id}/qr.png`)).status).toBe(403);
    const otherStudent = await loginAs(app, "miguel.reyes@school.edu");
    expect((await otherStudent.get(`/api/tickets/${ticket.id}/qr.png`)).status).toBe(403);
  });
});

describe("Check-in", () => {
  let eventId, code;
  beforeEach(async () => {
    eventId = await approvedEvent();
    code = (await student.post(`/api/events/${eventId}/register`)).body.ticket.code;
  });

  test("first scan -> ok, second scan -> duplicate", async () => {
    const first = await officer.post("/api/org/checkin").send({ eventId, code });
    expect(first.body.status).toBe("ok");
    expect(first.body.attendee.student.fullName).toBe("Andrea Santos");
    expect(first.body.stats.present).toBe(1);

    const second = await officer.post("/api/org/checkin").send({ eventId, code });
    expect(second.body.status).toBe("duplicate");
    expect(second.body.stats.present).toBe(1);
  });

  test("codes are not case-sensitive (typed by hand)", async () => {
    const res = await officer.post("/api/org/checkin").send({ eventId, code: code.toLowerCase() });
    expect(res.body.status).toBe("ok");
  });

  test("fake code -> invalid", async () => {
    const res = await officer.post("/api/org/checkin").send({ eventId, code: "OERA-FAKE-0000" });
    expect(res.body.status).toBe("invalid");
  });

  test("ticket for another event -> wrong-event", async () => {
    const hackathon = eventByTitle(db, "Hackathon Orientation");
    const res = await officer.post("/api/org/checkin").send({ eventId: hackathon.id, code });
    expect(res.body.status).toBe("wrong-event");
    expect(res.body.otherEventTitle).toBe("Test Event");
  });

  test("advisers can't scan; other organizations can't use my event", async () => {
    expect((await adviser.post("/api/org/checkin").send({ eventId, code })).status).toBe(403);
    expect((await councilOfficer.post("/api/org/checkin").send({ eventId, code })).status).toBe(404);
  });

  test("can't check in to an event that isn't approved", async () => {
    const pendingId = (await officer.post("/api/org/events").send(eventBody())).body.event.id;
    expect((await officer.post("/api/org/checkin").send({ eventId: pendingId, code })).status).toBe(400);
  });

  test("student can't cancel after checking in", async () => {
    await officer.post("/api/org/checkin").send({ eventId, code });
    expect((await student.delete(`/api/events/${eventId}/register`)).status).toBe(400);
  });

  test("manual mark-present and undo (officers only)", async () => {
    const report = (await officer.get(`/api/org/events/${eventId}/report`)).body;
    const regId = report.attendees[0].id;

    expect((await adviser.post(`/api/org/registrations/${regId}/manual`)).status).toBe(403);
    const manual = await officer.post(`/api/org/registrations/${regId}/manual`);
    expect(manual.body.attendee.checkInMethod).toBe("manual");

    const undo = await officer.post(`/api/org/registrations/${regId}/undo`);
    expect(undo.body.attendee.checkedInAt).toBeNull();
  });
});

describe("Reports", () => {
  test("report lists attendees with present / absent counts", async () => {
    const assembly = eventByTitle(db, "CSS General Assembly");
    const res = await adviser.get(`/api/org/events/${assembly.id}/report`);
    expect(res.status).toBe(200);
    const present = res.body.attendees.filter((a) => a.checkedInAt).length;
    expect(res.body.event.stats.present).toBe(present);
    expect(res.body.event.stats.absent).toBe(res.body.attendees.length - present);
  });

  test("students summary counts no-shows only for past events", async () => {
    const res = await adviser.get("/api/org/students");
    expect(res.status).toBe(200);
    const andrea = res.body.students.find((s) => s.fullName === "Andrea Santos");
    expect(andrea.registered).toBeGreaterThanOrEqual(3);
    for (const s of res.body.students) {
      expect(s.attended + s.noShows + s.upcoming).toBe(s.registered);
    }
  });

  test("dashboard counts pending events for the adviser", async () => {
    const res = await adviser.get("/api/org/dashboard");
    expect(res.body.counts.pending).toBe(1);
    expect(res.body.today.title).toBe("CSS General Assembly");
  });

  test("students can't open organizer APIs", async () => {
    expect((await student.get("/api/org/dashboard")).status).toBe(403);
    expect((await student.get("/api/org/students")).status).toBe(403);
  });
});
