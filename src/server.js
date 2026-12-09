/* ==========================================================================
   server.js — Starts OERA
   --------------------------------------------------------------------------
   npm start     installs packages (prestart) and starts the server
   npm run dev   restarts on every save (node --watch) and reads .env
   ========================================================================== */

import { openDatabase } from "./db/database.js";
import { seedIfEmpty } from "./db/seed.js";
import { createApp } from "./app.js";

// Event dates/times are local; use the school's time zone (Render runs in UTC)
process.env.TZ ||= "Asia/Taipei";

const db = openDatabase();

// First run, or a fresh free-tier disk on Render: load the sample data
if (process.env.SEED_DEMO !== "false" && seedIfEmpty(db)) {
  console.log("✔ Empty database — sample data loaded (password for every sample account: demo1234)");
}

// createApp() refuses to start in production without SESSION_SECRET
const app = createApp({ db });
const mail = app.locals.mailer.provider;
if (process.env.NODE_ENV === "production" && mail === "console") {
  console.warn("⚠ No e-mail provider set (BREVO_API_KEY or SMTP_HOST): e-mails are only printed to the log.");
}

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => {
  console.log(`OERA running at http://localhost:${PORT}`);
  console.log(`  Students            → http://localhost:${PORT}/`);
  console.log(`  Officers & advisers → http://localhost:${PORT}/organizer`);
  console.log(`  Architecture        → http://localhost:${PORT}/architecture`);
});
