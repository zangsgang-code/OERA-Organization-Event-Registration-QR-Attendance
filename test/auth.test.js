/* ==========================================================================
   auth.test.js — sign up, log in, log out, profile, password
   ========================================================================== */

import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { request, makeApp, loginAs, inviteFor, assertFields } from "./helpers.js";

let app, db;
beforeEach(async () => ({ app, db } = await makeApp()));

const newStudent = {
  fullName: "Maria Clara",
  studentNo: "2024-00001",
  email: "maria@school.edu",
  course: "BSIT",
  yearLevel: 2,
  password: "Secret123",
};

describe("Student sign up", () => {
  test("creates the account and logs in", async () => {
    const agent = request(app);
    const res = await agent.post("/api/auth/signup/student", newStudent);
    assert.equal(res.status, 201);
    assertFields(res.body.user, { role: "student", email: "maria@school.edu", studentNo: "2024-00001" });
    assert.equal(res.body.user.password_hash, undefined); // never leak the password hash

    const me = await agent.get("/api/auth/me");
    assert.equal(me.body.user.fullName, "Maria Clara");
  });

  test("returns field errors for bad input", async () => {
    const res = await request(app).post("/api/auth/signup/student", { email: "not-an-email", password: "123" });
    assert.equal(res.status, 400);
    for (const field of ["fullName", "studentNo", "email", "course", "yearLevel", "password"]) {
      assert.ok(field in res.body.fields, `${field} should have an error`);
    }
  });

  test("rejects a duplicate email or Student ID", async () => {
    await request(app).post("/api/auth/signup/student", newStudent);
    const sameEmail = await request(app).post("/api/auth/signup/student", { ...newStudent, studentNo: "2024-99999" });
    assert.equal(sameEmail.status, 409);
    const sameId = await request(app).post("/api/auth/signup/student", { ...newStudent, email: "other@school.edu" });
    assert.equal(sameId.status, 409);
  });
});

describe("Officer / adviser sign up", () => {
  const OFFICER = {
    role: "officer", fullName: "Jose Rizal", email: "jose@school.edu",
    organization: "computer science society", position: "Treasurer", password: "Secret123",
  };

  test("joins an existing organization with its invite code (case-insensitive name)", async () => {
    const inviteCode = inviteFor(app, db, "Computer Science Society", "officer");
    const res = await request(app).post("/api/auth/signup/staff", { ...OFFICER, inviteCode });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.organization.name, "Computer Science Society");
    assert.equal(res.body.redirect, "/organizer/dashboard");
  });

  test("the invite code can be typed loosely (lower case, no dash)", async () => {
    const code = inviteFor(app, db, "Computer Science Society", "officer").replace("-", "").toLowerCase();
    const res = await request(app).post("/api/auth/signup/staff", { ...OFFICER, inviteCode: ` ${code} ` });
    assert.equal(res.status, 201);
  });

  test("joining an existing organization WITHOUT a code is refused", async () => {
    const res = await request(app).post("/api/auth/signup/staff", OFFICER);
    assert.equal(res.status, 403);
    assert.notEqual(res.body.fields.inviteCode, undefined);
    assert.equal(db.prepare("SELECT 1 FROM users WHERE email = ?").get("jose@school.edu"), undefined);
  });

  test("a wrong code, or the officer code used for an adviser account, is refused", async () => {
    const wrong = await request(app).post("/api/auth/signup/staff", { ...OFFICER, inviteCode: "AAAAA-BBBBB" });
    assert.equal(wrong.status, 403);

    const officerCode = inviteFor(app, db, "Computer Science Society", "officer");
    const asAdviser = await request(app).post("/api/auth/signup/staff", { ...OFFICER, role: "adviser", position: "Faculty Adviser", inviteCode: officerCode });
    assert.equal(asAdviser.status, 403);
  });

  test("a code for another organization does not work", async () => {
    const other = inviteFor(app, db, "Student Council", "officer");
    const res = await request(app).post("/api/auth/signup/staff", { ...OFFICER, inviteCode: other });
    assert.equal(res.status, 403);
  });

  test("an adviser creates a new organization", async () => {
    const res = await request(app).post("/api/auth/signup/staff", {
      role: "adviser", fullName: "Dr. Ana Reyes", email: "ana@school.edu",
      organization: "Math Club", position: "Faculty Adviser", password: "Secret123",
    });
    assert.equal(res.status, 201);
    const orgs = await request(app).get("/api/auth/organizations");
    assert.ok(orgs.body.organizations.map((o) => o.name).includes("Math Club"));
  });

  test("an officer cannot start a new organization", async () => {
    const res = await request(app).post("/api/auth/signup/staff", {
      role: "officer", fullName: "Pedro", email: "pedro@school.edu",
      organization: "Chess Club", position: "President", password: "Secret123",
    });
    assert.equal(res.status, 403);
  });

  test("a new organization needs ORG_SIGNUP_KEY when the server sets one", async () => {
    ({ app, db } = await makeApp({ orgSignupKey: "club-key-1" }));
    const body = {
      role: "adviser", fullName: "Dr. Ana Reyes", email: "ana@school.edu",
      organization: "Math Club", position: "Faculty Adviser", password: "Secret123",
    };
    assert.equal((await request(app).post("/api/auth/signup/staff", body)).status, 403);
    assert.equal((await request(app).post("/api/auth/signup/staff", { ...body, inviteCode: "nope" })).status, 403);
    assert.equal((await request(app).post("/api/auth/signup/staff", { ...body, inviteCode: "club-key-1" })).status, 201);
  });

  test("only allows officer or adviser roles", async () => {
    const res = await request(app).post("/api/auth/signup/staff", {
      role: "student", fullName: "Hacker", email: "h@school.edu", organization: "X Club", position: "Member", password: "Secret123",
    });
    assert.equal(res.status, 400);
    assert.notEqual(res.body.fields.role, undefined);
  });

  test("advisers can read their organization's invite codes; officers cannot", async () => {
    const adviser = await loginAs(app, "adviser@oera.edu");
    const res = await adviser.get("/api/org/invites");
    assert.equal(res.status, 200);
    assert.equal(res.body.officer, inviteFor(app, db, res.body.organization, "officer"));
    assert.equal(res.body.adviser, inviteFor(app, db, res.body.organization, "adviser"));
    assert.notEqual(res.body.officer, res.body.adviser);

    const officer = await loginAs(app, "officer@oera.edu");
    assert.equal((await officer.get("/api/org/invites")).status, 403);
  });
});

