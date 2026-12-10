/* ==========================================================================
   test/externalApis.test.js — goQR, Nager.Date and the Brevo e-mail API
   --------------------------------------------------------------------------
   The real internet is NEVER used: mock.method(globalThis, "fetch", ...)
   replaces fetch with a fake. Calls to our own test server still go through
   (passThrough), so the endpoint tests work too.
   ========================================================================== */

import "./env.js";
import { describe, test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { fetchGoQr, getPosterQr, clearQrCache, localQr } from "../src/services/qrService.js";
import { getPhHolidays, holidayOn, clearHolidayCache } from "../src/services/holidayService.js";
import { createMailer, parseAddress } from "../src/services/mailer.js";
import { createNotifier } from "../src/services/notify.js";
import { makeApp, request, loginAs, eventByTitle } from "./helpers.js";

const realFetch = globalThis.fetch;
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"); // the start of a PNG file
const png = () => new Response(PNG, { status: 200, headers: { "content-type": "image/png" } });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const timeout = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });

const HOLIDAYS_2026 = [
  { date: "2026-01-01", localName: "Bagong Taon", name: "New Year's Day", countryCode: "PH" },
  { date: "2026-12-25", localName: "Araw ng Pasko", name: "Christmas Day", countryCode: "PH" },
  { date: "2026-12-30", localName: "Araw ni Rizal", name: "Rizal Day", countryCode: "PH" },
];

// Fake the outside world; let calls to our own test server through
function fakeInternet(handler) {
  return mock.method(globalThis, "fetch", async (url, options) => {
    const u = String(url);
    if (u.startsWith("http://127.0.0.1")) return realFetch(url, options);
    return handler(u, options);
  });
}

beforeEach(() => { clearQrCache(); clearHolidayCache(); });
afterEach(() => mock.restoreAll());

/* ------------------------------------------------------------------ goQR */
describe("goQR (qrService)", () => {
  test("resolves with the PNG and sends the right query", async () => {
    const f = fakeInternet(() => png());
    const buf = await fetchGoQr("https://oera.test/events/3", 300);
    assert.deepEqual(buf, PNG);
    const url = new URL(f.mock.calls[0].arguments[0]);
    assert.equal(url.host, "api.qrserver.com");
    assert.equal(url.searchParams.get("data"), "https://oera.test/events/3");
    assert.equal(url.searchParams.get("size"), "300x300");
    assert.ok(f.mock.calls[0].arguments[1].signal, "a timeout signal is set");
  });

  test("rejects on a non-200 answer, a timeout, or a non-image answer", async () => {
    fakeInternet(() => new Response("busy", { status: 503 }));
    await assert.rejects(fetchGoQr("x"), /503/);
    mock.restoreAll();
    fakeInternet(() => { throw timeout(); });
    await assert.rejects(fetchGoQr("x"), { name: "TimeoutError" });
    mock.restoreAll();
    fakeInternet(() => json({ error: "nope" }));
    await assert.rejects(fetchGoQr("x"), /instead of an image/);
  });

  test("rejects bad input before calling the API", async () => {
    const f = fakeInternet(() => png());
    await assert.rejects(fetchGoQr(""), TypeError);
    assert.equal(f.mock.callCount(), 0);
  });

  test("caches answers: the second request doesn't call goQR again", async () => {
    const f = fakeInternet(() => png());
    assert.equal((await getPosterQr("https://oera.test/events/1")).source, "goqr");
    assert.equal((await getPosterQr("https://oera.test/events/1")).source, "cache");
    assert.equal(f.mock.callCount(), 1);
  });

  test("falls back to the local generator when goQR is down (never crashes)", async () => {
    mock.method(console, "warn", () => {});
    fakeInternet(() => { throw new TypeError("fetch failed"); });
    const { png: pic, source } = await getPosterQr("https://oera.test/events/2");
    assert.equal(source, "local");
    assert.deepEqual(pic.subarray(0, 8), PNG.subarray(0, 8)); // still a PNG
  });

  test("ticket QR codes are made locally (the ticket code never leaves OERA)", async () => {
    const f = fakeInternet(() => png());
    const pic = await localQr("OERA-AAAA-BBBB");
    assert.deepEqual(pic.subarray(0, 8), PNG.subarray(0, 8));
    assert.equal(f.mock.callCount(), 0);
  });
});

/* ------------------------------------------------------------ Nager.Date */
describe("Nager.Date (holidayService)", () => {
  test("resolves with the PH holidays of a year (only the fields we need)", async () => {
    const f = fakeInternet(() => json(HOLIDAYS_2026));
    const list = await getPhHolidays(2026);
    assert.equal(list.length, 3);
    assert.deepEqual(list[1], { date: "2026-12-25", name: "Christmas Day", localName: "Araw ng Pasko" });
    assert.match(f.mock.calls[0].arguments[0], /\/PublicHolidays\/2026\/PH$/);
  });

  test("caches a year: one API call for many questions", async () => {
    const f = fakeInternet(() => json(HOLIDAYS_2026));
    assert.equal((await holidayOn("2026-12-30")).name, "Rizal Day");
    assert.equal(await holidayOn("2026-12-29"), null);
    assert.equal(f.mock.callCount(), 1);
  });

  test("questions asked at the same time share ONE API call", async () => {
    const f = fakeInternet(async () => { await new Promise((r) => setTimeout(r, 20)); return json(HOLIDAYS_2026); });
    const answers = await Promise.all([holidayOn("2026-12-25"), holidayOn("2026-12-30"), holidayOn("2026-01-02")]);
    assert.deepEqual(answers.map((h) => h?.name ?? null), ["Christmas Day", "Rizal Day", null]);
    assert.equal(f.mock.callCount(), 1);
  });

  test("rejects when the API is down or times out", async () => {
    fakeInternet(() => new Response("oops", { status: 500 }));
    await assert.rejects(getPhHolidays(2026), /500/);
    mock.restoreAll();
    fakeInternet(() => { throw timeout(); });
    await assert.rejects(getPhHolidays(2027), /timed out/);
  });

  test("boundary: years outside 2000–2100 and bad dates are refused without calling the API", async () => {
    const f = fakeInternet(() => json([]));
    await assert.rejects(getPhHolidays(1999), RangeError);
    await assert.rejects(holidayOn("2026-13-45"), /YYYY-MM-DD/);
    assert.equal(f.mock.callCount(), 0);
  });
});

