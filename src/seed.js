/* ==========================================================================
   seed.js — Demo data (accounts, events, registrations)
   --------------------------------------------------------------------------
   - Runs automatically when the database is empty (see server.js)
   - `npm run seed` wipes the database and loads the demo data again
   Dates are relative to "today" so the demo always makes sense.

   Demo logins (password for all: demo1234)
     officer@oera.edu   Officer  — Computer Science Society
     adviser@oera.edu   Adviser  — Computer Science Society
     student@oera.edu   Student
     council@oera.edu   Officer  — Student Council
   ========================================================================== */

const { isoDate, makeTicketCode, hashPassword } = require("./utils");

const DEMO_PASSWORD = "demo1234";

function at(date, time, plusMinutes = 0) {
  const d = new Date(`${date}T${time}:00`);
  d.setMinutes(d.getMinutes() + plusMinutes);
  return d.toISOString();
}

function seed(db) {
  const hash = hashPassword(DEMO_PASSWORD); // same demo password for everyone

  const insertOrg = db.prepare("INSERT INTO organizations (name) VALUES (?)");
  const insertUser = db.prepare(`
    INSERT INTO users (role, full_name, email, password_hash, organization_id, position, student_no, course, year_level)
    VALUES (@role, @full_name, @email, @password_hash, @organization_id, @position, @student_no, @course, @year_level)`);
  const insertEvent = db.prepare(`
    INSERT INTO events (organization_id, title, description, venue, date, start_time, end_time, capacity,
                        allowed_courses, status, review_note, reviewed_by, reviewed_at, created_by)
    VALUES (@organization_id, @title, @description, @venue, @date, @start_time, @end_time, @capacity,
            @allowed_courses, @status, @review_note, @reviewed_by, @reviewed_at, @created_by)`);
  const insertReg = db.prepare(`
    INSERT INTO registrations (event_id, user_id, code, registered_at, checked_in_at, check_in_method, checked_in_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);

  const run = db.transaction(() => {
    /* ---------- organizations ---------- */
    const css = insertOrg.run("Computer Science Society").lastInsertRowid;
    const council = insertOrg.run("Student Council").lastInsertRowid;
    const robotics = insertOrg.run("Robotics Club").lastInsertRowid;

    /* ---------- staff ---------- */
    const staff = (role, full_name, email, organization_id, position) =>
      insertUser.run({ role, full_name, email, password_hash: hash, organization_id, position,
                       student_no: null, course: null, year_level: null }).lastInsertRowid;
    const officer = staff("officer", "Alex Rivera", "officer@oera.edu", css, "President");
    const adviser = staff("adviser", "Prof. Maria Lopez", "adviser@oera.edu", css, "Faculty Adviser");
    const councilOfficer = staff("officer", "Bea Santos", "council@oera.edu", council, "Secretary");
    const councilAdviser = staff("adviser", "Dr. Ramon Cruz", "council.adviser@oera.edu", council, "Faculty Adviser");

    /* ---------- students ---------- */
    const names = [
      ["Andrea Santos", "BSCS"], ["Miguel Reyes", "BSIT"], ["Sofia Cruz", "BSCS"],
      ["Joshua Tan", "BSIS"], ["Bianca Lim", "BSIT"], ["Carlo Mendoza", "BSCS"],
      ["Patricia Garcia", "BSIT"], ["Nathan Villanueva", "BSCS"], ["Kyla Ramos", "BSIS"],
      ["Gabriel Torres", "BSIT"], ["Isabel Navarro", "BSCS"], ["Paolo Fernandez", "BSIT"],
      ["Hannah Bautista", "BSCS"], ["Rafael Aquino", "BSIS"], ["Clarisse Dela Cruz", "BSIT"],
      ["Marco Castillo", "BSCS"], ["Erika Flores", "BSIT"], ["Daniel Ong", "BSCS"],
      ["Jasmine Uy", "BSIS"], ["Luis Gonzales", "BSIT"],
    ];
    const students = names.map(([full_name, course], i) =>
      insertUser.run({
        role: "student", full_name,
        // the first student is the easy-to-remember demo login
        email: i === 0 ? "student@oera.edu" : full_name.toLowerCase().replace(/[^a-z]+/g, ".") + "@school.edu",
        password_hash: hash, organization_id: null, position: null,
        student_no: `2023-${String(10010 + i * 37).padStart(5, "0")}`,
        course, year_level: (i % 4) + 1,
      }).lastInsertRowid);

    /* ---------- events ---------- */
    const reviewedAt = at(isoDate(-15), "10:00");
    // Events are "approved" by default in the demo (reviewed by the given adviser)
    const ev = (o) => insertEvent.run({
      description: "", allowed_courses: null, status: "approved", review_note: null,
      reviewed_by: adviser, reviewed_at: reviewedAt, ...o,
    }).lastInsertRowid;

    const events = [
      // [eventId, firstStudent, registered, attended]
      [ev({ organization_id: css, created_by: officer, title: "Intro to Web Development Workshop",
            description: "Hands-on workshop on HTML, CSS and JavaScript basics. Bring your laptop.",
            venue: "Computer Lab 3, ICT Building", date: isoDate(-7), start_time: "13:00", end_time: "16:00", capacity: 30 }), 0, 18, 13],
      [ev({ organization_id: css, created_by: officer, title: "CSS General Assembly",
            description: "Semester kickoff: org updates, budget presentation, and open forum. Attendance is required for all members.",
            venue: "University Gymnasium", date: isoDate(0), start_time: "09:00", end_time: "12:00", capacity: 200 }), 0, 16, 7],
      [ev({ organization_id: css, created_by: officer, title: "Hackathon Orientation",
            description: "Learn the rules, form teams of 3–5, and meet the mentors for this year's 24-hour hackathon.",
            venue: "AVR, Main Building", date: isoDate(5), start_time: "14:00", end_time: "17:00", capacity: 60 }), 0, 11, 0],
      [ev({ organization_id: council, created_by: councilOfficer, reviewed_by: councilAdviser, title: "Leadership Summit 2026",
            description: "A full-day summit for student leaders: talks, workshops and networking. Lunch provided.",
            venue: "University Auditorium", date: isoDate(10), start_time: "08:00", end_time: "15:00", capacity: 150 }), 6, 9, 0],
      [ev({ organization_id: robotics, created_by: null, reviewed_by: null, title: "Robotics Build Day",
            description: "Team-based build session. Kits are provided; teams of 4.",
            venue: "Engineering Hall, Room 204", date: isoDate(14), start_time: "08:00", end_time: "17:00", capacity: 25 }), 10, 7, 0],
    ];

    // Course-exclusive: every student sees it, only BSIT students can register
    ev({ organization_id: css, created_by: officer, allowed_courses: "BSIT", title: "Networking Fundamentals Lab",
         description: "Hands-on cabling, subnetting and router setup. Exclusive to BSIT students.",
         venue: "Network Lab, ICT Building", date: isoDate(18), start_time: "13:00", end_time: "16:00", capacity: 35 });

    // Waiting for the adviser + one that was sent back
    ev({ organization_id: css, created_by: officer, status: "pending", reviewed_by: null, reviewed_at: null, title: "Cybersecurity Awareness Talk",
         description: "Guest speaker from a local security firm on phishing, passwords and safe browsing.",
         venue: "AVR, Main Building", date: isoDate(12), start_time: "10:00", end_time: "12:00", capacity: 120 });
    ev({ organization_id: css, created_by: officer, status: "rejected", reviewed_by: adviser, reviewed_at: reviewedAt,
         review_note: "Please move this to a Saturday and add a faculty chaperone, then resubmit.",
         title: "Esports Night", description: "Friendly tournament night for members.",
         venue: "Student Lounge", date: isoDate(20), start_time: "18:00", end_time: "22:00", capacity: 40 });

    /* ---------- registrations ---------- */
    const today = isoDate(0);
    for (const [eventId, first, count, attended] of events) {
      const e = db.prepare("SELECT * FROM events WHERE id = ?").get(eventId);
      for (let k = 0; k < count; k++) {
        const userId = students[(first + k) % students.length];
        let checkedIn = null, method = null, by = null;
        if (k < attended) {
          checkedIn = e.date === today
            ? new Date(Date.now() - (attended - k) * 4 * 60000).toISOString()
            : at(e.date, e.start_time, -15 + ((k * 7) % 50));
          method = k === 3 ? "manual" : "scan";
          by = officer;
        }
        insertReg.run(eventId, userId, makeTicketCode(), at(e.date, "08:00", -60 * 24 * (3 + (k % 5))), checkedIn, method, by);
      }
    }
  });

  run();
}

// Only seed an empty database
function seedIfEmpty(db) {
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM users").get();
  if (n === 0) {
    seed(db);
    return true;
  }
  return false;
}

// Delete everything (children first because of foreign keys)
function wipe(db) {
  db.exec("DELETE FROM registrations; DELETE FROM events; DELETE FROM users; DELETE FROM organizations;");
  db.exec("DELETE FROM sqlite_sequence;");
}

// `npm run seed`
if (require.main === module) {
  process.env.TZ ||= "Asia/Taipei";
  const { openDatabase } = require("./db");
  const db = openDatabase();
  wipe(db);
  seed(db);
  console.log("✔ Demo data loaded. Log in with officer@oera.edu / adviser@oera.edu / student@oera.edu (password: demo1234)");
}

module.exports = { seed, seedIfEmpty, wipe, DEMO_PASSWORD };
