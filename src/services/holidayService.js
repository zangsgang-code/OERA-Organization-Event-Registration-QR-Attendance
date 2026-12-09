/* ==========================================================================
   services/holidayService.js — Philippine public holidays (EXTERNAL API)
   --------------------------------------------------------------------------
   Nager.Date (https://date.nager.at, free, no key). When an officer picks a
   date for a new event, the form warns them if it is a public holiday
   (campus closed, fewer students).

   - Called from our server, never from the browser.
   - 5-second timeout (AbortSignal.timeout) and a check of response.ok.
   - Cached per year for 24 hours: holidays rarely change, and this keeps us
     far inside the free limits. If the API fails and we have an older copy,
     that copy is used instead.
   - Nager.Date announced that its v3 endpoints end on 31 January 2027.
     The base URL is in NAGER_URL so it can be switched without code changes.
   ========================================================================== */

import { isDate } from "../utils/validators.js";
import { HttpError } from "../utils/httpError.js";

export const NAGER_URL = process.env.NAGER_URL || "https://date.nager.at/api/v3";
const TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const cache = new Map();    // year -> { holidays, savedAt }
const inFlight = new Map(); // year -> Promise: ten officers asking at once = ONE API call
export const clearHolidayCache = () => { cache.clear(); inFlight.clear(); };

/**
 * All PH public holidays of a year: [{ date: "2026-12-25", name: "Christmas Day", localName }]
 * Resolves with the list, or rejects with an Error when the API can't be reached.
 */
export async function getPhHolidays(year) {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 2000 || y > 2100) throw new RangeError("year must be between 2000 and 2100");

  const hit = cache.get(y);
  if (hit && Date.now() - hit.savedAt < CACHE_TTL_MS) return hit.holidays;
  if (inFlight.has(y)) return inFlight.get(y);

  const request = loadYear(y, hit);
  inFlight.set(y, request);
  return request;
}

// One real call to Nager.Date (try...catch...finally)
async function loadYear(y, stale) {
  try {
    const res = await fetch(`${NAGER_URL}/PublicHolidays/${y}/PH`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "application/json", "User-Agent": "OERA/1.0 (school event attendance system)" },
    });
    if (!res.ok) throw new Error(`Holiday API returned ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error("Holiday API returned an unexpected answer");

    const holidays = data.map((h) => ({ date: h.date, name: h.name, localName: h.localName }));
    cache.set(y, { holidays, savedAt: Date.now() });
    return holidays;
  } catch (err) {
    if (stale) return stale.holidays; // an older copy is better than nothing
    throw new Error(err.name === "TimeoutError" ? "Holiday API timed out" : err.message, { cause: err });
  } finally {
    inFlight.delete(y); // success or failure: the next question may call the API again
  }
}

/**
 * The holiday on a date, or null.  holidayOn("2026-12-25") -> { date, name, localName }
 * Throws HttpError(400) for a bad date; rejects when the API is down.
 */
export async function holidayOn(date) {
  if (!isDate(date)) throw new HttpError(400, "Please give a date as YYYY-MM-DD.", { date: "Invalid date." });
  const holidays = await getPhHolidays(date.slice(0, 4));
  return holidays.find((h) => h.date === date) || null;
}