/* ------------------------------------------------------- Brevo e-mail API */
describe("Brevo e-mail API (mailer) and the notifier", () => {
  test("sends a JSON request with the API key in a header", async () => {
    const f = fakeInternet(() => json({ messageId: "abc" }, 201));
    const mailer = createMailer({ BREVO_API_KEY: "test-key", MAIL_FROM: "OERA <no-reply@school.edu>" });
    assert.equal(mailer.provider, "brevo");
    await mailer.send({ to: "ana@school.edu", subject: "Hi", text: "Hello" });
    const [url, options] = f.mock.calls[0].arguments;
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    assert.equal(options.headers["api-key"], "test-key");
    assert.deepEqual(JSON.parse(options.body).to, [{ email: "ana@school.edu" }]);
    assert.equal(mailer.inlineImages, false); // Brevo: the QR is attached, not shown inline
    assert.deepEqual(parseAddress("OERA <no-reply@school.edu>"), { name: "OERA", email: "no-reply@school.edu" });
  });

  test("HTML and the QR attachment are sent to Brevo as htmlContent + base64", async () => {
    const f = fakeInternet(() => json({ messageId: "abc" }, 201));
    const mailer = createMailer({ BREVO_API_KEY: "k" });
    await mailer.send({ to: "a@b.co", subject: "s", text: "t", html: "<b>hi</b>", attachments: [{ filename: "ticket.png", content: PNG }] });
    const body = JSON.parse(f.mock.calls[0].arguments[1].body);
    assert.equal(body.htmlContent, "<b>hi</b>");
    assert.deepEqual(body.attachment, [{ name: "ticket.png", content: PNG.toString("base64") }]);
  });

  test("the mailer rejects on an error; the notifier catches it (.then/.catch/.finally)", async () => {
    fakeInternet(() => json({ message: "unauthorized" }, 401));
    const mailer = createMailer({ BREVO_API_KEY: "bad-key" });
    await assert.rejects(mailer.send({ to: "a@b.co", subject: "s", text: "t" }), /401/);

    mock.method(console, "error", () => {});
    const notify = createNotifier(mailer);
    await notify.send({ to: "a@b.co", subject: "s", text: "t" }); // resolves: never breaks a request
    assert.deepEqual(notify.stats, { sent: 0, failed: 1, pending: 0 });
  });

  test("without a key or SMTP the mailer only prints (console provider)", () => {
    assert.equal(createMailer({}).provider, "console");
  });
});

/* -------------------------------------------- the API endpoints using them */
describe("API endpoints that use the external APIs", () => {
  let app, db;
  beforeEach(async () => ({ app, db } = await makeApp()));

  test("GET /api/events/:id/poster-qr.png -> PNG from goQR", async () => {
    fakeInternet(() => png());
    const event = eventByTitle(db, "Hackathon Orientation");
    const res = await request(app).get(`/api/events/${event.id}/poster-qr.png`);
    assert.equal(res.status, 200);
    assert.equal(res.headers["content-type"], "image/png");
    assert.equal(res.headers["x-qr-source"], "goqr");
  });

  test("poster QR still works when goQR fails (local fallback), and 404 for a pending event", async () => {
    mock.method(console, "warn", () => {});
    fakeInternet(() => new Response("down", { status: 502 }));
    const event = eventByTitle(db, "Robotics Build Day");
    const res = await request(app).get(`/api/events/${event.id}/poster-qr.png`);
    assert.equal(res.status, 200);
    assert.equal(res.headers["x-qr-source"], "local");

    const pending = eventByTitle(db, "Cybersecurity Awareness Talk");
    assert.equal((await request(app).get(`/api/events/${pending.id}/poster-qr.png`)).status, 404);
  });

  test("GET /api/org/holidays?date= -> the holiday, or null", async () => {
    fakeInternet(() => json(HOLIDAYS_2026));
    const officer = await loginAs(app, "officer@oera.edu");
    const xmas = await officer.get("/api/org/holidays?date=2026-12-25");
    assert.equal(xmas.status, 200);
    assert.equal(xmas.body.holiday.name, "Christmas Day");
    assert.equal((await officer.get("/api/org/holidays?date=2026-12-24")).body.holiday, null);
  });

  test("holidays: friendly 503 when the API is down, 400 for a bad date, 401 for guests", async () => {
    fakeInternet(() => { throw timeout(); });
    const officer = await loginAs(app, "officer@oera.edu");
    const down = await officer.get("/api/org/holidays?date=2026-12-25");
    assert.equal(down.status, 503);
    assert.match(down.body.error, /Couldn't check public holidays/);
    assert.equal((await officer.get("/api/org/holidays?date=Dec-25")).status, 400);
    assert.equal((await request(app).get("/api/org/holidays?date=2026-12-25")).status, 401);
  });
});
