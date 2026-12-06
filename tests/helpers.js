/* ==========================================================================
   tests/helpers.js — Shared setup for the Jest + Supertest tests
   Every test file gets a fresh in-memory database with the demo data.
   ========================================================================== */

const request = require("supertest");
const { openDatabase } = require("../src/db");
const { seed } = require("../src/seed");
const { createApp } = require("../src/app");
const { isoDate } = require("../src/utils");
const { createTestMailer } = require("../src/mailer");
const { inviteCode } = require("../src/invites");

// mailer.outbox lists every e-mail the app "sent"
function makeApp(options = {}) {
  const db = openDatabase(":memory:");
  seed(db);
  const mailer = createTestMailer();
  const app = createApp({ db, sessionSecret: "test-secret", mailer, ...options });
  return { app, db, mailer };
}

// The sign-up invite code of a seeded organization
function inviteFor(app, db, orgName, role) {
  const org = db.prepare("SELECT id FROM organizations WHERE name = ?").get(orgName);
  return inviteCode(app.locals.inviteSecret, org.id, role);
}

// Returns a Supertest "agent" (keeps the login cookie) that is logged in
async function loginAs(app, email, password = "demo1234") {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ email, password });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

// A valid event body for create/edit tests
function eventBody(overrides = {}) {
  return {
    title: "Test Event",
    description: "Created by a test",
    venue: "Room 101",
    date: isoDate(3),
    startTime: "09:00",
    endTime: "11:00",
    capacity: 50,
    ...overrides,
  };
}

// Find a seeded event by title
const eventByTitle = (db, title) => db.prepare("SELECT * FROM events WHERE title = ?").get(title);

module.exports = { request, makeApp, loginAs, eventBody, eventByTitle, inviteFor };
