/* ==========================================================================
   pages.test.js — which HTML pages each role can open
   ========================================================================== */

import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { request, makeApp, loginAs } from "./helpers.js";

let app;
beforeEach(async () => ({ app } = await makeApp()));

describe("Public pages", () => {
  for (const url of ["/", "/login", "/signup", "/organizer", "/organizer/signup", "/events/1", "/architecture", "/compare"]) {
    test(`${url} loads for guests`, async () => {
      const res = await request(app).get(url);
      assert.equal(res.status, 200);
      assert.match(res.headers["content-type"], /html/);
    });
  }

  test("unknown page -> 404 page; unknown API -> JSON 404", async () => {
    assert.equal((await request(app).get("/nope")).status, 404);
    const api = await request(app).get("/api/nope");
    assert.equal(api.status, 404);
    assert.notEqual(api.body.error, undefined);
  });

  test("health check for Render", async () => {
    const { status, body } = await request(app).get("/api/health");
    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.equal(typeof body.uptime, "number");
  });
});

describe("Guests are sent to the right login page", () => {
  test("student pages -> /login", async () => {
    const res = await request(app).get("/my-tickets");
    assert.equal(res.status, 302);
    assert.equal(res.headers.location, "/login?next=%2Fmy-tickets");
  });

  test("organizer pages -> /organizer", async () => {
    const res = await request(app).get("/organizer/reports");
    assert.equal(res.status, 302);
    assert.equal(res.headers.location, "/organizer?next=%2Forganizer%2Freports");
  });
});

describe("Role-based page access", () => {
  test("student can't open organizer pages", async () => {
    const student = await loginAs(app, "student@oera.edu");
    assert.equal((await student.get("/my-tickets")).status, 200);
    const res = await student.get("/organizer/dashboard");
    assert.equal(res.headers.location, "/");
  });

  test("officer: scanner yes, approvals no", async () => {
    const officer = await loginAs(app, "officer@oera.edu");
    assert.equal((await officer.get("/organizer/checkin")).status, 200);
    assert.equal((await officer.get("/organizer/approvals")).headers.location, "/organizer/dashboard");
  });

  test("adviser: approvals yes, scanner no", async () => {
    const adviser = await loginAs(app, "adviser@oera.edu");
    assert.equal((await adviser.get("/organizer/approvals")).status, 200);
    assert.equal((await adviser.get("/organizer/checkin")).headers.location, "/organizer/dashboard");
  });

  test("logged-in users skip the login page", async () => {
    const officer = await loginAs(app, "officer@oera.edu");
    assert.equal((await officer.get("/organizer")).headers.location, "/organizer/dashboard");
  });
});

describe("Security headers", () => {
  test("helmet sets a Content-Security-Policy", async () => {
    const res = await request(app).get("/");
    assert.match(res.headers["content-security-policy"], /default-src 'self'/);
  });
});
