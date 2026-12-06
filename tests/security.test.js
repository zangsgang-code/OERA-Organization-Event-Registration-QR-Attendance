/* ==========================================================================
   tests/security.test.js — password rules, lockout, sessions, reset flow,
   CSRF origin check, production secret check and e-mail notifications
   ========================================================================== */

const { request, makeApp, loginAs, eventBody, eventByTitle } = require("./helpers");
const { createApp } = require("../src/app");
const { openDatabase } = require("../src/db");
const { createLockout } = require("../src/lockout");
const { makeResetToken, readResetToken } = require("../src/invites");
const { passwordProblem } = require("../src/utils");

const flush = () => new Promise((r) => setImmediate(r)); // let fire-and-forget mail finish

describe("password rules", () => {
  test("passwordProblem checks length, letter + digit, and the e-mail", () => {
    expect(passwordProblem("short1", "a@b.co")).toBeTruthy();
    expect(passwordProblem("onlyletters", "a@b.co")).toBeTruthy();
    expect(passwordProblem("12345678", "a@b.co")).toBeTruthy();
    expect(passwordProblem("a@b.co", "a@b.co")).toBeTruthy();
    expect(passwordProblem("x".repeat(73) + "1", "a@b.co")).toBeTruthy();
    expect(passwordProblem("goodpass1", "a@b.co")).toBeFalsy();
  });

  test("sign up refuses a weak password", async () => {
    const { app } = makeApp();
    const res = await request(app).post("/api/auth/signup/student").send({
      fullName: "Weak Pass", studentNo: "2024-9999", email: "weak@school.edu",
      course: "BSCS", yearLevel: 1, password: "password",
    });
    expect(res.status).toBe(400);
    expect(res.body.fields.password).toBeTruthy();
  });
});

describe("login lockout", () => {
  test("the lockout helper counts, locks and clears", () => {
    const l = createLockout({ maxFails: 3, windowMs: 60000 });
    const t = 1000;
    l.fail("a@x.co", t); l.fail("a@x.co", t);
    expect(l.lockedMinutes("a@x.co", t)).toBe(0);
    l.fail("a@x.co", t);
    expect(l.lockedMinutes("a@x.co", t)).toBe(1);
    expect(l.lockedMinutes("a@x.co", t + 61000)).toBe(0); // window over
    l.clear("a@x.co");
    expect(l.lockedMinutes("a@x.co", t)).toBe(0);
  });

  test("8 wrong passwords lock the account, even for the right password", async () => {
    const { app } = makeApp();
    for (let i = 0; i < 8; i++) {
      const r = await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "nope" });
      expect(r.status).toBe(401);
    }
    const locked = await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "demo1234" });
    expect(locked.status).toBe(429);
  });

  test("a correct login resets the counter", async () => {
    const { app } = makeApp();
    for (let i = 0; i < 5; i++) await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "nope" });
    expect((await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "demo1234" })).status).toBe(200);
    for (let i = 0; i < 5; i++) await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "nope" });
    expect((await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "demo1234" })).status).toBe(200);
  });
});

describe("sessions after a password change", () => {
  test("other devices are logged out, this one stays in", async () => {
    const { app } = makeApp();
    const phone = await loginAs(app, "student@oera.edu");
    const laptop = await loginAs(app, "student@oera.edu");

    const res = await laptop.put("/api/auth/password").send({ currentPassword: "demo1234", newPassword: "brandnew9" });
    expect(res.status).toBe(200);

    expect((await laptop.get("/api/auth/me")).body.user).not.toBeNull();
    expect((await phone.get("/api/auth/me")).body.user).toBeNull();

    // and the new password works for a fresh login
    expect((await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "brandnew9" })).status).toBe(200);
  });

  test("the new password must follow the rules", async () => {
    const { app } = makeApp();
    const me = await loginAs(app, "student@oera.edu");
    const res = await me.put("/api/auth/password").send({ currentPassword: "demo1234", newPassword: "abcdefgh" });
    expect(res.status).toBe(400);
    expect(res.body.fields.newPassword).toBeTruthy();
  });
});

