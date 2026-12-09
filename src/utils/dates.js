/* ==========================================================================
   utils/dates.js — Local dates ("YYYY-MM-DD") and an event's time status
   The server's time zone comes from the TZ environment variable.
   These are synchronous helpers: pure calculations, nothing to wait for.
   ========================================================================== */

const pad = (n) => String(n).padStart(2, "0");

// Local date as "YYYY-MM-DD", plus or minus N days
export function isoDate(offsetDays = 0, from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "upcoming" | "today" | "ended", comparing the event date with today
export function timeStatus(event, today = isoDate(0)) {
  if (event.date > today) return "upcoming";
  if (event.date < today) return "ended";
  return "today";
}

// ISO timestamp for a local date + "HH:MM", shifted by some minutes (seed data)
export function at(date, time, plusMinutes = 0) {
  const d = new Date(`${date}T${time}:00`);
  d.setMinutes(d.getMinutes() + plusMinutes);
  return d.toISOString();
}
