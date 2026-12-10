/* ==========================================================================
   test/helpers.js — Shared setup for the tests (Node.js built-in test runner)
   --------------------------------------------------------------------------
   makeApp()  builds the app with a fresh in-memory database full of sample
              data and STARTS IT ON A TEST PORT (a free port chosen by the OS).
   request()  calls the running app with the built-in fetch, like a browser
              (it keeps the login cookie between calls).
   ========================================================================== */

import "./env.js"; // must be first: sets NODE_ENV=test before the app loads
import assert from "node:assert/strict";
import { after } from "node:test";
import { openDatabase } from "../src/db/database.js";
import { seed } from "../src/db/seed.js";
import { createApp } from "../src/app.js";
import { isoDate } from "../src/utils/dates.js";
import { createTestMailer } from "../src/services/mailer.js";
import { inviteCode } from "../src/services/invites.js";

const servers = new Set();
after(() => {
  for (const s of servers) { s.closeAllConnections(); s.close(); }
});

// mailer.outbox lists every e-mail the app "sent"
export async function makeApp(options = {}) {
  const db = options.db || openDatabase(":memory:");
  if (!options.db) seed(db);
  const mailer = createTestMailer();
  const app = createApp({ sessionSecret: "test-secret", mailer, logRequests: false, ...options, db });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  servers.add(server);
  app.locals.base = `http://127.0.0.1:${server.address().port}`;
  return { app, db, mailer, base: app.locals.base };
}

/**
 * A tiny browser: remembers cookies and returns
 *   { status, headers, body (parsed JSON, a Buffer for images, else {}), text }
 * Usage: const res = await request(app).post("/api/auth/login", { email, password });
 */
export function request(app) {
  const base = app.locals.base;
  const cookies = new Map();

  async function call(method, path, body, headers = {}) {
    const h = { ...headers };
    if (cookies.size) h.cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    if (body !== undefined && typeof body !== "string") h["content-type"] = "application/json";
    const res = await fetch(base + path, {
      method,
      headers: h,
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
      redirect: "manual", // we want to SEE redirects (302 + Location)
    });

    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i).trim(), value = pair.slice(i + 1);
      if (!value || /expires=Thu, 01 Jan 1970/i.test(c)) cookies.delete(name);
      else cookies.set(name, value);
    }

    const type = res.headers.get("content-type") || "";
    const buffer = Buffer.from(await res.arrayBuffer());
    const text = buffer.toString("utf8");
    let parsed = {};
    if (type.includes("json")) parsed = text ? JSON.parse(text) : {};
    else if (type.startsWith("image/")) parsed = buffer;
    return { status: res.status, headers: Object.fromEntries(res.headers), body: parsed, text };
  }

  return {
    get: (path, headers) => call("GET", path, undefined, headers),
    post: (path, body, headers) => call("POST", path, body, headers),
    put: (path, body, headers) => call("PUT", path, body, headers),
    delete: (path, headers) => call("DELETE", path, undefined, headers),
  };
}

// A logged-in "browser"
export async function loginAs(app, email, password = "demo1234") {
  const agent = request(app);
  const res = await agent.post("/api/auth/login", { email, password });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  return agent;
}

// The sign-up invite code of a seeded organization
export function inviteFor(app, db, orgName, role) {
  const org = db.prepare("SELECT id FROM organizations WHERE name = ?").get(orgName);
  return inviteCode(app.locals.inviteSecret, org.id, role);
}

// A valid event body for create/edit tests
export function eventBody(overrides = {}) {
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

// Waits (max 1 s) until an e-mail matching `match` is in the test outbox.
// Mail is sent fire-and-forget, so it can arrive just after the response.
export async function waitForMail(mailer, match = () => true) {
  for (let i = 0; i < 100; i++) {
    const mail = mailer.outbox.find(match);
    if (mail) return mail;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("No matching e-mail was sent");
}

// Find a seeded event by title
export const eventByTitle = (db, title) => db.prepare("SELECT * FROM events WHERE title = ?").get(title);

/**
 * Checks only the fields listed in `expected` (nested objects too):
 *   assertFields(res.body.user, { role: "student", course: "BSN" })
 */
export function assertFields(actual, expected, where = "value") {
  assert.ok(actual !== null && typeof actual === "object", `${where} should be an object`);
  for (const [key, want] of Object.entries(expected)) {
    if (want !== null && typeof want === "object" && !Array.isArray(want)) assertFields(actual[key], want, `${where}.${key}`);
    else assert.deepEqual(actual[key], want, `${where}.${key}`);
  }
}
