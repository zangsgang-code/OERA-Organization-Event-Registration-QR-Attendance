/* ==========================================================================
   pages.test.js — which HTML pages each role can open
   ========================================================================== */

const { request, makeApp, loginAs } = require("./helpers");

let app;
beforeEach(() => ({ app } = makeApp()));

describe("Public pages", () => {
  test.each(["/", "/login", "/signup", "/organizer", "/organizer/signup", "/events/1"])("%s loads for guests", async (url) => {
    const res = await request(app).get(url);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/html/);
  });

  test("unknown page -> 404 page; unknown API -> JSON 404", async () => {
    expect((await request(app).get("/nope")).status).toBe(404);
    const api = await request(app).get("/api/nope");
    expect(api.status).toBe(404);
    expect(api.body.error).toBeDefined();
  });

  test("health check for Render", async () => {
    expect((await request(app).get("/api/health")).body).toEqual({ ok: true });
  });
});

describe("Guests are sent to the right login page", () => {
  test("student pages -> /login", async () => {
    const res = await request(app).get("/my-tickets");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/login?next=%2Fmy-tickets");
  });

  test("organizer pages -> /organizer", async () => {
    const res = await request(app).get("/organizer/reports");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/organizer?next=%2Forganizer%2Freports");
  });
});

describe("Role-based page access", () => {
  test("student can't open organizer pages", async () => {
    const student = await loginAs(app, "student@oera.edu");
    expect((await student.get("/my-tickets")).status).toBe(200);
    const res = await student.get("/organizer/dashboard");
    expect(res.headers.location).toBe("/");
  });

  test("officer: scanner yes, approvals no", async () => {
    const officer = await loginAs(app, "officer@oera.edu");
    expect((await officer.get("/organizer/checkin")).status).toBe(200);
    expect((await officer.get("/organizer/approvals")).headers.location).toBe("/organizer/dashboard");
  });

  test("adviser: approvals yes, scanner no", async () => {
    const adviser = await loginAs(app, "adviser@oera.edu");
    expect((await adviser.get("/organizer/approvals")).status).toBe(200);
    expect((await adviser.get("/organizer/checkin")).headers.location).toBe("/organizer/dashboard");
  });

  test("logged-in users skip the login page", async () => {
    const officer = await loginAs(app, "officer@oera.edu");
    expect((await officer.get("/organizer")).headers.location).toBe("/organizer/dashboard");
  });
});

describe("Security headers", () => {
  test("helmet sets a Content-Security-Policy", async () => {
    const res = await request(app).get("/");
    expect(res.headers["content-security-policy"]).toMatch(/default-src 'self'/);
  });
});
