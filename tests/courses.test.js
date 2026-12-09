/* ==========================================================================
   courses.test.js — course-exclusive events
   An event can be open to all courses, or only to some courses. Everybody
   can see it, but only students of those courses can register.
   ========================================================================== */

const fs = require("fs");
const os = require("os");
const path = require("path");
const Database = require("better-sqlite3");
const { request, makeApp, loginAs, eventBody, eventByTitle } = require("./helpers");
const { openDatabase } = require("../src/db");
const Courses = require("../public/js/courses.js");
const { COURSES } = require("../src/utils");

let app, db, officer, adviser, bscs, bsit;
beforeEach(async () => {
  ({ app, db } = makeApp());
  officer = await loginAs(app, "officer@oera.edu");
  adviser = await loginAs(app, "adviser@oera.edu");
  bscs = await loginAs(app, "student@oera.edu");          // Andrea Santos — BSCS
  bsit = await loginAs(app, "miguel.reyes@school.edu");   // Miguel Reyes — BSIT
});

// Officer creates + adviser approves, returns the event
async function approved(body) {
  const created = await officer.post("/api/org/events").send(eventBody(body));
  expect(created.status).toBe(201);
  const res = await adviser.post(`/api/org/events/${created.body.event.id}/review`).send({ decision: "approve" });
  return res.body.event;
}

describe("Creating a course-exclusive event", () => {
  test("open to all courses is the default", async () => {
    const res = await officer.post("/api/org/events").send(eventBody());
    expect(res.body.event.allowedCourses).toEqual([]);
  });

  test("saves the chosen courses (in course-list order, no duplicates)", async () => {
    const res = await officer.post("/api/org/events")
      .send(eventBody({ audience: "courses", courses: ["BSIT", "BSCS", "BSIT"] }));
    expect(res.status).toBe(201);
    expect(res.body.event.allowedCourses).toEqual(["BSCS", "BSIT"]);
  });

  test("'specific courses' needs at least one known course", async () => {
    const none = await officer.post("/api/org/events").send(eventBody({ audience: "courses", courses: [] }));
    expect(none.status).toBe(400);
    expect(none.body.fields.courses).toBeDefined();

    const unknown = await officer.post("/api/org/events").send(eventBody({ audience: "courses", courses: ["BSXYZ"] }));
    expect(unknown.status).toBe(400);
    expect(unknown.body.fields.courses).toBeDefined();
  });

  test("courses are ignored when the event is open to all", async () => {
    const res = await officer.post("/api/org/events").send(eventBody({ audience: "all", courses: ["BSIT"] }));
    expect(res.body.event.allowedCourses).toEqual([]);
  });
});

describe("Students and course-exclusive events", () => {
  test("everyone can see the event and which courses it is for", async () => {
    const e = await approved({ title: "BSIT Night", audience: "courses", courses: ["BSIT"] });
    for (const viewer of [request(app), bscs, bsit]) {
      const list = (await viewer.get("/api/events")).body.events;
      expect(list.find((x) => x.id === e.id).allowedCourses).toEqual(["BSIT"]);
    }
    expect((await bscs.get(`/api/events/${e.id}`)).status).toBe(200);
  });

  test("a student of another course can't register; a student of the course can", async () => {
    const e = await approved({ title: "BSIT Night", audience: "courses", courses: ["BSIT"] });

    const blocked = await bscs.post(`/api/events/${e.id}/register`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error).toMatch(/only for BSIT students/);

    expect((await bsit.post(`/api/events/${e.id}/register`)).status).toBe(201);
  });

  test("an event for several courses accepts each of them", async () => {
    const e = await approved({ audience: "courses", courses: ["BSCS", "BSIT"] });
    expect((await bscs.post(`/api/events/${e.id}/register`)).status).toBe(201);
    expect((await bsit.post(`/api/events/${e.id}/register`)).status).toBe(201);
  });

  test("opening the event to all courses lets everyone register", async () => {
    const e = await approved({ title: "Soon Open", audience: "courses", courses: ["BSIT"] });
    expect((await bscs.post(`/api/events/${e.id}/register`)).status).toBe(403);

    const edited = await officer.put(`/api/org/events/${e.id}`).send(eventBody({ title: "Soon Open", audience: "all" }));
    expect(edited.body.event.allowedCourses).toEqual([]);
    expect(edited.body.event.status).toBe("approved");
    expect((await bscs.post(`/api/events/${e.id}/register`)).status).toBe(201);
  });

  test("the seeded demo event is BSIT-only", async () => {
    const lab = eventByTitle(db, "Networking Fundamentals Lab");
    expect(lab.allowed_courses).toBe("BSIT");
    expect((await bscs.post(`/api/events/${lab.id}/register`)).status).toBe(403);
    expect((await bsit.post(`/api/events/${lab.id}/register`)).status).toBe(201);
  });

  test("the adviser's 'needs review' e-mail says who the event is for", async () => {
    const { app: app2, mailer } = makeApp();
    const off = await loginAs(app2, "officer@oera.edu");
    await off.post("/api/org/events").send(eventBody({ title: "Mail Me", audience: "courses", courses: ["BSIS"] }));
    await new Promise((r) => setImmediate(r));
    expect(mailer.outbox[0].text).toContain("Open to: BSIS students only");
  });
});

