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

if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
  console.warn("⚠ SESSION_SECRET is not set. Set it in your Render environment variables.");
}

const app = createApp({ db });
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`OERA running at http://localhost:${PORT}`);
  console.log(`  Students  → http://localhost:${PORT}/`);
  console.log(`  Officers & advisers → http://localhost:${PORT}/organizer`);
});
