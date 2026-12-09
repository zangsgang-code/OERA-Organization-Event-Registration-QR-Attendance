/* ==========================================================================
   db.js — Opens the SQLite database and creates the tables
   --------------------------------------------------------------------------
   DB_FILE (env) decides where the database lives:
     - default         ./data/oera.db
     - ":memory:"      in-memory database (used by the tests)
   ========================================================================== */

const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

function openDatabase(file = process.env.DB_FILE || path.join(__dirname, "..", "data", "oera.db")) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });

  const db = new Database(file);
  db.pragma("journal_mode = WAL"); // better for concurrent reads
  db.pragma("foreign_keys = ON");

  const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  db.exec(schema);
  migrate(db);
  return db;
}

// Small upgrades for databases created by an older version of OERA.
// CREATE TABLE IF NOT EXISTS never changes an existing table, so new columns
// are added here. Existing rows keep their data.
function migrate(db) {
  const hasColumn = (table, column) =>
    db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);

  // v1.1 — course-exclusive events (NULL = open to all courses)
  if (!hasColumn("events", "allowed_courses")) {
    db.exec("ALTER TABLE events ADD COLUMN allowed_courses TEXT");
  }
  // v1.2 — the course a student typed after picking "Other"
  if (!hasColumn("users", "course_other")) {
    db.exec("ALTER TABLE users ADD COLUMN course_other TEXT");
  }
}

module.exports = { openDatabase };
