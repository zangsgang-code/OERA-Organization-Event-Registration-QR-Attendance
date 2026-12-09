/* ==========================================================================
   services/mailer.js — Sends e-mail (tickets, password reset, event notices)
   --------------------------------------------------------------------------
   Picks the first one that is configured:
     BREVO_API_KEY set -> Brevo transactional e-mail API (free tier, EXTERNAL API)
     SMTP_HOST set     -> any SMTP server through nodemailer
     neither           -> the message is printed to the console (local use)
   send() always returns a Promise; it REJECTS when the provider fails, and
   notify.js decides what to do with that (log it — never break a request).

   Brevo docs: https://developers.brevo.com/reference/sendtransacemail
   MAIL_FROM must be a sender address you verified in Brevo.
   ========================================================================== */

import nodemailer from "nodemailer";

export const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

// "OERA <no-reply@school.edu>" -> { name: "OERA", email: "no-reply@school.edu" }
export function parseAddress(from) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from || "");
  return m ? { name: m[1] || undefined, email: m[2] } : { email: String(from || "").trim() };
}

export function createMailer(env = process.env) {
  const from = env.MAIL_FROM || "OERA <no-reply@oera.local>";

  /* ---- 1. Brevo REST API ---- */
  if (env.BREVO_API_KEY) {
    return {
      provider: "brevo",
      enabled: true,
      async send({ to, subject, text }) {
        if (!to) return;
        const res = await fetch(BREVO_URL, {
          method: "POST",
          signal: AbortSignal.timeout(8000),
          headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ sender: parseAddress(from), to: [{ email: to }], subject, textContent: text }),
        });
        if (!res.ok) throw new Error(`Brevo returned ${res.status}`);
      },
    };
  }

  /* ---- 2. SMTP ---- */
  if (env.SMTP_HOST) {
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT) || 587,
      secure: env.SMTP_SECURE === "true",
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
    return {
      provider: "smtp",
      enabled: true,
      async send({ to, subject, text }) {
        if (to) await transport.sendMail({ from, to, subject, text });
      },
    };
  }

  /* ---- 3. console only ---- */
  return {
    provider: "console",
    enabled: false,
    async send({ to, subject, text }) {
      if (to && env.NODE_ENV !== "test") console.log(`\n✉  [e-mail not configured] To: ${to}\n   Subject: ${subject}\n${text}\n`);
    },
  };
}

// For tests: remembers every message instead of sending it
export function createTestMailer() {
  const outbox = [];
  return { provider: "test", enabled: true, outbox, async send(msg) { if (msg.to) outbox.push(msg); } };
}