describe("forgot / reset password", () => {
  const linkIn = (mail) => mail.text.match(/https?:\/\/\S+\/reset-password\?token=[^\s]+/)[0];
  const tokenIn = (mail) => decodeURIComponent(new URL(linkIn(mail)).searchParams.get("token"));

  test("known and unknown e-mails get the same answer; only the known one gets mail", async () => {
    const { app, mailer } = makeApp();
    const a = await request(app).post("/api/auth/forgot").send({ email: "student@oera.edu" });
    const b = await request(app).post("/api/auth/forgot").send({ email: "nobody@nowhere.edu" });
    await flush();
    expect(a.status).toBe(200);
    expect(b.body).toEqual(a.body);
    expect(mailer.outbox).toHaveLength(1);
    expect(mailer.outbox[0].to).toBe("student@oera.edu");
    expect(linkIn(mailer.outbox[0])).toContain("/reset-password?token=");
  });

  test("the link sets a new password once, and logs out old sessions", async () => {
    const { app, mailer } = makeApp();
    const old = await loginAs(app, "student@oera.edu");
    await request(app).post("/api/auth/forgot").send({ email: "student@oera.edu" });
    await flush();
    const token = tokenIn(mailer.outbox[0]);

    const weak = await request(app).post("/api/auth/reset").send({ token, password: "12345678" });
    expect(weak.status).toBe(400);

    const ok = await request(app).post("/api/auth/reset").send({ token, password: "freshstart7" });
    expect(ok.status).toBe(200);
    expect((await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "freshstart7" })).status).toBe(200);
    expect((await old.get("/api/auth/me")).body.user).toBeNull();

    // single use: the password changed, so the same link is dead
    const again = await request(app).post("/api/auth/reset").send({ token, password: "another8pw" });
    expect(again.status).toBe(400);
  });

  test("reset clears a lockout", async () => {
    const { app, mailer } = makeApp();
    for (let i = 0; i < 8; i++) await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "nope" });
    await request(app).post("/api/auth/forgot").send({ email: "student@oera.edu" });
    await flush();
    await request(app).post("/api/auth/reset").send({ token: tokenIn(mailer.outbox[0]), password: "freshstart7" });
    expect((await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "freshstart7" })).status).toBe(200);
  });

  test("tampered, expired or missing tokens are refused", async () => {
    const { app, db } = makeApp();
    const user = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get("student@oera.edu");
    const secret = app.locals.inviteSecret;

    const good = makeResetToken(secret, user);
    expect(readResetToken(secret, good)).toMatchObject({ uid: user.id });
    expect(readResetToken(secret, good + "x")).toBeNull();
    expect(readResetToken("other-secret", good)).toBeNull();
    expect(readResetToken(secret, makeResetToken(secret, user, -1000))).toBeNull(); // already expired

    for (const token of [undefined, "", "abc", good + "x", makeResetToken(secret, user, -1000)]) {
      const res = await request(app).post("/api/auth/reset").send({ token, password: "freshstart7" });
      expect(res.status).toBe(400);
    }
  });
});

describe("cross-site request check", () => {
  test("a foreign Origin is blocked, the same Origin and no Origin are allowed", async () => {
    const { app } = makeApp();
    const body = { email: "student@oera.edu", password: "demo1234" };
    const evil = await request(app).post("/api/auth/login").set("Origin", "https://evil.example").send(body);
    expect(evil.status).toBe(403);

    const same = await request(app).post("/api/auth/login").set("Host", "oera.test").set("Origin", "http://oera.test").send(body);
    expect(same.status).toBe(200);

    expect((await request(app).post("/api/auth/login").send(body)).status).toBe(200);
  });

  test("reading data is never blocked by Origin", async () => {
    const { app } = makeApp();
    expect((await request(app).get("/api/events").set("Origin", "https://evil.example")).status).toBe(200);
  });
});

describe("production configuration", () => {
  const prev = process.env.NODE_ENV;
  afterEach(() => { process.env.NODE_ENV = prev; });

  test("refuses to start in production with the development secret", () => {
    process.env.NODE_ENV = "production";
    expect(() => createApp({ db: openDatabase(":memory:") })).toThrow(/SESSION_SECRET/);
    expect(() => createApp({ db: openDatabase(":memory:"), sessionSecret: "a-long-random-production-secret" })).not.toThrow();
  });
});