describe("The course list", () => {
  const signUp = (extra) => request.agent(app).post("/api/auth/signup/student").send({
    fullName: "Juan Dela Cruz", studentNo: "2024-77777", email: "juan@school.edu",
    course: "BSN", yearLevel: 1, password: "Secret123", ...extra,
  });

  test("the server and the browser use the same list, with more programs than before", () => {
    expect(COURSES).toEqual(Courses.CODES);
    expect(COURSES).toEqual(expect.arrayContaining(["BSCS", "BSIT", "BSIS", "BSEMC", "BSN", "BSA", "BSEd", "Other"]));
    expect(new Set(COURSES).size).toBe(COURSES.length);          // no duplicates
    expect(COURSES.every((c) => c.length <= 20 && !c.includes(","))).toBe(true); // fits the database
    expect(COURSES[COURSES.length - 1]).toBe("Other");
  });

  test("students can sign up with one of the new programs", async () => {
    const res = await signUp();
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ course: "BSN", courseOther: null });
  });

  test("'Other' needs the course typed in", async () => {
    const missing = await signUp({ course: "Other" });
    expect(missing.status).toBe(400);
    expect(missing.body.fields.courseOther).toBe("Please specify your course.");

    const agent = request.agent(app);
    const ok = await agent.post("/api/auth/signup/student").send({
      fullName: "Juan Dela Cruz", studentNo: "2024-77777", email: "juan@school.edu",
      course: "Other", courseOther: "  BS Marine Biology ", yearLevel: 1, password: "Secret123",
    });
    expect(ok.status).toBe(201);
    expect(ok.body.user).toMatchObject({ course: "Other", courseOther: "BS Marine Biology" });
    expect((await agent.get("/api/auth/me")).body.user.courseOther).toBe("BS Marine Biology");
  });

  test("a typed course is only kept when 'Other' is picked", async () => {
    const res = await signUp({ courseOther: "Something" });
    expect(res.body.user).toMatchObject({ course: "BSN", courseOther: null });
  });

  test("events can be exclusive to a new program, and 'Other' students show their typed course", async () => {
    const nurse = request.agent(app);
    await nurse.post("/api/auth/signup/student").send({
      fullName: "Nina Nurse", studentNo: "2024-55555", email: "nina@school.edu",
      course: "BSN", yearLevel: 2, password: "Secret123" });
    const other = request.agent(app);
    await other.post("/api/auth/signup/student").send({
      fullName: "Oscar Other", studentNo: "2024-66666", email: "oscar@school.edu",
      course: "Other", courseOther: "BS Fisheries", yearLevel: 3, password: "Secret123" });

    const e = await approved({ title: "Nursing Skills Day", audience: "courses", courses: ["BSN", "Other"] });
    expect(e.allowedCourses).toEqual(["BSN", "Other"]);
    expect((await bscs.post(`/api/events/${e.id}/register`)).status).toBe(403);
    expect((await nurse.post(`/api/events/${e.id}/register`)).status).toBe(201);
    expect((await other.post(`/api/events/${e.id}/register`)).status).toBe(201);

    const { students } = (await officer.get("/api/org/students")).body;
    expect(students.find((x) => x.fullName === "Oscar Other")).toMatchObject({ course: "Other", courseOther: "BS Fisheries" });
    const report = await officer.get(`/api/org/events/${e.id}/report`);
    const oscar = report.body.attendees.find((a) => a.student.fullName === "Oscar Other");
    expect(oscar.student).toMatchObject({ course: "Other", courseOther: "BS Fisheries" });
  });
});

describe("Upgrading an existing database", () => {
  test("a users table from before 'Other' gets the course_other column", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "oera-")), "old-users.db");
    const old = new Database(file);
    old.exec(`
      CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT NOT NULL, full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, organization_id INTEGER, position TEXT,
        student_no TEXT UNIQUE, course TEXT, year_level INTEGER, created_at TEXT NOT NULL DEFAULT 'x');
      INSERT INTO users (role, full_name, email, password_hash, student_no, course, year_level)
        VALUES ('student', 'Old Student', 'old@school.edu', 'x', '2020-1', 'Other', 4);`);
    old.close();

    const upgraded = openDatabase(file);
    const row = upgraded.prepare("SELECT full_name, course, course_other FROM users").get();
    expect(row).toEqual({ full_name: "Old Student", course: "Other", course_other: null });
    upgraded.close();
  });

  test("a database from before this feature gets the new column and keeps its data", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "oera-")), "old.db");
    // Build an "old" events table without allowed_courses
    const old = new Database(file);
    old.exec(`
      CREATE TABLE organizations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL DEFAULT 'x');
      CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, organization_id INTEGER NOT NULL, title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '', venue TEXT NOT NULL, date TEXT NOT NULL, start_time TEXT NOT NULL,
        end_time TEXT NOT NULL, capacity INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', review_note TEXT,
        reviewed_by INTEGER, reviewed_at TEXT, created_by INTEGER, created_at TEXT NOT NULL DEFAULT 'x', updated_at TEXT NOT NULL DEFAULT 'x');
      INSERT INTO organizations (name) VALUES ('Old Club');
      INSERT INTO events (organization_id, title, venue, date, start_time, end_time, capacity)
        VALUES (1, 'Old Event', 'Hall', '2030-01-01', '09:00', '10:00', 10);`);
    old.close();

    const upgraded = openDatabase(file);
    const cols = upgraded.prepare("PRAGMA table_info(events)").all().map((c) => c.name);
    expect(cols).toContain("allowed_courses");
    const row = upgraded.prepare("SELECT title, allowed_courses FROM events").get();
    expect(row).toEqual({ title: "Old Event", allowed_courses: null }); // old events stay open to all
    upgraded.close();

    // Opening again is safe (migration runs only once)
    expect(() => openDatabase(file).close()).not.toThrow();
  });
});
