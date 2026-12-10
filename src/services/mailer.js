/* ==========================================================================
   services/mailer.js — Sends e-mail (tickets, password reset, event notices)
   --------------------------------------------------------------------------
   Picks the first one that is configured:
     BREVO_API_KEY set -> Brevo transactional e-mail API (free tier, EXTERNAL API)
     SMTP_HOST set     -> any SMTP server through nodemailer
     neither           -> the message is printed to the console (local use)
   send({ to, subject, text, html?, attachments? }) always returns a Promise;
   it REJECTS when the provider fails, and notify.js decides what to do with
   that (log it — never break a request).
     attachments: [{ filename, content: Buffer, cid? }]  (cid = shown inside the HTML)

   Render's FREE plan blocks SMTP ports 25/465/587, so on Render use Brevo
   (it sends over HTTPS). Gmail SMTP is fine for local testing.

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
      inlineImages: false, // Brevo can't show cid: pictures; they are attached instead
      async send({ to, subject, text, html, attachments = [] }) {
        if (!to) return;
        const body = { sender: parseAddress(from), to: [{ email: to }], subject, textContent: text };
        if (html) body.htmlContent = html;
        if (attachments.length) body.attachment = attachments.map((a) => ({ name: a.filename, content: Buffer.from(a.content).toString("base64") }));
        const res = await fetch(BREVO_URL, {
          method: "POST",
          signal: AbortSignal.timeout(8000),
          headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(body),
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
      inlineImages: true,
      async send({ to, subject, text, html, attachments = [] }) {
        if (to) await transport.sendMail({ from, to, subject, text, html, attachments });
      },
    };
  }

  /* ---- 3. console only ---- */
  return {
    provider: "console",
    enabled: false,
    inlineImages: true,
    async send({ to, subject, text, attachments = [] }) {
      if (!to || env.NODE_ENV === "test") return;
      const files = attachments.length ? `   Attached: ${attachments.map((a) => a.filename).join(", ")}\n` : "";
      console.log(`\n✉  [e-mail not configured] To: ${to}\n   Subject: ${subject}\n${files}${text}\n`);
    },
  };
}

// For tests: remembers every message instead of sending it
export function createTestMailer() {
  const outbox = [];
  return { provider: "test", enabled: true, inlineImages: true, outbox, async send(msg) { if (msg.to) outbox.push(msg); } };
}
