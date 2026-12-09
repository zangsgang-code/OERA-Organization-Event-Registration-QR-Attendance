/* ==========================================================================
   auth.test.js — sign up, log in, log out, profile, password
   ========================================================================== */

const { request, makeApp, loginAs, inviteFor } = require("./helpers");

let app, db;
beforeEach(() => ({ app, db } = makeApp()));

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
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/signup/student").send(newStudent);
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ role: "student", email: "maria@school.edu", studentNo: "2024-00001" });
    expect(res.body.user.password_hash).toBeUndefined(); // never leak the password hash

    const me = await agent.get("/api/auth/me");
    expect(me.body.user.fullName).toBe("Maria Clara");
  });

  test("returns field errors for bad input", async () => {
    const res = await request(app).post("/api/auth/signup/student").send({ email: "not-an-email", password: "123" });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.fields)).toEqual(
      expect.arrayContaining(["fullName", "studentNo", "email", "course", "yearLevel", "password"]));
  });

  test("rejects a duplicate email or Student ID", async () => {
    await request(app).post("/api/auth/signup/student").send(newStudent);
    const sameEmail = await request(app).post("/api/auth/signup/student").send({ ...newStudent, studentNo: "2024-99999" });
    expect(sameEmail.status).toBe(409);
    const sameId = await request(app).post("/api/auth/signup/student").send({ ...newStudent, email: "other@school.edu" });
    expect(sameId.status).toBe(409);
  });
});

describe("Officer / adviser sign up", () => {
  const OFFICER = {
    role: "officer", fullName: "Jose Rizal", email: "jose@school.edu",
    organization: "computer science society", position: "Treasurer", password: "Secret123",
  };

  test("joins an existing organization with its invite code (case-insensitive name)", async () => {
    const inviteCode = inviteFor(app, db, "Computer Science Society", "officer");
    const res = await request(app).post("/api/auth/signup/staff").send({ ...OFFICER, inviteCode });
    expect(res.status).toBe(201);
    expect(res.body.user.organization.name).toBe("Computer Science Society");
    expect(res.body.redirect).toBe("/organizer/dashboard");
  });

  test("the invite code can be typed loosely (lower case, no dash)", async () => {
    const code = inviteFor(app, db, "Computer Science Society", "officer").replace("-", "").toLowerCase();
    const res = await request(app).post("/api/auth/signup/staff").send({ ...OFFICER, inviteCode: ` ${code} ` });
    expect(res.status).toBe(201);
  });

  test("joining an existing organization WITHOUT a code is refused", async () => {
    const res = await request(app).post("/api/auth/signup/staff").send(OFFICER);
    expect(res.status).toBe(403);
    expect(res.body.fields.inviteCode).toBeDefined();
    expect(db.prepare("SELECT 1 FROM users WHERE email = ?").get("jose@school.edu")).toBeUndefined();
  });

  test("a wrong code, or the officer code used for an adviser account, is refused", async () => {
    const wrong = await request(app).post("/api/auth/signup/staff").send({ ...OFFICER, inviteCode: "AAAAA-BBBBB" });
    expect(wrong.status).toBe(403);

    const officerCode = inviteFor(app, db, "Computer Science Society", "officer");
    const asAdviser = await request(app).post("/api/auth/signup/staff")
      .send({ ...OFFICER, role: "adviser", position: "Faculty Adviser", inviteCode: officerCode });
    expect(asAdviser.status).toBe(403);
  });

  test("a code for another organization does not work", async () => {
    const other = inviteFor(app, db, "Student Council", "officer");
    const res = await request(app).post("/api/auth/signup/staff").send({ ...OFFICER, inviteCode: other });
    expect(res.status).toBe(403);
  });

  test("an adviser creates a new organization", async () => {
    const res = await request(app).post("/api/auth/signup/staff").send({
      role: "adviser", fullName: "Dr. Ana Reyes", email: "ana@school.edu",
      organization: "Math Club", position: "Faculty Adviser", password: "Secret123",
    });
    expect(res.status).toBe(201);
    const orgs = await request(app).get("/api/auth/organizations");
    expect(orgs.body.organizations.map((o) => o.name)).toContain("Math Club");
  });

  test("an officer cannot start a new organization", async () => {
    const res = await request(app).post("/api/auth/signup/staff").send({
      role: "officer", fullName: "Pedro", email: "pedro@school.edu",
      organization: "Chess Club", position: "President", password: "Secret123",
    });
    expect(res.status).toBe(403);
  });

  test("a new organization needs ORG_SIGNUP_KEY when the server sets one", async () => {
    ({ app, db } = makeApp({ orgSignupKey: "club-key-1" }));
    const body = {
      role: "adviser", fullName: "Dr. Ana Reyes", email: "ana@school.edu",
      organization: "Math Club", position: "Faculty Adviser", password: "Secret123",
    };
    expect((await request(app).post("/api/auth/signup/staff").send(body)).status).toBe(403);
    expect((await request(app).post("/api/auth/signup/staff").send({ ...body, inviteCode: "nope" })).status).toBe(403);
    expect((await request(app).post("/api/auth/signup/staff").send({ ...body, inviteCode: "club-key-1" })).status).toBe(201);
  });

  test("only allows officer or adviser roles", async () => {
    const res = await request(app).post("/api/auth/signup/staff").send({
      role: "student", fullName: "Hacker", email: "h@school.edu", organization: "X Club", position: "Member", password: "Secret123",
    });
    expect(res.status).toBe(400);
    expect(res.body.fields.role).toBeDefined();
  });

  test("advisers can read their organization's invite codes; officers cannot", async () => {
    const adviser = await loginAs(app, "adviser@oera.edu");
    const res = await adviser.get("/api/org/invites");
    expect(res.status).toBe(200);
    expect(res.body.officer).toBe(inviteFor(app, db, res.body.organization, "officer"));
    expect(res.body.adviser).toBe(inviteFor(app, db, res.body.organization, "adviser"));
    expect(res.body.officer).not.toBe(res.body.adviser);

    const officer = await loginAs(app, "officer@oera.edu");
    expect((await officer.get("/api/org/invites")).status).toBe(403);
  });
});

