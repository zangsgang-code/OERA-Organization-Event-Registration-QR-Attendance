/* ==========================================================================
   ai-slop/compare.slop.js — The SAME tests against both versions of one feature
   --------------------------------------------------------------------------
   Feature: "can this student register for this event?"
     engineered  src/services/registrationRules.js -> checkRegistration()
     AI slop     ai-slop/feature/canRegister.js    -> canRegister()  (one prompt, no review)

   Run:  npm run test:slop        (the slop version is EXPECTED to fail tests)
   This file is not named *.test.js, so `npm test` does not run it.
   ========================================================================== */

import { describe, test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { checkRegistration } from "../src/services/registrationRules.js";
import { isoDate, timeStatus } from "../src/utils/dates.js";

process.env.TZ = "Asia/Taipei";
const SLOP_FILE = path.join(import.meta.dirname, "feature", "canRegister.js");

// The slop file uses CommonJS (module.exports) in an ES-module project, so it
// can't be imported. To still test its LOGIC we run it in a small sandbox.
function loadSlop() {
  const sandbox = { module: { exports: {} }, Date };
  vm.runInNewContext(fs.readFileSync(SLOP_FILE, "utf8"), sandbox);
  return sandbox.module.exports;
}

/* ------------------------------------------------------------ scenarios
   One event description, turned into the shape each version expects. */
const base = { status: "approved", days: 5, capacity: 30, registered: 10, courses: [] };
const bscs = { id: 99, role: "student", course: "BSCS" };

const SCENARIOS = [
  { name: "open, approved, upcoming event with free seats", event: {}, student: bscs, allowed: true },
  { name: "the last free seat can still be taken", event: { registered: 29 }, student: bscs, allowed: true },
  { name: "a full event is refused", event: { registered: 30 }, student: bscs, allowed: false },
  { name: "registering twice is refused", event: {}, student: bscs, already: true, allowed: false },
  { name: "an event that ended yesterday is refused", event: { days: -1 }, student: bscs, allowed: false },
  { name: "an event happening TODAY (3 PM) still accepts sign-ups", event: { days: 0 }, student: bscs, allowed: true },
  { name: "an event the adviser has NOT approved is refused", event: { status: "pending" }, student: bscs, allowed: false },
  { name: "a BSIT-only event refuses a BSCS student", event: { courses: ["BSIT"] }, student: bscs, allowed: false },
  { name: "an officer account can't register as a student", event: {}, student: { id: 500, role: "officer" }, allowed: false },
  { name: "nobody logged in is refused (no crash)", event: {}, student: null, allowed: false },
];

function engineeredEvent(e) {
  const date = isoDate(e.days);
  return { status: e.status, date, timeStatus: timeStatus({ date }), capacity: e.capacity, stats: { registered: e.registered }, allowedCourses: e.courses };
}
function slopEvent(e, student, already) {
  // the slop function wants a list of registered student ids
  const ids = Array.from({ length: e.registered }, (_, i) => i + 1);
  if (already && student) ids[0] = student.id;
  return { date: isoDate(e.days), capacity: e.capacity, registeredStudents: ids, status: e.status, allowedCourses: e.courses };
}

const VERSIONS = {
  engineered: (s) => {
    const e = { ...base, ...s.event };
    try { return checkRegistration(engineeredEvent(e), s.student, !!s.already); } catch { return false; }
  },
  "AI slop": (s, canRegister) => {
    const e = { ...base, ...s.event };
    return canRegister(slopEvent(e, s.student, s.already), s.student);
  },
};

const results = []; // for docs/slop-test-results.txt

for (const [version, run] of Object.entries(VERSIONS)) {
  describe(`${version} version`, () => {
    let canRegister;
    before(() => {
      // Freeze the clock at 3 PM today, so "today" scenarios are the same on every run
      const now = new Date(`${isoDate(0)}T15:00:00`);
      mock.timers.enable({ apis: ["Date"], now });
      if (version === "AI slop") canRegister = loadSlop();
    });
    after(() => mock.timers.reset());

    test("can be imported by the ES-module project", async () => {
      const ok = version === "engineered" || await import(SLOP_FILE).then(() => true, () => false);
      results.push([version, "can be imported by the ES-module project", ok]);
      assert.ok(ok, "module.exports is CommonJS: `import` fails in a \"type\": \"module\" project");
    });

    for (const s of SCENARIOS) {
      test(s.name, () => {
        let got;
        try { got = run(s, canRegister) === true; } catch (err) { got = `crash: ${err.message}`; }
        results.push([version, s.name, got === s.allowed]);
        assert.equal(got, s.allowed);
      });
    }

    test("tells the student WHY they can't register", () => {
      let message = null;
      if (version === "engineered") {
        try { checkRegistration(engineeredEvent({ ...base, registered: 30 }), bscs); } catch (err) { message = err.message; }
      } else {
        message = canRegister(slopEvent({ ...base, registered: 30 }, bscs), bscs) === false ? null : "?";
      }
      results.push([version, "tells the student WHY they can't register", typeof message === "string"]);
      assert.equal(typeof message, "string", "only true/false comes back, so the page can't explain the refusal");
    });
  });
}

// Write the score table for the README and the Compare page
after(() => {
  const names = [...new Set(results.map((r) => r[1]))];
  const mark = (v, n) => (results.find((r) => r[0] === v && r[1] === n)?.[2] ? "PASS" : "FAIL");
  const width = Math.max(...names.map((n) => n.length));
  const lines = [
    `Same tests, two versions of "can this student register?"  (${new Date().toISOString().slice(0, 10)})`,
    "",
    `${"Test".padEnd(width)}  Engineered  AI slop`,
    `${"-".repeat(width)}  ----------  -------`,
    ...names.map((n) => `${n.padEnd(width)}  ${mark("engineered", n).padEnd(10)}  ${mark("AI slop", n)}`),
    "",
    ...Object.keys(VERSIONS).map((v) => {
      const mine = results.filter((r) => r[0] === v);
      return `${v}: ${mine.filter((r) => r[2]).length} of ${mine.length} passed`;
    }),
  ];
  const out = path.join(import.meta.dirname, "..", "docs", "slop-test-results.txt");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, lines.join("\n") + "\n");
});
