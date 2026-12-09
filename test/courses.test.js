/* ==========================================================================
   courses.test.js — course-exclusive events
   An event can be open to all courses, or only to some courses. Everybody
   can see it, but only students of those courses can register.
   ========================================================================== */

import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import Database from "better-sqlite3";
import { request, makeApp, loginAs, eventBody, eventByTitle, assertFields } from "./helpers.js";
import { openDatabase } from "../src/db/database.js";
import { COURSES, COURSE_GROUPS, coursesBrowserScript } from "../src/utils/courses.js";

let app, db, officer, adviser, bscs, bsit;
beforeEach(async () => {
  ({ app, db } = await makeApp());
  officer = await loginAs(app, "officer@oera.edu");
  adviser = await loginAs(app, "adviser@oera.edu");
  bscs = await loginAs(app, "student@oera.edu");          // Andrea Santos — BSCS
  bsit = await loginAs(app, "miguel.reyes@school.edu");   // Miguel Reyes — BSIT
});

// Officer creates + adviser approves, returns the event
async function approved(body) {
  const created = await officer.post("/api/org/events", eventBody(body));
  assert.equal(created.status, 201);
  const res = await adviser.post(`/api/org/events/${created.body.event.id}/review`, { decision: "approve" });
  return res.body.event;
}

describe("Creating a course-exclusive event", () => {
  test("open to all courses is the default", async () => {
    const res = await officer.post("/api/org/events", eventBody());
    assert.deepEqual(res.body.event.allowedCourses, []);
  });

  test("saves the chosen courses (in course-list order, no duplicates)", async () => {
    const res = await officer.post("/api/org/events", eventBody({ audience: "courses", courses: ["BSIT", "BSCS", "BSIT"] }));
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.event.allowedCourses, ["BSCS", "BSIT"]);
  });

  test("'specific courses' needs at least one known course", async () => {
    const none = await officer.post("/api/org/events", eventBody({ audience: "courses", courses: [] }));
    assert.equal(none.status, 400);
    assert.notEqual(none.body.fields.courses, undefined);

    const unknown = await officer.post("/api/org/events", eventBody({ audience: "courses", courses: ["BSXYZ"] }));
    assert.equal(unknown.status, 400);
    assert.notEqual(unknown.body.fields.courses, undefined);
  });

  test("courses are ignored when the event is open to all", async () => {
    const res = await officer.post("/api/org/events", eventBody({ audience: "all", courses: ["BSIT"] }));
    assert.deepEqual(res.body.event.allowedCourses, []);
  });
});

describe("Students and course-exclusive events", () => {
  test("everyone can see the event and which courses it is for", async () => {
    const e = await approved({ title: "BSIT Night", audience: "courses", courses: ["BSIT"] });
    for (const viewer of [request(app), bscs, bsit]) {
      const list = (await viewer.get("/api/events")).body.events;
      assert.deepEqual(list.find((x) => x.id === e.id).allowedCourses, ["BSIT"]);
    }
    assert.equal((await bscs.get(`/api/events/${e.id}`)).status, 200);
  });

  test("a student of another course can't register; a student of the course can", async () => {
    const e = await approved({ title: "BSIT Night", audience: "courses", courses: ["BSIT"] });

    const blocked = await bscs.post(`/api/events/${e.id}/register`);
    assert.equal(blocked.status, 403);
    assert.match(blocked.body.error, /only for BSIT students/);

    assert.equal((await bsit.post(`/api/events/${e.id}/register`)).status, 201);
  });

  test("an event for several courses accepts each of them", async () => {
    const e = await approved({ audience: "courses", courses: ["BSCS", "BSIT"] });
    assert.equal((await bscs.post(`/api/events/${e.id}/register`)).status, 201);
    assert.equal((await bsit.post(`/api/events/${e.id}/register`)).status, 201);
  });

  test("opening the event to all courses lets everyone register", async () => {
    const e = await approved({ title: "Soon Open", audience: "courses", courses: ["BSIT"] });
    assert.equal((await bscs.post(`/api/events/${e.id}/register`)).status, 403);

    const edited = await officer.put(`/api/org/events/${e.id}`, eventBody({ title: "Soon Open", audience: "all" }));
    assert.deepEqual(edited.body.event.allowedCourses, []);
    assert.equal(edited.body.event.status, "approved");
    assert.equal((await bscs.post(`/api/events/${e.id}/register`)).status, 201);
  });

  test("the seeded demo event is BSIT-only", async () => {
    const lab = eventByTitle(db, "Networking Fundamentals Lab");
    assert.equal(lab.allowed_courses, "BSIT");
    assert.equal((await bscs.post(`/api/events/${lab.id}/register`)).status, 403);
    assert.equal((await bsit.post(`/api/events/${lab.id}/register`)).status, 201);
  });

  test("the adviser's 'needs review' e-mail says who the event is for", async () => {
    const { app: app2, mailer } = await makeApp();
    const off = await loginAs(app2, "officer@oera.edu");
    await off.post("/api/org/events", eventBody({ title: "Mail Me", audience: "courses", courses: ["BSIS"] }));
    await new Promise((r) => setImmediate(r));
    assert.ok(mailer.outbox[0].text.includes("Open to: BSIS students only"));
  });
});