describe("Login / logout", () => {
  test("wrong password -> 401 with a generic message", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "nope" });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Incorrect email or password.");
  });

  test("unknown email -> same 401 message", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "nobody@oera.edu", password: "demo1234" });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Incorrect email or password.");
  });

  test("each role is sent to the right home page", async () => {
    const student = await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "demo1234" });
    const adviser = await request(app).post("/api/auth/login").send({ email: "adviser@oera.edu", password: "demo1234" });
    expect(student.body.redirect).toBe("/");
    expect(adviser.body.redirect).toBe("/organizer/dashboard");
  });

  test("logout clears the session", async () => {
    const agent = await loginAs(app, "officer@oera.edu");
    expect((await agent.get("/api/auth/me")).body.user.role).toBe("officer");
    await agent.post("/api/auth/logout");
    expect((await agent.get("/api/auth/me")).body.user).toBeNull();
  });
});

describe("Profile & password", () => {
  test("student updates profile (name and year level)", async () => {
    const agent = await loginAs(app, "student@oera.edu");
    const res = await agent.put("/api/auth/me").send({ fullName: "Andrea M. Santos", yearLevel: 3 });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ fullName: "Andrea M. Santos", course: "BSCS", yearLevel: 3 });
  });

  test("a student's course is locked after sign-up", async () => {
    const agent = await loginAs(app, "student@oera.edu"); // BSCS
    const same = await agent.put("/api/auth/me").send({ fullName: "Andrea Santos", course: "BSCS", yearLevel: 2 });
    expect(same.status).toBe(200);

    const changed = await agent.put("/api/auth/me").send({ fullName: "Andrea Santos", course: "BSIT", yearLevel: 2 });
    expect(changed.status).toBe(400);
    expect(changed.body.fields.course).toBeDefined();
    expect((await agent.get("/api/auth/me")).body.user.course).toBe("BSCS");
  });

  test("password change needs the current password", async () => {
    const agent = await loginAs(app, "student@oera.edu");
    const bad = await agent.put("/api/auth/password").send({ currentPassword: "wrong", newPassword: "NewPass123" });
    expect(bad.status).toBe(400);

    const ok = await agent.put("/api/auth/password").send({ currentPassword: "demo1234", newPassword: "NewPass123" });
    expect(ok.status).toBe(200);
    const login = await request(app).post("/api/auth/login").send({ email: "student@oera.edu", password: "NewPass123" });
    expect(login.status).toBe(200);
  });

  test("profile needs a login", async () => {
    expect((await request(app).put("/api/auth/me").send({ fullName: "X" })).status).toBe(401);
  });
});