describe("e-mail notifications", () => {
  test("registering sends the student a confirmation", async () => {
    const { app, db, mailer } = makeApp();
    const student = await loginAs(app, "student@oera.edu");
    const event = db.prepare(`SELECT id, title FROM events WHERE status = 'approved' AND date >= date('now')
      AND id NOT IN (SELECT event_id FROM registrations WHERE user_id = (SELECT id FROM users WHERE email = 'student@oera.edu'))
      ORDER BY date LIMIT 1`).get();
    const res = await student.post(`/api/events/${event.id}/register`);
    expect(res.status).toBe(201);
    await flush();
    expect(mailer.outbox).toHaveLength(1);
    expect(mailer.outbox[0]).toMatchObject({ to: "student@oera.edu" });
    expect(mailer.outbox[0].subject).toContain(event.title);
  });

  test("a new event e-mails the advisers; the review e-mails the officer", async () => {
    const { app, mailer } = makeApp();
    const officer = await loginAs(app, "officer@oera.edu");
    const adviser = await loginAs(app, "adviser@oera.edu");

    const created = await officer.post("/api/org/events").send(eventBody({ title: "Notify Me" }));
    expect(created.status).toBe(201);
    await flush();
    expect(mailer.outbox.map((m) => m.to)).toEqual(["adviser@oera.edu"]);
    expect(mailer.outbox[0].subject).toContain("Notify Me");

    mailer.outbox.length = 0;
    await adviser.post(`/api/org/events/${created.body.event.id}/review`).send({ decision: "approve" });
    await flush();
    expect(mailer.outbox.map((m) => m.to)).toEqual(["officer@oera.edu"]);
    expect(mailer.outbox[0].subject).toMatch(/Approved/);
  });

  test("a rejection tells the officer why; fixing it asks the adviser again", async () => {
    const { app, mailer } = makeApp();
    const officer = await loginAs(app, "officer@oera.edu");
    const adviser = await loginAs(app, "adviser@oera.edu");
    const { body } = await officer.post("/api/org/events").send(eventBody({ title: "Needs Work" }));
    await adviser.post(`/api/org/events/${body.event.id}/review`).send({ decision: "reject", note: "Venue is booked" });
    await flush();
    const rejection = mailer.outbox.find((m) => m.to === "officer@oera.edu");
    expect(rejection.text).toContain("Venue is booked");

    mailer.outbox.length = 0;
    await officer.put(`/api/org/events/${body.event.id}`).send(eventBody({ title: "Needs Work", venue: "Hall B" }));
    await flush();
    expect(mailer.outbox.map((m) => m.to)).toEqual(["adviser@oera.edu"]);
  });

  test("changing an approved event or deleting it e-mails the registered students", async () => {
    const { app, db, mailer } = makeApp();
    const officer = await loginAs(app, "officer@oera.edu");
    const student = await loginAs(app, "student@oera.edu");

    const created = await officer.post("/api/org/events").send(eventBody({ title: "Change Me" }));
    const adviser = await loginAs(app, "adviser@oera.edu");
    await adviser.post(`/api/org/events/${created.body.event.id}/review`).send({ decision: "approve" });
    await student.post(`/api/events/${created.body.event.id}/register`);
    await flush();
    mailer.outbox.length = 0;

    await officer.put(`/api/org/events/${created.body.event.id}`).send(eventBody({ title: "Change Me", venue: "New Venue" }));
    await flush();
    expect(mailer.outbox.map((m) => m.to)).toEqual(["student@oera.edu"]);
    expect(mailer.outbox[0].subject).toMatch(/updated/i);

    mailer.outbox.length = 0;
    // only the description changes -> nobody is bothered
    await officer.put(`/api/org/events/${created.body.event.id}`).send(eventBody({ title: "Change Me", venue: "New Venue", description: "Different words" }));
    await flush();
    expect(mailer.outbox).toHaveLength(0);

    await officer.delete(`/api/org/events/${created.body.event.id}`);
    await flush();
    expect(mailer.outbox.map((m) => m.to)).toEqual(["student@oera.edu"]);
    expect(mailer.outbox[0].subject).toMatch(/cancelled/i);
    expect(eventByTitle(db, "Change Me")).toBeUndefined();
  });
});

describe("forgot / reset pages", () => {
  test("both pages open without logging in", async () => {
    const { app } = makeApp();
    for (const url of ["/forgot-password", "/reset-password?token=abc"]) {
      const res = await request(app).get(url);
      expect(res.status).toBe(200);
      expect(res.text).toContain("<form");
    }
  });
});
