/* ==========================================================================
   test/utils.test.js — validators, dates, ticket codes, passwords, invite codes
   Includes resolved AND rejected Promise tests for the async helpers.
   ========================================================================== */

import "./env.js";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { isEmail, isDate, isTime, text, validate } from "../src/utils/validators.js";
import { isoDate, timeStatus } from "../src/utils/dates.js";
import { makeTicketCode, isTicketCode } from "../src/utils/codes.js";
import { hashPassword, verifyPassword, passwordProblem } from "../src/utils/passwords.js";
import { inviteCode, checkInviteCode, makeResetToken, readResetToken } from "../src/services/invites.js";
import { HttpError } from "../src/utils/httpError.js";
import { csvCell, toCsv, attendanceCsv, csvFileName } from "../src/services/csvService.js";

describe("validators", () => {
  test("positive", () => {
    assert.equal(isEmail("ana@school.edu"), true);
    assert.equal(isDate("2026-12-25"), true);
    assert.equal(isTime("23:59"), true);
    assert.equal(text("  hi  "), "hi");
  });
  test("negative", () => {
    assert.equal(isEmail("ana@"), false);
    assert.equal(isDate("25/12/2026"), false);
    assert.equal(isTime("24:00"), false);
    assert.equal(text(42), "");
  });
  test("boundary: text() cuts at the limit; 00:00 is a valid time", () => {
    assert.equal(text("abcdef", 3), "abc");
    assert.equal(isTime("00:00"), true);
  });
  test("validate() throws ONE 400 error with every wrong field", () => {
    assert.doesNotThrow(() => validate([["a", false, "x"]]));
    assert.throws(() => validate([["a", true, "A is wrong"], ["b", true, "B is wrong"], ["c", false, "fine"]]),
      (err) => err instanceof HttpError && err.status === 400 && Object.keys(err.fields).join() === "a,b");
  });
});

describe("dates", () => {
  test("isoDate adds days, also across months and years", () => {
    assert.equal(isoDate(1, new Date(2026, 11, 31, 12)), "2027-01-01");
    assert.equal(isoDate(-1, new Date(2026, 2, 1, 12)), "2026-02-28");
  });
  test("timeStatus compares with today (boundary: today itself)", () => {
    assert.equal(timeStatus({ date: "2026-12-10" }, "2026-12-09"), "upcoming");
    assert.equal(timeStatus({ date: "2026-12-09" }, "2026-12-09"), "today");
    assert.equal(timeStatus({ date: "2026-12-08" }, "2026-12-09"), "ended");
  });
});

describe("ticket codes (crypto)", () => {
  test("codes look like OERA-XXXX-XXXX and are not repeated", () => {
    const codes = new Set(Array.from({ length: 500 }, makeTicketCode));
    assert.equal(codes.size, 500);
    for (const c of codes) assert.ok(isTicketCode(c), c);
  });
  test("look-alike characters (0, O, 1, I) are never used", () => {
    assert.equal(isTicketCode("OERA-0O1I-AAAA"), false);
  });
});

describe("passwords", () => {
  test("passwordProblem: good, too short, no number, same as e-mail", () => {
    assert.equal(passwordProblem("goodpass1", "a@b.co"), null);
    assert.match(passwordProblem("short1"), /8 characters/);
    assert.match(passwordProblem("onlyletters"), /number/);
    assert.match(passwordProblem("a@b.co1234", "a@b.co1234"), /email/);
  });
  test("boundary: exactly 8 characters is enough; 73 bytes is too long", () => {
    assert.equal(passwordProblem("abcdefg1"), null);
    assert.match(passwordProblem("a".repeat(72) + "1"), /72/);
  });
  test("async: hashPassword resolves with a bcrypt hash that verifyPassword accepts", async () => {
    const hash = await hashPassword("goodpass1");
    assert.match(hash, /^\$2[aby]\$/);
    assert.equal(await verifyPassword("goodpass1", hash), true);
    assert.equal(await verifyPassword("wrongpass1", hash), false);
  });
  test("async: hashPassword REJECTS when there is no password", async () => {
    await assert.rejects(hashPassword(undefined));
  });
});

describe("invite codes and reset tokens (HMAC)", () => {
  test("the right code for the right organization and role", () => {
    const code = inviteCode("secret", 3, "officer");
    assert.match(code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    assert.equal(checkInviteCode("secret", 3, "officer", code.toLowerCase().replace("-", " ")), true);
    assert.equal(checkInviteCode("secret", 3, "adviser", code), false);
    assert.equal(checkInviteCode("other-secret", 3, "officer", code), false);
  });
  test("reset tokens expire and can't be changed", () => {
    const user = { id: 5, password_hash: "$2b$04$abc" };
    const token = makeResetToken("secret", user);
    assert.equal(readResetToken("secret", token).uid, 5);
    assert.equal(readResetToken("secret", token.slice(0, -2) + "xx"), null);
    assert.equal(readResetToken("secret", makeResetToken("secret", user, -1)), null);
    assert.equal(readResetToken("secret", 42), null);
  });
});

describe("CSV export (server)", () => {
  test("cells are quoted, quotes doubled, formulas neutralised", () => {
    assert.equal(csvCell('say "hi"'), '"say ""hi"""');
    assert.equal(csvCell("=HYPERLINK(1)"), `"'=HYPERLINK(1)"`);
    assert.equal(csvCell(-5), '"-5"');
    assert.equal(csvCell(null), '""');
    assert.equal(toCsv([["a", 1], ["b", 2]]), '"a","1"\r\n"b","2"');
  });
  test("attendance sheet: present, no-show, and the file name", () => {
    const event = { title: "CSS General Assembly!", date: "2026-12-01", timeStatus: "ended" };
    const s = (name) => ({ fullName: name, studentNo: "1", email: "e", course: "Other", courseOther: "BS Bio", yearLevel: 1 });
    const csv = attendanceCsv(event, [
      { student: s("Ana"), checkedInAt: "2026-12-01T01:00Z", checkInMethod: "scan", code: "OERA-AAAA-BBBB" },
      { student: s("Ben"), checkedInAt: null, checkInMethod: null, code: "OERA-CCCC-DDDD" },
    ]);
    const lines = csv.split("\r\n");
    assert.equal(lines.length, 3);
    assert.match(lines[1], /"Present"/);
    assert.match(lines[2], /"No-show"/);
    assert.match(lines[1], /"BS Bio"/);
    assert.equal(csvFileName(event), "css-general-assembly-2026-12-01-attendance.csv");
  });
});
