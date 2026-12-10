/* ==========================================================================
   services/emailTemplates.js — The registration confirmation e-mail
   --------------------------------------------------------------------------
   E-mail apps ignore <style> blocks and most modern CSS, so the HTML uses
   tables and inline styles only. Every message also has a plain-text part.
   ========================================================================== */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// "2026-12-14" -> "Monday, Dec 14, 2026"
export function longDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${DAYS[new Date(y, m - 1, d).getDay()]}, ${MONTHS[m - 1]} ${d}, ${y}`;
}
// "13:30" -> "1:30 PM"
export function time12(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
// Text from users goes into HTML: escape it
export const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * You're registered — with the QR ticket.
 *   inlineQr: true  -> the QR picture is shown inside the message (cid:ticket-qr)
 *             false -> the picture is only attached (Brevo can't show cid images)
 * Returns { subject, text, html }.
 */
export function registrationEmail({ user, event, ticket, link, inlineQr = true }) {
  const when = `${longDate(event.date)} · ${time12(event.startTime)} – ${time12(event.endTime)}`;
  const e = (v) => escapeHtml(v);
  const firstName = String(user.fullName).split(" ")[0];

  const text = [
    `Hi ${firstName},`,
    "",
    `You're registered for "${event.title}" (${event.organization.name}).`,
    "",
    `When:   ${when}`,
    `Where:  ${event.venue}`,
    `Ticket: ${ticket.code}`,
    "",
    "Show the QR code (attached, and in My Tickets) at the entrance. It works once, only for you.",
    link ? `My Tickets: ${link}` : "Open My Tickets in OERA to see your QR code.",
    "",
    "Can't go? Cancel in OERA before the event so someone else can take your seat.",
    "",
    "— OERA · Organization Event Registration & QR Attendance",
  ].join("\n");

  const row = (label, value) => `
    <tr><td style="padding:6px 0;color:#687385;font-size:13px;width:84px;vertical-align:top">${label}</td>
        <td style="padding:6px 0;color:#111827;font-size:15px;font-weight:600">${value}</td></tr>`;

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>You're registered</title></head>
<body style="margin:0;padding:0;background:#eef1f5;font-family:'Segoe UI',Arial,Helvetica,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden">Your QR ticket for ${e(event.title)} · ${e(when)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f5;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
        <tr><td style="background:#0b1b4d;padding:22px 28px">
          <span style="display:inline-block;background:#2453ff;color:#fff;font-weight:800;font-size:13px;padding:6px 9px;border-radius:8px">QR</span>
          <span style="color:#ffffff;font-weight:800;font-size:18px;vertical-align:middle;margin-left:8px">OERA</span>
        </td></tr>
        <tr><td style="height:6px;background:#ffc531"></td></tr>
        <tr><td style="padding:28px 28px 8px">
          <div style="color:#1d45d6;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase">You're registered ✓</div>
          <h1 style="margin:8px 0 6px;color:#111827;font-size:24px;line-height:1.25">${e(event.title)}</h1>
          <div style="color:#687385;font-size:14px">by ${e(event.organization.name)}</div>
        </td></tr>
        <tr><td style="padding:12px 28px">
          <p style="margin:0 0 12px;color:#3b4556;font-size:15px">Hi ${e(firstName)}, your seat is saved. Here are the details:</p>
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
            ${row("When", e(when))}
            ${row("Where", e(event.venue))}
            ${row("Ticket", `<span style="font-family:Consolas,monospace;letter-spacing:.08em">${e(ticket.code)}</span>`)}
          </table>
        </td></tr>
        <tr><td align="center" style="padding:16px 28px">
          <table role="presentation" cellpadding="0" cellspacing="0" style="border:2px dashed #b9cbff;border-radius:14px">
            <tr><td align="center" style="padding:18px 22px">
              ${inlineQr
                ? `<img src="cid:ticket-qr" width="200" height="200" alt="QR code ${e(ticket.code)}" style="display:block;border:0">`
                : `<div style="font-size:15px;color:#111827;font-weight:700">Your QR ticket is attached</div>
                   <div style="font-size:13px;color:#687385;margin-top:4px">ticket-${e(ticket.code)}.png</div>`}
              <div style="font-size:13px;color:#687385;margin-top:10px">Show this at the entrance. It works once, only for you.</div>
            </td></tr>
          </table>
        </td></tr>
        ${link ? `<tr><td align="center" style="padding:8px 28px 24px">
          <a href="${e(link)}" style="display:inline-block;background:#2453ff;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 26px;border-radius:10px">Open My Tickets</a>
        </td></tr>` : ""}
        <tr><td style="padding:18px 28px;background:#f5f7fa;color:#687385;font-size:12px;line-height:1.6">
          Can't go? Cancel in OERA before the event so someone else can take your seat.<br>
          You received this because you registered for an event in OERA — Organization Event Registration &amp; QR Attendance.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  return { subject: `You're registered: ${event.title}`, text, html };
}
