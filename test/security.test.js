/* ==========================================================================
   test/security.test.js — password rules, lockout, sessions, reset flow,
   CSRF origin check, production secret check and e-mail notifications
   ========================================================================== */

import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { request, makeApp, loginAs, eventBody, eventByTitle, assertFields, waitForMail } from "./helpers.js";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/db/database.js";
import { createLockout } from "../src/services/lockout.js";
import { makeResetToken, readResetToken } from "../src/services/invites.js";
import { passwordProblem } from "../src/utils/passwords.js";
import { isoDate } from "../src/utils/dates.js";

const flush = () => new Promise((r) => setImmediate(r)); // let fire-and-forget mail finish

describe("password rules", () => {
  test("passwordProblem checks length, letter + digit, and the e-mail", () => {
    assert.ok(passwordProblem("short1", "a@b.co"));
    assert.ok(passwordProblem("onlyletters", "a@b.co"));
    assert.ok(passwordProblem("12345678", "a@b.co"));
    assert.ok(passwordProblem("a@b.co", "a@b.co"));
    assert.ok(passwordProblem("x".repeat(73) + "1", "a@b.co"));
    assert.ok(!passwordProblem("goodpass1", "a@b.co"));
  });

  test("sign up refuses a weak password", async () => {
    const { app } = await makeApp();
    const res = await request(app).post("/api/auth/signup/student", {
      fullName: "Weak Pass", studentNo: "2024-9999", email: "weak@school.edu",
      course: "BSCS", yearLevel: 1, password: "password",
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.fields.password);
  });
});

describe("login lockout", () => {
  test("the lockout helper counts, locks and clears", () => {
    const l = createLockout({ maxFails: 3, windowMs: 60000 });
    const t = 1000;
    l.fail("a@x.co", t); l.fail("a@x.co", t);
    assert.equal(l.lockedMinutes("a@x.co", t), 0);
    l.fail("a@x.co", t);
    assert.equal(l.lockedMinutes("a@x.co", t), 1);
    assert.equal(l.lockedMinutes("a@x.co", t + 61000), 0); // window over
    l.clear("a@x.co");
    assert.equal(l.lockedMinutes("a@x.co", t), 0);
  });

  test("8 wrong passwords lock the account, even for the right password", async () => {
    const { app } = await makeApp();
    for (let i = 0; i < 8; i++) {
      const r = await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "nope" });
      assert.equal(r.status, 401);
    }
    const locked = await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "demo1234" });
    assert.equal(locked.status, 429);
  });

  test("a correct login resets the counter", async () => {
    const { app } = await makeApp();
    for (let i = 0; i < 5; i++) await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "nope" });
    assert.equal((await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "demo1234" })).status, 200);
    for (let i = 0; i < 5; i++) await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "nope" });
    assert.equal((await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "demo1234" })).status, 200);
  });
});

describe("sessions after a password change", () => {
  test("other devices are logged out, this one stays in", async () => {
    const { app } = await makeApp();
    const phone = await loginAs(app, "student@oera.edu");
    const laptop = await loginAs(app, "student@oera.edu");

    const res = await laptop.put("/api/auth/password", { currentPassword: "demo1234", newPassword: "brandnew9" });
    assert.equal(res.status, 200);

    assert.notEqual((await laptop.get("/api/auth/me")).body.user, null);
    assert.equal((await phone.get("/api/auth/me")).body.user, null);

    // and the new password works for a fresh login
    assert.equal((await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "brandnew9" })).status, 200);
  });

  test("the new password must follow the rules", async () => {
    const { app } = await makeApp();
    const me = await loginAs(app, "student@oera.edu");
    const res = await me.put("/api/auth/password", { currentPassword: "demo1234", newPassword: "abcdefgh" });
    assert.equal(res.status, 400);
    assert.ok(res.body.fields.newPassword);
  });
});

