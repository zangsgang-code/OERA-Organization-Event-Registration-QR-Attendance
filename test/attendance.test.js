/* ==========================================================================
   test/attendance.test.js — services/attendance.js (pure business logic)
   Each function: a positive case, a negative case and a boundary case.
   ========================================================================== */

import "./env.js";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { percent, eventStats, attendanceSummary, averageRate, sumStats } from "../src/services/attendance.js";

describe("percent()", () => {
  test("positive: 13 of 18 is 72%", () => assert.equal(percent(13, 18), 72));
  test("negative: refuses negative numbers and part > whole", () => {
    assert.throws(() => percent(-1, 10), RangeError);
    assert.throws(() => percent(11, 10), /bigger than whole/);
    assert.throws(() => percent("a", 10), RangeError);
  });
  test("boundary: 0 of 0 is null (nothing to divide), all present is 100", () => {
    assert.equal(percent(0, 0), null);
    assert.equal(percent(5, 5), 100);
    assert.equal(percent(0, 5), 0);
  });
});

describe("eventStats()", () => {
  test("positive: registered, present, absent, slots left and rate", () => {
    assert.deepEqual(eventStats(30, 18, 13), { registered: 18, present: 13, absent: 5, slotsLeft: 12, rate: 72 });
  });
  test("negative: more present than registered, or a bad capacity, is an error", () => {
    assert.throws(() => eventStats(30, 5, 6), /present/);
    assert.throws(() => eventStats(-1, 0, 0), /capacity/);
    assert.throws(() => eventStats(2.5, 0, 0), /capacity/);
  });
  test("boundary: a full event has 0 slots left; an empty one has rate 0", () => {
    assert.equal(eventStats(20, 20, 0).slotsLeft, 0);
    assert.equal(eventStats(20, 0, 0).rate, 0);
    assert.equal(eventStats(10, 12, 0).slotsLeft, 0); // never negative
  });
});

describe("attendanceSummary()", () => {
  const t = (checkedInAt, timeStatus) => ({ checkedInAt, event: { timeStatus } });

  test("positive: counts attended, missed and upcoming", () => {
    const tickets = [t("2026-12-01T09:00Z", "ended"), t(null, "ended"), t(null, "upcoming"), t("2026-12-09T09:00Z", "today")];
    assert.deepEqual(attendanceSummary(tickets), { registered: 4, attended: 2, missed: 1, upcoming: 1, rate: 67 });
  });
  test("negative: tickets of events that have not ended are never no-shows", () => {
    const s = attendanceSummary([t(null, "today"), t(null, "upcoming")]);
    assert.equal(s.missed, 0);
    assert.equal(s.rate, null);
  });
  test("boundary: no tickets at all", () => {
    assert.deepEqual(attendanceSummary([]), { registered: 0, attended: 0, missed: 0, upcoming: 0, rate: null });
  });
});

describe("averageRate() and sumStats()", () => {
  const e = (timeStatus, rate, present = 0) => ({ timeStatus, stats: { rate, present } });

  test("positive: averages only events that ended", () => {
    assert.equal(averageRate([e("ended", 80), e("ended", 61), e("upcoming", 0)]), 71);
    assert.equal(sumStats([e("ended", 0, 4), e("today", 0, 6)], "present"), 10);
  });
  test("negative: upcoming events don't pull the average down", () => {
    assert.equal(averageRate([e("upcoming", 0), e("today", 10)]), null);
  });
  test("boundary: an empty list", () => {
    assert.equal(averageRate([]), null);
    assert.equal(sumStats([], "present"), 0);
  });
});
