/* ==========================================================================
   db/seed.js — Sample data (made-up people, every password hashed)
   --------------------------------------------------------------------------
   - Loaded automatically when the database is empty (see src/server.js),
     so a free Render instance with a temporary disk always has data.
   - `npm run seed` wipes the database and loads the sample data again.
   Dates are relative to "today" so the demo always makes sense.

   What you get (all accounts use the password  demo1234):
     20 organizations · 20 advisers · 20 officers · 40 students
     25 events (approved, pending, rejected; past, today, upcoming)
     250+ registrations with check-ins and no-shows

   Easy logins for the demo:
     officer@oera.edu   Officer  — Computer Science Society
     adviser@oera.edu   Adviser  — Computer Science Society
     student@oera.edu   Student  — BSCS
     council@oera.edu   Officer  — Student Council
   ========================================================================== */

import { pathToFileURL } from "node:url";
import { isoDate, at } from "../utils/dates.js";
import { makeTicketCode } from "../utils/codes.js";
import { hashPasswordSync } from "../utils/passwords.js";

export const DEMO_PASSWORD = "demo1234";

/* --------------------------------------------------- the extra organizations
   [organization, adviser name, officer name, officer position, their event]
   event: [title, venue, days from today, start, end, capacity, registered, attended, status]  */
const MORE_ORGS = [
  ["Multimedia Arts Guild", "Prof. Liza Manalo", "Kevin Sarmiento", "President",
    ["Digital Poster Design Clinic", "Mac Lab, Arts Building", -12, "13:00", "16:00", 30, 14, 11]],
  ["Engineering Society", "Engr. Roberto Dizon", "Trisha Valdez", "President",
    ["Bridge-Building Challenge", "Engineering Hall Lobby", -5, "08:00", "12:00", 40, 16, 12]],
  ["Accountancy Society", "Prof. Amelia Robles", "Jerome Cabrera", "Vice President",
    ["Tax Season Mock Audit", "Room 305, Business Building", 4, "09:00", "12:00", 50, 9, 0]],
  ["Nursing Students Association", "Dr. Celia Ventura", "Angela Mercado", "President",
    ["Basic Life Support Refresher", "Skills Lab, Health Sciences", -20, "08:00", "11:00", 25, 12, 10]],
  ["Future Educators Circle", "Prof. Danilo Santiago", "Mae Gutierrez", "Secretary",
    ["Lesson Planning Workshop", "Education Building, Room 2", 8, "13:00", "15:00", 35, 7, 0]],
  ["Psychology Society", "Dr. Irene Balagtas", "Paolo Estrada", "President",
    ["Mental Health Awareness Forum", "AVR, Main Building", -3, "14:00", "16:00", 80, 18, 15]],
  ["Hospitality Management League", "Chef Marco Ilagan", "Rica Domingo", "Treasurer",
    ["Table Setting & Service Demo", "HM Training Kitchen", 11, "10:00", "12:00", 20, 6, 0]],
  ["Criminology Society", "Prof. Arnel Pacheco", "Jessa Lacson", "President",
    ["Forensic Science Talk", "Criminology Lab", -9, "09:00", "11:00", 60, 15, 9]],
  ["Math Circle", "Prof. Victor Tolentino", "Dianne Salazar", "Auditor",
    ["Problem-Solving Marathon", "Room 210, Science Building", 6, "13:00", "17:00", 30, 10, 0]],
  ["Debate Society", "Atty. Grace Villareal", "Renz Aguilar", "President",
    ["Parliamentary Debate Night", "Function Hall", -14, "17:00", "20:00", 45, 13, 13]],
  ["Campus Ministry", "Fr. Joel Santos", "Lea Concepcion", "Committee Head",
    ["Advent Recollection", "University Chapel", 2, "08:00", "11:00", 100, 17, 0]],
  ["Dance Troupe", "Prof. Carla Espino", "Bryan Ocampo", "President",
    ["Open Dance Workshop", "University Gymnasium", 15, "15:00", "17:00", 40, 8, 0]],
  ["University Chorale", "Prof. Ramon Ylagan", "Faith Soriano", "Vice President",
    ["Christmas Concert Rehearsal", "Music Room, Arts Building", 1, "16:00", "18:00", 30, 5, 0, "pending"]],
  ["Environmental Club", "Dr. Teresa Abad", "Ivan Mangubat", "President",
    ["Coastal Clean-Up Drive", "Lingayen Beach Assembly Area", -27, "06:00", "10:00", 70, 20, 16]],
  ["Red Cross Youth", "Prof. Henry Quiambao", "Joy Panganiban", "Secretary",
    ["Blood Donation Orientation", "Clinic Conference Room", 9, "09:00", "10:30", 50, 11, 0]],
  ["Photography Club", "Prof. Nina Bernardo", "Carl Lazaro", "President",
    ["Photo Walk: Campus Landmarks", "Main Gate", 21, "15:00", "18:00", 25, 4, 0, "rejected"]],
  ["Esports Club", "Prof. Glenn Ramirez", "Mika Javier", "President",
    ["Mobile Legends Scrimmage", "Student Lounge", -1, "17:00", "21:00", 32, 19, 17]],
];

