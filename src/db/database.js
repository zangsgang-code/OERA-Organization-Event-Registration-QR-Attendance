/* ==========================================================================
   db/database.js — Opens the SQLite database and creates the tables
   --------------------------------------------------------------------------
   DB_FILE (env) decides where the database lives:
     - default         ./data/oera.db
     - ":memory:"      in-memory database (used by the tests)

   SYNC ON PURPOSE: better-sqlite3 is a synchronous driver. SQLite runs inside
   this process and a typical query takes well under a millisecond, which is
   faster than the bookkeeping of a Promise. It also makes transactions safe
   (two students can't take the last seat at the same time). Slow work that
   waits on the network (e-mail, external APIs) is always async instead.
   ========================================================================== */

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const ROOT = path.join(import.meta.dirname, "..", "..");

export function openDatabase(file = process.env.DB_FILE || path.join(ROOT, "data", "oera.db")) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });

  const db = new Database(file);
  db.pragma("journal_mode = WAL"); // better for concurrent reads
  db.pragma("foreign_keys = ON");

  // Read once at start-up (sync is fine here: no visitor is waiting yet)
  const schema = fs.readFileSync(path.join(import.meta.dirname, "schema.sql"), "utf8");
  db.exec(schema);
  migrate(db);
  return db;
}

// Small upgrades for databases created by an older version of OERA.
// CREATE TABLE IF NOT EXISTS never changes an existing table, so new columns
// are added here. Existing rows keep their data.
export function migrate(db) {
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
  // v1.3 — event categories (older events become "academic")
  if (!hasColumn("events", "category")) {
    db.exec("ALTER TABLE events ADD COLUMN category TEXT NOT NULL DEFAULT 'academic'");
  }
}
