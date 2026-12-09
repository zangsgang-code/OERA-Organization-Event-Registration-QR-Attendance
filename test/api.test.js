/* ==========================================================================
   test/api.test.js — REST API basics: status codes, one error format,
   the CSV export, the request logger (fs callback) and the sample data
   ========================================================================== */

import "./env.js";
import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import { makeApp, request, loginAs, eventBody, eventByTitle } from "./helpers.js";
import { requestLogger } from "../src/middleware/logger.js";
import { sampleCounts } from "../src/db/seed.js";

let app, db;
beforeEach(async () => ({ app, db } = await makeApp()));

describe("status codes and the error format", () => {
  test("201 created, 200 read, 204 deleted, then 404", async () => {
    const officer = await loginAs(app, "officer@oera.edu");
    const created = await officer.post("/api/org/events", eventBody({ title: "Status Codes 101" }));
    assert.equal(created.status, 201);
    const id = created.body.event.id;
    assert.equal((await officer.get(`/api/org/events/${id}`)).status, 200);
    const gone = await officer.delete(`/api/org/events/${id}`);
    assert.equal(gone.status, 204);
    assert.equal(gone.text, "");
    const missing = await officer.get(`/api/org/events/${id}`);
    assert.equal(missing.status, 404);
    assert.deepEqual(missing.body, { error: "Event not found." });
  });

  test("400 for broken JSON and for invalid input, always { error, fields }", async () => {
    const officer = await loginAs(app, "officer@oera.edu");
    const broken = await officer.post("/api/org/events", "{ not json", { "content-type": "application/json" });
    assert.equal(broken.status, 400);
    assert.equal(broken.body.error, "Invalid JSON.");

    const invalid = await officer.post("/api/org/events", eventBody({ capacity: -3 }));
    assert.equal(invalid.status, 400);
    assert.equal(typeof invalid.body.error, "string");
    assert.equal(invalid.body.fields.capacity, "Capacity must be a whole number from 1 to 10,000.");
  });

  test("401 when not logged in, 403 for the wrong role, 409 for a duplicate", async () => {
    assert.equal((await request(app).post("/api/org/events", eventBody())).status, 401);
    const student = await loginAs(app, "student@oera.edu");
    assert.equal((await student.post("/api/org/events", eventBody())).status, 403);
    const hackathon = eventByTitle(db, "Hackathon Orientation");
    assert.equal((await student.post(`/api/events/${hackathon.id}/register`)).status, 409); // already registered in the sample data
  });

  test("unknown API path -> JSON 404", async () => {
    const res = await request(app).get("/api/does-not-exist");
    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { error: "Not found." });
  });
});

describe("CSV export endpoint", () => {
  test("GET /api/org/events/:id/report.csv downloads the attendance sheet", async () => {
    const officer = await loginAs(app, "officer@oera.edu");
    const workshop = eventByTitle(db, "Intro to Web Development Workshop");
    const res = await officer.get(`/api/org/events/${workshop.id}/report.csv`);
    assert.equal(res.status, 200);
    assert.match(res.headers["content-type"], /text\/csv/);
    assert.match(res.headers["content-disposition"], /intro-to-web-development-workshop-.*-attendance\.csv/);
    const lines = res.text.trim().split("\r\n");
    assert.equal(lines.length, 1 + 18); // header + 18 registered students
    assert.equal(lines.filter((l) => l.includes('"Present"')).length, 13);
    assert.equal(lines.filter((l) => l.includes('"No-show"')).length, 5);
  });

  test("another organization's report is a 404", async () => {
    const council = await loginAs(app, "council@oera.edu");
    const workshop = eventByTitle(db, "Intro to Web Development Workshop");
    assert.equal((await council.get(`/api/org/events/${workshop.id}/report.csv`)).status, 404);
  });
});

describe("request logger middleware (fs.appendFile with a callback)", () => {
  test("writes one line per request to the log file", async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "oera-log-")), "access.log");
    const mini = express();
    mini.use(requestLogger({ file, quiet: true }));
    mini.get("/api/ping", (req, res) => res.json({ pong: true }));
    const server = await new Promise((resolve) => { const s = mini.listen(0, "127.0.0.1", () => resolve(s)); });
    await fetch(`http://127.0.0.1:${server.address().port}/api/ping?x=1`);
    server.close();

    // appendFile is asynchronous: wait until the callback has written the line
    let content = "";
    for (let i = 0; i < 50 && !content; i++) {
      await new Promise((r) => setTimeout(r, 10));
      content = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    }
    assert.match(content, /^\S+ GET \/api\/ping 200 \d+ms\n$/);
  });
});

describe("sample data (seed)", () => {
  test("at least 20 users per role and 20 rows in every main table", () => {
    const c = sampleCounts(db);
    for (const role of ["student", "officer", "adviser"]) assert.ok(c.roles[role] >= 20, `${role}: ${c.roles[role]}`);
    assert.ok(c.organizations >= 20);
    assert.ok(c.events >= 20);
    assert.ok(c.registrations >= 20);
  });

  test("passwords are stored hashed, never as plain text", () => {
    const rows = db.prepare("SELECT password_hash FROM users").all();
    assert.ok(rows.every((r) => r.password_hash.startsWith("$2") && r.password_hash !== "demo1234"));
  });

  test("a sample officer and adviser of another organization can log in", async () => {
    const adviser = await loginAs(app, "teresa.abad@oera.edu");
    const dash = await adviser.get("/api/org/dashboard");
    assert.equal(dash.status, 200);
    assert.ok(dash.body.counts.events >= 1);
    const officer = await loginAs(app, "ivan.mangubat@oera.edu");
    assert.equal((await officer.get("/api/org/events")).body.events[0].title, "Coastal Clean-Up Drive");
  });
});