// The category of each sample event (see src/utils/categories.js)
const CATEGORY_OF = {
  "Intro to Web Development Workshop": "tech", "CSS General Assembly": "academic", "Hackathon Orientation": "tech",
  "Leadership Summit 2026": "leadership", "Robotics Build Day": "tech", "Networking Fundamentals Lab": "tech",
  "Cybersecurity Awareness Talk": "tech", "Esports Night": "social",
  "Digital Poster Design Clinic": "arts", "Bridge-Building Challenge": "academic", "Tax Season Mock Audit": "career",
  "Basic Life Support Refresher": "health", "Lesson Planning Workshop": "academic", "Mental Health Awareness Forum": "health",
  "Table Setting & Service Demo": "career", "Forensic Science Talk": "academic", "Problem-Solving Marathon": "academic",
  "Parliamentary Debate Night": "leadership", "Advent Recollection": "faith", "Open Dance Workshop": "arts",
  "Christmas Concert Rehearsal": "social", "Coastal Clean-Up Drive": "community", "Blood Donation Orientation": "community",
  "Photo Walk: Campus Landmarks": "arts", "Mobile Legends Scrimmage": "sports",
};

const MORE_STUDENTS = [
  ["Aaron Villamor", "BSCE"], ["Bea Fajardo", "BSN"], ["Christian Lagman", "BSA"], ["Danica Pineda", "BSEd"],
  ["Elijah Morales", "BSME"], ["Frances Ocampo", "BSPsych"], ["Gio Manalastas", "BSHM"], ["Hazel Ignacio", "BSCrim"],
  ["Ian Cordero", "BSCpE"], ["Joanna Rivera", "BSBA"], ["Kristoffer Dee", "BSMath"], ["Lara Santos", "BEEd"],
  ["Mark Anthony Velasco", "BSEE"], ["Nicole Agustin", "BSMT"], ["Oliver Paguio", "BSTM"], ["Pia Dimaculangan", "ABComm"],
  ["Quincy Lorenzo", "BSArch"], ["Rachelle Bonifacio", "BSPharm"], ["Samuel Ferrer", "BSEMC"],
  ["Lorenzo Pascual", "Other", "BS Marine Biology"],
];

const emailOf = (name, domain) =>
  name.toLowerCase().replace(/^(prof|dr|engr|atty|fr|chef)\.?\s+/, "").replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "") + domain;