describe("Login / logout", () => {
  test("wrong password -> 401 with a generic message", async () => {
    const res = await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "nope" });
    assert.equal(res.status, 401);
    assert.equal(res.body.error, "Incorrect email or password.");
  });

  test("unknown email -> same 401 message", async () => {
    const res = await request(app).post("/api/auth/login", { email: "nobody@oera.edu", password: "demo1234" });
    assert.equal(res.status, 401);
    assert.equal(res.body.error, "Incorrect email or password.");
  });

  test("each role is sent to the right home page", async () => {
    const student = await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "demo1234" });
    const adviser = await request(app).post("/api/auth/login", { email: "adviser@oera.edu", password: "demo1234" });
    assert.equal(student.body.redirect, "/");
    assert.equal(adviser.body.redirect, "/organizer/dashboard");
  });

  test("logout clears the session", async () => {
    const agent = await loginAs(app, "officer@oera.edu");
    assert.equal((await agent.get("/api/auth/me")).body.user.role, "officer");
    await agent.post("/api/auth/logout");
    assert.equal((await agent.get("/api/auth/me")).body.user, null);
  });
});

describe("Profile & password", () => {
  test("student updates profile (name and year level)", async () => {
    const agent = await loginAs(app, "student@oera.edu");
    const res = await agent.put("/api/auth/me", { fullName: "Andrea M. Santos", yearLevel: 3 });
    assert.equal(res.status, 200);
    assertFields(res.body.user, { fullName: "Andrea M. Santos", course: "BSCS", yearLevel: 3 });
  });

  test("a student's course is locked after sign-up", async () => {
    const agent = await loginAs(app, "student@oera.edu"); // BSCS
    const same = await agent.put("/api/auth/me", { fullName: "Andrea Santos", course: "BSCS", yearLevel: 2 });
    assert.equal(same.status, 200);

    const changed = await agent.put("/api/auth/me", { fullName: "Andrea Santos", course: "BSIT", yearLevel: 2 });
    assert.equal(changed.status, 400);
    assert.notEqual(changed.body.fields.course, undefined);
    assert.equal((await agent.get("/api/auth/me")).body.user.course, "BSCS");
  });

  test("password change needs the current password", async () => {
    const agent = await loginAs(app, "student@oera.edu");
    const bad = await agent.put("/api/auth/password", { currentPassword: "wrong", newPassword: "NewPass123" });
    assert.equal(bad.status, 400);

    const ok = await agent.put("/api/auth/password", { currentPassword: "demo1234", newPassword: "NewPass123" });
    assert.equal(ok.status, 200);
    const login = await request(app).post("/api/auth/login", { email: "student@oera.edu", password: "NewPass123" });
    assert.equal(login.status, 200);
  });

  test("profile needs a login", async () => {
    assert.equal((await request(app).put("/api/auth/me", { fullName: "X" })).status, 401);
  });
});