describe("forgot / reset password", () => {
  const linkIn = (mail) => mail.text.match(/https?:\/\/\S+\/reset-password\?token=[^\s]+/)[0];
  const tokenIn = (mail) => decodeURIComponent(new URL(linkIn(mail)).searchParams.get("token"));

  test("known and unknown e-mails get the same answer; only the known one gets mail", async () => {
    const { app, mailer } = await makeApp();
    const a = await request(app).post("/api/auth/forgot", { email: "student@oera.edu" });
    const b = await request(app).post("/api/auth/forgot", { email: "nobody@nowhere.edu" });
    await flush();
    assert.equal(a.status, 200);
    assert.deepEqual(b.body, a.body);
    assert.equal(mailer.outbox.length, 1);
    assert.equal(mailer.outbox[0].to, "student@oera.edu");
    assert.ok(linkIn(mailer.outbox[0]).includes("/reset-password?token="));
  });

  test("the link sets a new password once, and logs out old sessions", async () => {
    const { app, mailer } = await makeApp();
    const old = await loginAs(app, "student@oera.edu");
    await request(app).post("/api/auth/forgot", { email: "student@oera.edu" });
    await flush();
    const token = tokenIn(mailer.outbox[0]);

    const weak = await request(app).post("/api/auth/reset", { token, password: "12345678" });
    assert.equal(weak.status, 400);

    const ok = await request(app).post("/api/auth/reset", { token, password: "freshstart7" });
    assert.equal(ok.status, 200);
    assert.equal((await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "freshstart7" })).status, 200);
    assert.equal((await old.get("/api/auth/me")).body.user, null);

    // single use: the password changed, so the same link is dead
    const again = await request(app).post("/api/auth/reset", { token, password: "another8pw" });
    assert.equal(again.status, 400);
  });

  test("reset clears a lockout", async () => {
    const { app, mailer } = await makeApp();
    for (let i = 0; i < 8; i++) await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "nope" });
    await request(app).post("/api/auth/forgot", { email: "student@oera.edu" });
    await flush();
    await request(app).post("/api/auth/reset", { token: tokenIn(mailer.outbox[0]), password: "freshstart7" });
    assert.equal((await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "freshstart7" })).status, 200);
  });

  test("tampered, expired or missing tokens are refused", async () => {
    const { app, db } = await makeApp();
    const user = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get("student@oera.edu");
    const secret = app.locals.inviteSecret;

    const good = makeResetToken(secret, user);
    assertFields(readResetToken(secret, good), { uid: user.id });
    assert.equal(readResetToken(secret, good + "x"), null);
    assert.equal(readResetToken("other-secret", good), null);
    assert.equal(readResetToken(secret, makeResetToken(secret, user, -1000)), null); // already expired

    for (const token of [undefined, "", "abc", good + "x", makeResetToken(secret, user, -1000)]) {
      const res = await request(app).post("/api/auth/reset", { token, password: "freshstart7" });
      assert.equal(res.status, 400);
    }
  });
});

describe("cross-site request check", () => {
  test("a foreign Origin is blocked, the same Origin and no Origin are allowed", async () => {
    const { app } = await makeApp();
    const body = { email: "student@oera.edu", password: "demo1234" };
    const evil = await request(app).post("/api/auth/login", body, { Origin: "https://evil.example" });
    assert.equal(evil.status, 403);

    const same = await request(app).post("/api/auth/login", body, { Origin: app.locals.base });
    assert.equal(same.status, 200);

    assert.equal((await request(app).post("/api/auth/login", body)).status, 200);
  });

  test("reading data is never blocked by Origin", async () => {
    const { app } = await makeApp();
    assert.equal((await request(app).get("/api/events", { Origin: "https://evil.example" })).status, 200);
  });
});

describe("production configuration", () => {
  const prev = process.env.NODE_ENV;
  afterEach(() => { process.env.NODE_ENV = prev; });

  test("refuses to start in production with the development secret", () => {
    process.env.NODE_ENV = "production";
    assert.throws(() => createApp({ db: openDatabase(":memory:") }), /SESSION_SECRET/);
    assert.doesNotThrow(() => createApp({ db: openDatabase(":memory:"), sessionSecret: "a-long-random-production-secret" }));
  });
});

