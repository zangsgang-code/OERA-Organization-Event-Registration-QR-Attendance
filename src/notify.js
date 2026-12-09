/* ==========================================================================
   notify.js — The e-mails OERA sends. Every function is "fire and forget":
   it never throws and the request does not wait for the mail server.
   ========================================================================== */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const prettyDate = (iso) => { const [y, m, d] = iso.split("-"); return `${MONTHS[Number(m) - 1]} ${Number(d)}, ${y}`; };
const when = (e) => `${prettyDate(e.date)}, ${e.startTime}–${e.endTime}`;

// Public address of the site, used for links inside e-mails.
// Set PUBLIC_URL (Render also provides RENDER_EXTERNAL_URL). The Host header is
// only trusted outside production, so nobody can poison links with a fake Host.
function appUrl(req) {
  const fixed = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL;
  if (fixed) return fixed.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") return null;
  return `${req.protocol}://${req.get("host")}`;
}

function make(mailer) {
  const send = (msg) => { Promise.resolve(mailer.send(msg)).catch((e) => console.error("mail error:", e.message)); };
  const many = (users, build) => users.forEach((u) => send({ to: u.email, ...build(u) }));

  return {
    send,

    passwordReset(user, link) {
      send({
        to: user.email,
        subject: "Reset your OERA password",
        text: `Hi ${user.full_name},\n\nUse this link to choose a new password (valid for 1 hour):\n${link}\n\n` +
              `If you did not ask for this, you can ignore this e-mail — your password stays the same.`,
      });
    },

    registered(user, event, base) {
      send({
        to: user.email,
        subject: `You're registered: ${event.title}`,
        text: `Hi ${user.fullName},\n\nYou are registered for "${event.title}" (${event.organization.name}).\n` +
              `When: ${when(event)}\nWhere: ${event.venue}\n\n` +
              `Show your QR ticket at the door: ${base ? `${base}/my-tickets` : "open My Tickets in OERA"}`,
      });
    },

    reviewed(creator, event, approved) {
      if (!creator) return;
      send({
        to: creator.email,
        subject: `${approved ? "Approved" : "Sent back"}: ${event.title}`,
        text: approved
          ? `Hi ${creator.full_name},\n\nYour event "${event.title}" (${when(event)}) was approved. Students can register now.`
          : `Hi ${creator.full_name},\n\nYour event "${event.title}" was sent back by the adviser.\n` +
            `Reason: ${event.reviewNote}\n\nEdit the event and it goes back to the adviser for review.`,
      });
    },

    needsReview(advisers, event) {
      many(advisers, (a) => ({
        subject: `Needs your review: ${event.title}`,
        text: `Hi ${a.full_name},\n\n"${event.title}" (${when(event)}, ${event.venue}) is waiting for your approval in OERA.\n` +
              `Open to: ${event.allowedCourses.length ? `${event.allowedCourses.join(", ")} students only` : "all courses"}`,
      }));
    },

    eventChanged(students, event) {
      many(students, (s) => ({
        subject: `Event updated: ${event.title}`,
        text: `Hi ${s.full_name},\n\nThe details of "${event.title}" changed. Your ticket is still valid.\n` +
              `When: ${when(event)}\nWhere: ${event.venue}`,
      }));
    },

    eventDeleted(students, event) {
      many(students, (s) => ({
        subject: `Event cancelled: ${event.title}`,
        text: `Hi ${s.full_name},\n\n"${event.title}" (${when(event)}) was cancelled by the organizers, ` +
              `so your registration was removed.`,
      }));
    },
  };
}

module.exports = { make, appUrl };