export function seed(db) {
  const hash = hashPasswordSync(DEMO_PASSWORD); // hashed once, same demo password for everyone

  const insertOrg = db.prepare("INSERT INTO organizations (name) VALUES (?)");
  const insertUser = db.prepare(`
    INSERT INTO users (role, full_name, email, password_hash, organization_id, position, student_no, course, course_other, year_level)
    VALUES (@role, @full_name, @email, @password_hash, @organization_id, @position, @student_no, @course, @course_other, @year_level)`);
  const insertEvent = db.prepare(`
    INSERT INTO events (organization_id, title, description, venue, date, start_time, end_time, capacity,
                        allowed_courses, category, status, review_note, reviewed_by, reviewed_at, created_by)
    VALUES (@organization_id, @title, @description, @venue, @date, @start_time, @end_time, @capacity,
            @allowed_courses, @category, @status, @review_note, @reviewed_by, @reviewed_at, @created_by)`);
  const addEvent = (e) => insertEvent.run({ category: CATEGORY_OF[e.title] || "academic", ...e }).lastInsertRowid;
  const insertReg = db.prepare(`
    INSERT INTO registrations (event_id, user_id, code, registered_at, checked_in_at, check_in_method, checked_in_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);

  const user = (u) => insertUser.run({
    organization_id: null, position: null, student_no: null, course: null, course_other: null, year_level: null,
    password_hash: hash, ...u,
  }).lastInsertRowid;
  const staff = (role, full_name, email, organization_id, position) =>
    user({ role, full_name, email, organization_id, position });

  const reviewedAt = at(isoDate(-15), "10:00");
  const today = isoDate(0);

  // Registers students[first .. first+count-1]; the first `attended` checked in
  function register(eventId, studentIds, count, attended, officerId) {
    const e = db.prepare("SELECT * FROM events WHERE id = ?").get(eventId);
    for (let k = 0; k < count; k++) {
      let checkedIn = null, method = null, by = null;
      if (k < attended) {
        checkedIn = e.date === today
          ? new Date(Date.now() - (attended - k) * 4 * 60000).toISOString()
          : at(e.date, e.start_time, -15 + ((k * 7) % 50));
        method = k === 3 ? "manual" : "scan";
        by = officerId;
      }
      insertReg.run(eventId, studentIds[k % studentIds.length], makeTicketCode(),
        at(e.date, "08:00", -60 * 24 * (3 + (k % 5))), checkedIn, method, by);
    }
  }

  const run = db.transaction(() => {
    /* ---------- the three main demo organizations ---------- */
    const css = insertOrg.run("Computer Science Society").lastInsertRowid;
    const council = insertOrg.run("Student Council").lastInsertRowid;
    const robotics = insertOrg.run("Robotics Club").lastInsertRowid;

    const officer = staff("officer", "Alex Rivera", "officer@oera.edu", css, "President");
    const adviser = staff("adviser", "Prof. Maria Lopez", "adviser@oera.edu", css, "Faculty Adviser");
    const councilOfficer = staff("officer", "Bea Santos", "council@oera.edu", council, "Secretary");
    const councilAdviser = staff("adviser", "Dr. Ramon Cruz", "council.adviser@oera.edu", council, "Faculty Adviser");
    const roboticsOfficer = staff("officer", "Jun Navarro", "jun.navarro@oera.edu", robotics, "President");
    const roboticsAdviser = staff("adviser", "Engr. Paula Reyes", "paula.reyes@oera.edu", robotics, "Faculty Adviser");

    /* ---------- students ---------- */
    const names = [
      ["Andrea Santos", "BSCS"], ["Miguel Reyes", "BSIT"], ["Sofia Cruz", "BSCS"],
      ["Joshua Tan", "BSIS"], ["Bianca Lim", "BSIT"], ["Carlo Mendoza", "BSCS"],
      ["Patricia Garcia", "BSIT"], ["Nathan Villanueva", "BSCS"], ["Kyla Ramos", "BSIS"],
      ["Gabriel Torres", "BSIT"], ["Isabel Navarro", "BSCS"], ["Paolo Fernandez", "BSIT"],
      ["Hannah Bautista", "BSCS"], ["Rafael Aquino", "BSIS"], ["Clarisse Dela Cruz", "BSIT"],
      ["Marco Castillo", "BSCS"], ["Erika Flores", "BSIT"], ["Daniel Ong", "BSCS"],
      ["Jasmine Uy", "BSIS"], ["Luis Gonzales", "BSIT"],
      ...MORE_STUDENTS,
    ];
    const students = names.map(([full_name, course, course_other = null], i) => user({
      role: "student", full_name, course, course_other,
      // the first student is the easy-to-remember demo login
      email: i === 0 ? "student@oera.edu" : emailOf(full_name, "@school.edu"),
      student_no: `2023-${String(10010 + i * 37).padStart(5, "0")}`,
      year_level: (i % 4) + 1,
    }));
    const first20 = students.slice(0, 20);   // used by the main demo events
    const newer20 = students.slice(20);      // used by the other organizations' events

    /* ---------- events of the main organizations ---------- */
    // Events are "approved" by default in the demo (reviewed by the given adviser)
    const ev = (o) => addEvent({
      description: "", allowed_courses: null, status: "approved", review_note: null,
      reviewed_by: adviser, reviewed_at: reviewedAt, ...o,
    });

    const mainEvents = [
      // [eventId, first student, registered, attended, checked in by]
      [ev({ organization_id: css, created_by: officer, title: "Intro to Web Development Workshop",
            description: "Hands-on workshop on HTML, CSS and JavaScript basics. Bring your laptop.",
            venue: "Computer Lab 3, ICT Building", date: isoDate(-7), start_time: "13:00", end_time: "16:00", capacity: 30 }), 0, 18, 13, officer],
      [ev({ organization_id: css, created_by: officer, title: "CSS General Assembly",
            description: "Semester kickoff: org updates, budget presentation, and open forum. Attendance is required for all members.",
            venue: "University Gymnasium", date: isoDate(0), start_time: "09:00", end_time: "12:00", capacity: 200 }), 0, 16, 7, officer],
      [ev({ organization_id: css, created_by: officer, title: "Hackathon Orientation",
            description: "Learn the rules, form teams of 3–5, and meet the mentors for this year's 24-hour hackathon.",
            venue: "AVR, Main Building", date: isoDate(5), start_time: "14:00", end_time: "17:00", capacity: 60 }), 0, 11, 0, officer],
      [ev({ organization_id: council, created_by: councilOfficer, reviewed_by: councilAdviser, title: "Leadership Summit 2026",
            description: "A full-day summit for student leaders: talks, workshops and networking. Lunch provided.",
            venue: "University Auditorium", date: isoDate(10), start_time: "08:00", end_time: "15:00", capacity: 150 }), 6, 9, 0, councilOfficer],
      [ev({ organization_id: robotics, created_by: roboticsOfficer, reviewed_by: roboticsAdviser, title: "Robotics Build Day",
            description: "Team-based build session. Kits are provided; teams of 4.",
            venue: "Engineering Hall, Room 204", date: isoDate(14), start_time: "08:00", end_time: "17:00", capacity: 25 }), 10, 7, 0, roboticsOfficer],
    ];
    for (const [eventId, firstStudent, count, attended, by] of mainEvents) {
      const ids = [...first20.slice(firstStudent), ...first20.slice(0, firstStudent)];
      register(eventId, ids, count, attended, by);
    }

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

    /* ---------- 17 more organizations, each with an adviser, an officer and an event ---------- */
    MORE_ORGS.forEach(([orgName, adviserName, officerName, position, e], i) => {
      const orgId = insertOrg.run(orgName).lastInsertRowid;
      const adv = staff("adviser", adviserName, emailOf(adviserName, "@oera.edu"), orgId, "Faculty Adviser");
      const off = staff("officer", officerName, emailOf(officerName, "@oera.edu"), orgId, position);
      const [title, venue, days, start, end, capacity, registered, attended, status = "approved"] = e;
      const eventId = addEvent({
        organization_id: orgId, title, venue, capacity, status,
        description: `${title} — organized by the ${orgName}.`,
        date: isoDate(days), start_time: start, end_time: end, allowed_courses: null,
        review_note: status === "rejected" ? "Please add a safety plan for the walk route, then resubmit." : null,
        reviewed_by: status === "pending" ? null : adv,
        reviewed_at: status === "pending" ? null : reviewedAt,
        created_by: off,
      });
      if (status === "approved") {
        const ids = [...newer20.slice(i % 20), ...newer20.slice(0, i % 20)];
        register(eventId, ids, registered, attended, off);
      }
    });
  });

  run();
}

// Only seed an empty database
export function seedIfEmpty(db) {
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM users").get();
  if (n === 0) {
    seed(db);
    return true;
  }
  return false;
}

// Delete everything (children first because of foreign keys)
export function wipe(db) {
  db.exec("DELETE FROM registrations; DELETE FROM events; DELETE FROM users; DELETE FROM organizations;");
  db.exec("DELETE FROM sqlite_sequence;");
}

// Counts per role and per table (README + `npm run seed` output)
export function sampleCounts(db) {
  const roles = Object.fromEntries(db.prepare("SELECT role, COUNT(*) AS n FROM users GROUP BY role").all().map((r) => [r.role, r.n]));
  const count = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
  return { roles, organizations: count("organizations"), events: count("events"), registrations: count("registrations") };
}

// `npm run seed`  (runs only when this file is started directly)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.env.TZ ||= "Asia/Taipei";
  const { openDatabase } = await import("./database.js");
  const db = openDatabase();
  wipe(db);
  seed(db);
  console.log("✔ Sample data loaded:", JSON.stringify(sampleCounts(db)));
  console.log("  Log in with officer@oera.edu / adviser@oera.edu / student@oera.edu (password: demo1234)");
}
