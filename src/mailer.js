/* ==========================================================================
   mailer.js — Sends e-mail (password reset, ticket, event notices)
   --------------------------------------------------------------------------
   SMTP_HOST set      -> real e-mail through nodemailer
   SMTP_HOST missing  -> the message is printed to the console instead
                         (handy on your own computer, nothing is lost)
   A failed e-mail never breaks a request: errors are only logged.

   SMTP_HOST  SMTP_PORT (587)  SMTP_USER  SMTP_PASS  SMTP_SECURE (true/false)
   MAIL_FROM  e.g. "OERA <no-reply@school.edu>"
   ========================================================================== */

function createMailer(env = process.env) {
  let transport = null;
  if (env.SMTP_HOST) {
    transport = require("nodemailer").createTransport({
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT) || 587,
      secure: env.SMTP_SECURE === "true",
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
  }
  const from = env.MAIL_FROM || "OERA <no-reply@oera.local>";

  return {
    enabled: !!transport,
    async send({ to, subject, text }) {
      if (!to) return;
      if (!transport) {
        if (env.NODE_ENV !== "test") console.log(`\n✉  [e-mail not configured] To: ${to}\n   Subject: ${subject}\n${text}\n`);
        return;
      }
      try {
        await transport.sendMail({ from, to, subject, text });
      } catch (err) {
        console.error(`E-mail to ${to} failed:`, err.message);
      }
    },
  };
}

// For tests: remembers every message instead of sending it
function createTestMailer() {
  const outbox = [];
  return { enabled: true, outbox, async send(msg) { if (msg.to) outbox.push(msg); } };
}

module.exports = { createMailer, createTestMailer };
