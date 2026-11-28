/* ==========================================================================
   events.test.js — event visibility, permissions and the approval workflow
   ========================================================================== */

const { request, makeApp, loginAs, eventBody, eventByTitle } = require("./helpers");
const { isoDate } = require("../src/utils");

let app, db, officer, adviser, student, otherAdviser;
beforeEach(async () => {
  ({ app, db } = makeApp());
  officer = await loginAs(app, "officer@oera.edu");          // Computer Science Society
  adviser = await loginAs(app, "adviser@oera.edu");          // Computer Science Society
  otherAdviser = await loginAs(app, "council.adviser@oera.edu"); // Student Council
  student = await loginAs(app, "student@oera.edu");
});

describe("Public event list", () => {
  test("shows only approved events from today onward", async () => {
    const res = await request(app).get("/api/events");
    expect(res.status).toBe(200);
    const titles = res.body.events.map((e) => e.title);
    expect(titles).toContain("CSS General Assembly");             // today
    expect(titles).not.toContain("Intro to Web Development Workshop"); // ended
    expect(titles).not.toContain("Cybersecurity Awareness Talk");  // pending
    expect(titles).not.toContain("Esports Night");                 // rejected
    res.body.events.forEach((e) => expect(e.status).toBe("approved"));
  });

  test("a pending event is hidden from students but visible to its own staff", async () => {
    const pending = eventByTitle(db, "Cybersecurity Awareness Talk");
    expect((await request(app).get(`/api/events/${pending.id}`)).status).toBe(404);
    expect((await student.get(`/api/events/${pending.id}`)).status).toBe(404);
    expect((await adviser.get(`/api/events/${pending.id}`)).status).toBe(200);
    expect((await otherAdviser.get(`/api/events/${pending.id}`)).status).toBe(404);
  });

  test("marks events the student registered for", async () => {
    const res = await student.get("/api/events");
    const hackathon = res.body.events.find((e) => e.title === "Hackathon Orientation");
    expect(hackathon.isRegistered).toBe(true);
  });
});

describe("Who can create events", () => {
  test("officer creates -> status is pending", async () => {
    const res = await officer.post("/api/org/events").send(eventBody());
    expect(res.status).toBe(201);
    expect(res.body.event.status).toBe("pending");
    expect(res.body.event.organization.name).toBe("Computer Science Society");
  });

  test("adviser and student cannot create events", async () => {
    expect((await adviser.post("/api/org/events").send(eventBody())).status).toBe(403);
    expect((await student.post("/api/org/events").send(eventBody())).status).toBe(403);
    expect((await request(app).post("/api/org/events").send(eventBody())).status).toBe(401);
  });

  test("validates the form", async () => {
    const res = await officer.post("/api/org/events").send(eventBody({ title: "", endTime: "08:00", capacity: 0 }));
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.fields)).toEqual(expect.arrayContaining(["title", "endTime", "capacity"]));
  });

  test("cannot create an event in the past", async () => {
    const res = await officer.post("/api/org/events").send(eventBody({ date: isoDate(-1) }));
    expect(res.status).toBe(400);
  });

  test("staff only see their own organization's events", async () => {
    const res = await otherAdviser.get("/api/org/events");
    res.body.events.forEach((e) => expect(e.organization.name).toBe("Student Council"));
  });
});

describe("Adviser approval workflow", () => {
  let eventId;
  beforeEach(async () => {
    eventId = (await officer.post("/api/org/events").send(eventBody({ title: "Bootcamp" }))).body.event.id;
  });

  test("only an adviser of the same organization can review", async () => {
    expect((await officer.post(`/api/org/events/${eventId}/review`).send({ decision: "approve" })).status).toBe(403);
    expect((await otherAdviser.post(`/api/org/events/${eventId}/review`).send({ decision: "approve" })).status).toBe(404);
  });

  test("approve -> students can see and register", async () => {
    expect((await student.post(`/api/events/${eventId}/register`)).status).toBe(404); // not approved yet

    const res = await adviser.post(`/api/org/events/${eventId}/review`).send({ decision: "approve" });
    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ status: "approved", reviewedBy: "Prof. Maria Lopez" });

    const list = await request(app).get("/api/events");
    expect(list.body.events.map((e) => e.title)).toContain("Bootcamp");
    expect((await student.post(`/api/events/${eventId}/register`)).status).toBe(201);
  });

  test("reject needs a reason, then officer edits -> back to pending", async () => {
    const noReason = await adviser.post(`/api/org/events/${eventId}/review`).send({ decision: "reject" });
    expect(noReason.status).toBe(400);

    const rejected = await adviser.post(`/api/org/events/${eventId}/review`).send({ decision: "reject", note: "Add the speaker please" });
    expect(rejected.body.event).toMatchObject({ status: "rejected", reviewNote: "Add the speaker please" });

    const edited = await officer.put(`/api/org/events/${eventId}`).send(eventBody({ title: "Bootcamp (with speaker)" }));
    expect(edited.body.event.status).toBe("pending");
    expect(edited.body.event.reviewNote).toBeNull();
  });

  test("an event can only be reviewed once while pending", async () => {
    await adviser.post(`/api/org/events/${eventId}/review`).send({ decision: "approve" });
    const again = await adviser.post(`/api/org/events/${eventId}/review`).send({ decision: "reject", note: "changed my mind" });
    expect(again.status).toBe(400);
  });
});

describe("Editing and deleting", () => {
  test("capacity can't go below current registrations", async () => {
    const hackathon = eventByTitle(db, "Hackathon Orientation"); // 11 registered
    const res = await officer.put(`/api/org/events/${hackathon.id}`).send(eventBody({ date: hackathon.date, capacity: 5 }));
    expect(res.status).toBe(400);
    expect(res.body.fields.capacity).toBeDefined();
  });

  test("events with check-ins can't be deleted (keeps attendance history)", async () => {
    const assembly = eventByTitle(db, "CSS General Assembly");
    expect((await officer.delete(`/api/org/events/${assembly.id}`)).status).toBe(400);
  });

  test("an event without check-ins can be deleted", async () => {
    const hackathon = eventByTitle(db, "Hackathon Orientation");
    expect((await officer.delete(`/api/org/events/${hackathon.id}`)).status).toBe(200);
    expect(eventByTitle(db, "Hackathon Orientation")).toBeUndefined();
  });
});