describe("The course list", () => {
  const signUp = (extra) => request(app).post("/api/auth/signup/student", {
    fullName: "Juan Dela Cruz", studentNo: "2024-77777", email: "juan@school.edu",
    course: "BSN", yearLevel: 1, password: "Secret123", ...extra,
  });

  test("the server and the browser use the same list, with more programs than before", () => {
    // the browser gets its list from the same module (GET /js/courses.js)
    const browser = {};
    vm.runInNewContext(coursesBrowserScript(), { window: browser });
    const plain = JSON.parse(JSON.stringify(browser.Courses)); // arrays from the vm -> normal arrays
    assert.deepEqual(plain.CODES, COURSES);
    assert.deepEqual(plain.GROUPS.flatMap((g) => g.courses.map(([code]) => code)), COURSES);
    for (const code of ["BSCS", "BSIT", "BSIS", "BSEMC", "BSN", "BSA", "BSEd", "Other"]) assert.ok(COURSES.includes(code), code);
    assert.equal(COURSE_GROUPS.length, 8);
    assert.equal(new Set(COURSES).size, COURSES.length);          // no duplicates
    assert.equal(COURSES.every((c) => c.length <= 20 && !c.includes(",")), true); // fits the database
    assert.equal(COURSES[COURSES.length - 1], "Other");
  });

  test("students can sign up with one of the new programs", async () => {
    const res = await signUp();
    assert.equal(res.status, 201);
    assertFields(res.body.user, { course: "BSN", courseOther: null });
  });

  test("'Other' needs the course typed in", async () => {
    const missing = await signUp({ course: "Other" });
    assert.equal(missing.status, 400);
    assert.equal(missing.body.fields.courseOther, "Please specify your course.");

    const agent = request(app);
    const ok = await agent.post("/api/auth/signup/student", {
      fullName: "Juan Dela Cruz", studentNo: "2024-77777", email: "juan@school.edu",
      course: "Other", courseOther: "  BS Marine Biology ", yearLevel: 1, password: "Secret123",
    });
    assert.equal(ok.status, 201);
    assertFields(ok.body.user, { course: "Other", courseOther: "BS Marine Biology" });
    assert.equal((await agent.get("/api/auth/me")).body.user.courseOther, "BS Marine Biology");
  });

  test("a typed course is only kept when 'Other' is picked", async () => {
    const res = await signUp({ courseOther: "Something" });
    assertFields(res.body.user, { course: "BSN", courseOther: null });
  });

  test("events can be exclusive to a new program, and 'Other' students show their typed course", async () => {
    const nurse = request(app);
    await nurse.post("/api/auth/signup/student", {
      fullName: "Nina Nurse", studentNo: "2024-55555", email: "nina@school.edu",
      course: "BSN", yearLevel: 2, password: "Secret123" });
    const other = request(app);
    await other.post("/api/auth/signup/student", {
      fullName: "Oscar Other", studentNo: "2024-66666", email: "oscar@school.edu",
      course: "Other", courseOther: "BS Fisheries", yearLevel: 3, password: "Secret123" });

    const e = await approved({ title: "Nursing Skills Day", audience: "courses", courses: ["BSN", "Other"] });
    assert.deepEqual(e.allowedCourses, ["BSN", "Other"]);
    assert.equal((await bscs.post(`/api/events/${e.id}/register`)).status, 403);
    assert.equal((await nurse.post(`/api/events/${e.id}/register`)).status, 201);
    assert.equal((await other.post(`/api/events/${e.id}/register`)).status, 201);

    const { students } = (await officer.get("/api/org/students")).body;
    assertFields(students.find((x) => x.fullName === "Oscar Other"), { course: "Other", courseOther: "BS Fisheries" });
    const report = await officer.get(`/api/org/events/${e.id}/report`);
    const oscar = report.body.attendees.find((a) => a.student.fullName === "Oscar Other");
    assertFields(oscar.student, { course: "Other", courseOther: "BS Fisheries" });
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
    assert.deepEqual(row, { full_name: "Old Student", course: "Other", course_other: null });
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
    assert.ok(cols.includes("allowed_courses"));
    const row = upgraded.prepare("SELECT title, allowed_courses FROM events").get();
    assert.deepEqual(row, { title: "Old Event", allowed_courses: null }); // old events stay open to all
    upgraded.close();

    // Opening again is safe (migration runs only once)
    assert.doesNotThrow(() => openDatabase(file).close());
  });
});
