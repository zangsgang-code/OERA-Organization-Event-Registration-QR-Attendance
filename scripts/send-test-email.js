// npm run email:test -- you@example.com
// Sends one sample "You're registered" e-mail with the settings in .env, so you
// can check BREVO_API_KEY / SMTP_* before the presentation.
import { createMailer } from "../src/services/mailer.js";
import { registrationEmail } from "../src/services/emailTemplates.js";
import { localQr } from "../src/services/qrService.js";

try { process.loadEnvFile(); } catch { /* no .env: use the real environment */ }

const to = process.argv[2];
if (!to) {
  console.error("Usage: npm run email:test -- you@example.com");
  process.exit(1);
}

const mailer = createMailer();
if (!mailer.enabled) {
  console.error("No e-mail provider is set. Add BREVO_API_KEY (or SMTP_HOST, SMTP_USER, SMTP_PASS) to .env first.");
  process.exit(1);
}

const ticket = { code: "OERA-TEST-2026" };
const event = { title: "Sample Event — e-mail test", date: "2026-12-14", startTime: "09:00", endTime: "11:00",
  venue: "University Gymnasium", organization: { name: "Computer Science Society" } };
const mail = registrationEmail({ user: { fullName: "Test Student" }, event, ticket,
  link: process.env.PUBLIC_URL ? `${process.env.PUBLIC_URL}/my-tickets` : null, inlineQr: mailer.inlineImages !== false });

mailer.send({ to, ...mail, attachments: [{ filename: "ticket-OERA-TEST-2026.png", content: await localQr(ticket.code), cid: "ticket-qr" }] })
  .then(() => console.log(`✔ Sent through ${mailer.provider} to ${to}. Check the inbox (and the spam folder).`))
  .catch((err) => { console.error(`✖ ${mailer.provider} failed: ${err.message}`); process.exitCode = 1; });
