/* ==========================================================================
   services/attendance.js — Attendance numbers (pure business logic)
   --------------------------------------------------------------------------
   No database and no Express here: plain functions that take numbers or
   arrays and return results, so they are easy to unit-test
   (test/attendance.test.js).
   ========================================================================== */

// Whole-number percentage; null when there is nothing to divide by
export function percent(part, whole) {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || part < 0 || whole < 0) {
    throw new RangeError("percent() needs two non-negative numbers");
  }
  if (part > whole) throw new RangeError("part can't be bigger than whole");
  return whole === 0 ? null : Math.round((part / whole) * 100);
}

/**
 * The live numbers shown on an event card.
 *   eventStats(30, 18, 13) -> { registered: 18, present: 13, absent: 5, slotsLeft: 12, rate: 72 }
 */
export function eventStats(capacity, registered = 0, present = 0) {
  if (!Number.isInteger(capacity) || capacity < 0) throw new RangeError("capacity must be a whole number ≥ 0");
  if (present > registered) throw new RangeError("present can't be more than registered");
  return {
    registered,
    present,
    absent: registered - present,
    slotsLeft: Math.max(0, capacity - registered),
    rate: percent(present, registered) ?? 0,
  };
}

/**
 * A student's own record across their tickets.
 * A ticket counts as "missed" (no-show) once its event has ended without a check-in.
 *   tickets: [{ checkedInAt, event: { timeStatus } }]
 */
export function attendanceSummary(tickets) {
  const attended = tickets.filter((t) => t.checkedInAt).length;
  const missed = tickets.filter((t) => !t.checkedInAt && t.event.timeStatus === "ended").length;
  return {
    registered: tickets.length,
    attended,
    missed,
    upcoming: tickets.length - attended - missed,
    rate: percent(attended, attended + missed),
  };
}

// Average attendance rate of events that already ended (null if none ended)
export function averageRate(events) {
  const ended = events.filter((e) => e.timeStatus === "ended");
  if (!ended.length) return null;
  const total = ended.reduce((sum, e) => sum + e.stats.rate, 0);
  return Math.round(total / ended.length);
}

// Sum one stats field over a list of events: sumStats(events, "present")
export const sumStats = (events, key) => events.reduce((n, e) => n + e.stats[key], 0);