describe("e-mail notifications", () => {
  test("registering sends the student a confirmation", async () => {
    const { app, db, mailer } = await makeApp();
    const student = await loginAs(app, "student@oera.edu");
    const event = db.prepare(`SELECT id, title FROM events WHERE status = 'approved' AND date >= ?
      AND id NOT IN (SELECT event_id FROM registrations WHERE user_id = (SELECT id FROM users WHERE email = 'student@oera.edu'))
      ORDER BY date LIMIT 1`).get(isoDate(1)); // local dates, like the app (SQLite's date('now') is UTC)
    const res = await student.post(`/api/events/${event.id}/register`);
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.email, { sent: true, to: "student@oera.edu" }); // the page says where it went

    // The QR picture is made asynchronously first, so wait for the message
    const mail = await waitForMail(mailer);
    assert.equal(mailer.outbox.length, 1);
    assertFields(mail, { to: "student@oera.edu" });
    assert.ok(mail.subject.includes(event.title));
    assert.ok(mail.text.includes(res.body.ticket.code), "text part has the ticket code");
    assert.ok(mail.html.includes(res.body.ticket.code) && mail.html.includes("cid:ticket-qr"), "HTML part shows the QR");
    assert.equal(mail.attachments[0].filename, `ticket-${res.body.ticket.code}.png`);
    assert.equal(mail.attachments[0].content.subarray(1, 4).toString(), "PNG");
  });

  test("the e-mail escapes text typed by users (no HTML injection)", async () => {
    const { registrationEmail } = await import("../src/services/emailTemplates.js");
    const { html, text } = registrationEmail({
      user: { fullName: "Ana" }, ticket: { code: "OERA-AAAA-BBBB" }, link: null,
      event: { title: "<script>x</script>", date: "2026-12-14", startTime: "09:00", endTime: "13:30", venue: "Gym & Hall", organization: { name: "CSS" } },
    });
    assert.ok(!html.includes("<script>x"));
    assert.ok(html.includes("&lt;script&gt;") && html.includes("Gym &amp; Hall"));
    assert.ok(text.includes("Monday, Dec 14, 2026 · 9:00 AM – 1:30 PM"));
  });

  test("a new event e-mails the advisers; the review e-mails the officer", async () => {
    const { app, mailer } = await makeApp();
    const officer = await loginAs(app, "officer@oera.edu");
    const adviser = await loginAs(app, "adviser@oera.edu");

    const created = await officer.post("/api/org/events", eventBody({ title: "Notify Me" }));
    assert.equal(created.status, 201);
    await flush();
    assert.deepEqual(mailer.outbox.map((m) => m.to), ["adviser@oera.edu"]);
    assert.ok(mailer.outbox[0].subject.includes("Notify Me"));

    mailer.outbox.length = 0;
    await adviser.post(`/api/org/events/${created.body.event.id}/review`, { decision: "approve" });
    await flush();
    assert.deepEqual(mailer.outbox.map((m) => m.to), ["officer@oera.edu"]);
    assert.match(mailer.outbox[0].subject, /Approved/);
  });

  test("a rejection tells the officer why; fixing it asks the adviser again", async () => {
    const { app, mailer } = await makeApp();
    const officer = await loginAs(app, "officer@oera.edu");
    const adviser = await loginAs(app, "adviser@oera.edu");
    const { body } = await officer.post("/api/org/events", eventBody({ title: "Needs Work" }));
    await adviser.post(`/api/org/events/${body.event.id}/review`, { decision: "reject", note: "Venue is booked" });
    await flush();
    const rejection = mailer.outbox.find((m) => m.to === "officer@oera.edu");
    assert.ok(rejection.text.includes("Venue is booked"));

    mailer.outbox.length = 0;
    await officer.put(`/api/org/events/${body.event.id}`, eventBody({ title: "Needs Work", venue: "Hall B" }));
    await flush();
    assert.deepEqual(mailer.outbox.map((m) => m.to), ["adviser@oera.edu"]);
  });

  test("changing an approved event or deleting it e-mails the registered students", async () => {
    const { app, db, mailer } = await makeApp();
    const officer = await loginAs(app, "officer@oera.edu");
    const student = await loginAs(app, "student@oera.edu");

    const created = await officer.post("/api/org/events", eventBody({ title: "Change Me" }));
    const adviser = await loginAs(app, "adviser@oera.edu");
    await adviser.post(`/api/org/events/${created.body.event.id}/review`, { decision: "approve" });
    await student.post(`/api/events/${created.body.event.id}/register`);
    await waitForMail(mailer, (m) => m.subject.startsWith("You're registered"));
    mailer.outbox.length = 0;

    await officer.put(`/api/org/events/${created.body.event.id}`, eventBody({ title: "Change Me", venue: "New Venue" }));
    await flush();
    assert.deepEqual(mailer.outbox.map((m) => m.to), ["student@oera.edu"]);
    assert.match(mailer.outbox[0].subject, /updated/i);

    mailer.outbox.length = 0;
    // only the description changes -> nobody is bothered
    await officer.put(`/api/org/events/${created.body.event.id}`, eventBody({ title: "Change Me", venue: "New Venue", description: "Different words" }));
    await flush();
    assert.equal(mailer.outbox.length, 0);

    await officer.delete(`/api/org/events/${created.body.event.id}`);
    await flush();
    assert.deepEqual(mailer.outbox.map((m) => m.to), ["student@oera.edu"]);
    assert.match(mailer.outbox[0].subject, /cancelled/i);
    assert.equal(eventByTitle(db, "Change Me"), undefined);
  });
});

describe("forgot / reset pages", () => {
  test("both pages open without logging in", async () => {
    const { app } = await makeApp();
    for (const url of ["/forgot-password", "/reset-password?token=abc"]) {
      const res = await request(app).get(url);
      assert.equal(res.status, 200);
      assert.ok(res.text.includes("<form"));
    }
  });
});
