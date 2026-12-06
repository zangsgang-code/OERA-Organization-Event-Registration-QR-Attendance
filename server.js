/* ==========================================================================
   server.js — Starts OERA
   Run:  npm run dev   (development, auto-restart + Tailwind watch)
         npm start     (production)
   ========================================================================== */

// Event dates/times are local; set the school's time zone (Render runs in UTC)
process.env.TZ ||= "Asia/Taipei";

const { openDatabase } = require("./src/db");
const { seedIfEmpty } = require("./src/seed");
const { createApp } = require("./src/app");

const db = openDatabase();

// First run (or a fresh Render disk): load the demo data
if (process.env.SEED_DEMO !== "false" && seedIfEmpty(db)) {
  console.log("✔ Empty database — demo data loaded (password for demo accounts: demo1234)");
}

// createApp() refuses to start in production without SESSION_SECRET
const app = createApp({ db });
if (process.env.NODE_ENV === "production" && !process.env.SMTP_HOST) {
  console.warn("⚠ SMTP_HOST is not set: e-mails (password reset, tickets) are only printed to the log.");
}
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`OERA running at http://localhost:${PORT}`);
  console.log(`  Students  → http://localhost:${PORT}/`);
  console.log(`  Officers & advisers → http://localhost:${PORT}/organizer`);
});
