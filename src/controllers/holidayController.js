/* ==========================================================================
   controllers/holidayController.js — Public-holiday check (Nager.Date)
   Routes: src/routes/org.js  GET /api/org/holidays?date=YYYY-MM-DD
                              GET /api/org/holidays?year=2026
   The browser calls OUR server; only the server talks to Nager.Date.
   ========================================================================== */

import { HttpError } from "../utils/httpError.js";
import { getPhHolidays, holidayOn } from "../services/holidayService.js";

export async function holidays(req, res) {
  try {
    if (req.query.date) {
      const holiday = await holidayOn(String(req.query.date));
      return res.json({ date: req.query.date, holiday });
    }
    const year = Number(req.query.year) || new Date().getFullYear();
    res.json({ year, holidays: await getPhHolidays(year) });
  } catch (err) {
    if (err instanceof HttpError || err instanceof RangeError) {
      throw err instanceof HttpError ? err : new HttpError(400, err.message);
    }
    // The external API failed: a friendly message, never a crash
    throw new HttpError(503, "Couldn't check public holidays right now. You can still save the event.");
  }
}
