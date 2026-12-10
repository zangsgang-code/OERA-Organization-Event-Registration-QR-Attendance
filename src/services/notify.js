/* ==========================================================================
   services/notify.js — The e-mails OERA sends, driven by EVENTS
   --------------------------------------------------------------------------
   Controllers don't send e-mail themselves. They announce what happened:
       notify.emit("registered", { user, event, base })
   and the listeners below (EventEmitter, built-in `events` module) build the
   message and hand it to the mailer. The request never waits for the mail
   server and a failed e-mail never breaks a request.
   ========================================================================== */

import { EventEmitter } from "node:events";
import { registrationEmail } from "./emailTemplates.js";
import { localQr } from "./qrService.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const prettyDate = (iso) => { const [y, m, d] = iso.split("-"); return `${MONTHS[Number(m) - 1]} ${Number(d)}, ${y}`; };
const when = (e) => `${prettyDate(e.date)}, ${e.startTime}–${e.endTime}`;

// Public address of the site, used for links inside e-mails.
// Set PUBLIC_URL (Render also provides RENDER_EXTERNAL_URL). The Host header is
// only trusted outside production, so nobody can poison links with a fake Host.
export function appUrl(req) {
  const fixed = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL;
  if (fixed) return fixed.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") return null;
  return `${req.protocol}://${req.get("host")}`;
}

export function createNotifier(mailer) {
  const notify = new EventEmitter();
  notify.stats = { sent: 0, failed: 0, pending: 0 };

  // Promise chain with .then / .catch / .finally (fire and forget)
  notify.send = (msg) => {
    notify.stats.pending++;
    return Promise.resolve()
      .then(() => mailer.send(msg))
      .then(() => { notify.stats.sent++; })
      .catch((err) => {
        notify.stats.failed++;
        console.error(`E-mail to ${msg.to} failed:`, err.message);
      })
      .finally(() => { notify.stats.pending--; });
  };
  const many = (users, build) => users.forEach((u) => notify.send({ to: u.email, ...build(u) }));

  /* ------------------------------------------------ the listeners */

  notify.on("passwordReset", ({ user, link }) => notify.send({
    to: user.email,
    subject: "Reset your OERA password",
    text: `Hi ${user.full_name},\n\nUse this link to choose a new password (valid for 1 hour):\n${link}\n\n` +
          `If you did not ask for this, you can ignore this e-mail — your password stays the same.`,
  }));

  // The student's confirmation: HTML + text, with the QR ticket as a PNG
  notify.on("registered", ({ user, event, ticket, base }) => {
    const inlineQr = mailer.inlineImages !== false;
    const mail = registrationEmail({ user, event, ticket, link: base ? `${base}/my-tickets` : null, inlineQr });
    return localQr(ticket.code, 400)
      .then((png) => notify.send({
        to: user.email,
        ...mail,
        attachments: [{ filename: `ticket-${ticket.code}.png`, content: png, ...(inlineQr ? { cid: "ticket-qr" } : {}) }],
      }))
      .catch((err) => console.error("Could not build the ticket e-mail:", err.message));
  });

  notify.on("reviewed", ({ creator, event, approved }) => {
    if (!creator) return;
    notify.send({
      to: creator.email,
      subject: `${approved ? "Approved" : "Sent back"}: ${event.title}`,
      text: approved
        ? `Hi ${creator.full_name},\n\nYour event "${event.title}" (${when(event)}) was approved. Students can register now.`
        : `Hi ${creator.full_name},\n\nYour event "${event.title}" was sent back by the adviser.\n` +
          `Reason: ${event.reviewNote}\n\nEdit the event and it goes back to the adviser for review.`,
    });
  });

  notify.on("needsReview", ({ advisers, event }) => many(advisers, (a) => ({
    subject: `Needs your review: ${event.title}`,
    text: `Hi ${a.full_name},\n\n"${event.title}" (${when(event)}, ${event.venue}) is waiting for your approval in OERA.\n` +
          `Open to: ${event.allowedCourses.length ? `${event.allowedCourses.join(", ")} students only` : "all courses"}`,
  })));

  notify.on("eventChanged", ({ students, event }) => many(students, (s) => ({
    subject: `Event updated: ${event.title}`,
    text: `Hi ${s.full_name},\n\nThe details of "${event.title}" changed. Your ticket is still valid.\n` +
          `When: ${when(event)}\nWhere: ${event.venue}`,
  })));

  notify.on("eventDeleted", ({ students, event }) => many(students, (s) => ({
    subject: `Event cancelled: ${event.title}`,
    text: `Hi ${s.full_name},\n\n"${event.title}" (${when(event)}) was cancelled by the organizers, ` +
          `so your registration was removed.`,
  })));

  return notify;
}
