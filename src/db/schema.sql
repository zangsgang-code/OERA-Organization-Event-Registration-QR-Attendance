-- ===========================================================================
-- OERA database schema (SQLite)
-- Four tables: organizations, users, events, registrations
-- ===========================================================================

PRAGMA foreign_keys = ON;

-- A student organization (e.g. "Computer Science Society")
CREATE TABLE IF NOT EXISTS organizations (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Everyone who can log in.
--   role = 'student' -> uses student_no, course, year_level
--   role = 'officer' -> belongs to an organization, manages events & check-in
--   role = 'adviser' -> belongs to an organization, approves events, read-only reports
CREATE TABLE IF NOT EXISTS users (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  role             TEXT    NOT NULL CHECK (role IN ('student', 'officer', 'adviser')),
  full_name        TEXT    NOT NULL,
  email            TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash    TEXT    NOT NULL,
  -- staff only
  organization_id  INTEGER REFERENCES organizations(id),
  position         TEXT,
  -- students only
  student_no       TEXT    UNIQUE COLLATE NOCASE,
  course           TEXT,
  course_other     TEXT,          -- typed by the student when course = 'Other'
  year_level       INTEGER,
  created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- An event created by an officer.
--   status: 'pending'  -> waiting for the adviser
--           'approved' -> visible to students, registration open
--           'rejected' -> sent back to the officers with a note
CREATE TABLE IF NOT EXISTS events (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id  INTEGER NOT NULL REFERENCES organizations(id),
  title            TEXT    NOT NULL,
  description      TEXT    NOT NULL DEFAULT '',
  venue            TEXT    NOT NULL,
  date             TEXT    NOT NULL,              -- 'YYYY-MM-DD'
  start_time       TEXT    NOT NULL,              -- 'HH:MM'
  end_time         TEXT    NOT NULL,              -- 'HH:MM'
  capacity         INTEGER NOT NULL CHECK (capacity > 0),
  -- Who may register: NULL = open to all courses,
  -- otherwise a comma-separated list of courses, e.g. 'BSCS,BSIT'
  allowed_courses  TEXT,
  -- academic | tech | leadership | arts | sports | health | community | faith | career | social
  category         TEXT    NOT NULL DEFAULT 'academic',
  status           TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  review_note      TEXT,
  reviewed_by      INTEGER REFERENCES users(id),
  reviewed_at      TEXT,
  created_by       INTEGER REFERENCES users(id),
  created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- A student's registration (= ticket) for one event.
-- `code` is the random value inside the QR code.
CREATE TABLE IF NOT EXISTS registrations (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id         INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code             TEXT    NOT NULL UNIQUE,
  registered_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  checked_in_at    TEXT,                          -- NULL = not checked in yet
  check_in_method  TEXT    CHECK (check_in_method IN ('scan', 'manual')),
  checked_in_by    INTEGER REFERENCES users(id),
  UNIQUE (event_id, user_id)                      -- one ticket per student per event
);

CREATE INDEX IF NOT EXISTS idx_events_org      ON events(organization_id);
CREATE INDEX IF NOT EXISTS idx_events_date     ON events(date);
CREATE INDEX IF NOT EXISTS idx_reg_event       ON registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_reg_user        ON registrations(user_id);
