/* ==========================================================================
   auth.test.js — sign up, log in, log out, profile, password
   ========================================================================== */

const { request, makeApp, loginAs } = require("./helpers");

let app;
beforeEach(() => ({ app } = makeApp()));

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
  test("joins an existing organization (case-insensitive)", async () => {
    const res = await request(app).post("/api/auth/signup/staff").send({
      role: "officer", fullName: "Jose Rizal", email: "jose@school.edu",
      organization: "computer science society", position: "Treasurer", password: "Secret123",
    });
    expect(res.status).toBe(201);
    expect(res.body.user.organization.name).toBe("Computer Science Society");
    expect(res.body.redirect).toBe("/organizer/dashboard");
  });

  test("creates a new organization", async () => {
    const res = await request(app).post("/api/auth/signup/staff").send({
      role: "adviser", fullName: "Dr. Ana Reyes", email: "ana@school.edu",
      organization: "Math Club", position: "Faculty Adviser", password: "Secret123",
    });
    expect(res.status).toBe(201);
    const orgs = await request(app).get("/api/auth/organizations");
    expect(orgs.body.organizations.map((o) => o.name)).toContain("Math Club");
  });

  test("only allows officer or adviser roles", async () => {
    const res = await request(app).post("/api/auth/signup/staff").send({
      role: "student", fullName: "Hacker", email: "h@school.edu", organization: "X Club", position: "Member", password: "Secret123",
    });
    expect(res.status).toBe(400);
    expect(res.body.fields.role).toBeDefined();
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
  test("student updates profile", async () => {
    const agent = await loginAs(app, "student@oera.edu");
    const res = await agent.put("/api/auth/me").send({ fullName: "Andrea M. Santos", course: "BSIT", yearLevel: 3 });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ fullName: "Andrea M. Santos", course: "BSIT", yearLevel: 3 });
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
