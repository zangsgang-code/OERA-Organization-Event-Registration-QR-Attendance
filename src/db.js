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
  return db;
}

module.exports = { openDatabase };
