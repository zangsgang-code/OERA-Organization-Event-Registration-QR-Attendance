# OERA — Organization Event Registration & QR Attendance

**The problem:** Student organizations use paper attendance sheets. They are easy to fake
(a friend signs for you) and slow to tally.

**The solution:** Officers create events, the adviser approves them, students register online
and each gets a **unique one-time QR ticket**. At the door, officers **scan** the QR.
Attendance and no-show reports are ready right away.

**Stack:** Node.js · Express · SQLite (better-sqlite3) · `qrcode` (npm) · Tailwind CSS v4 ·
Jest + Supertest · deploys on Render

---

## 👥 Users & what they can do

| | Student | Officer | Adviser |
|---|:-:|:-:|:-:|
| Browse approved events | ✔ | ✔ (preview) | ✔ (preview) |
| Register (1 click) → QR ticket, cancel registration | ✔ | | |
| My Tickets + own attendance history | ✔ | | |
| Create / edit / delete events (start as **pending**) | | ✔ | |
| Make an event **exclusive to certain courses** (e.g. BSIT only) | | ✔ | sees it when approving |
| **Approve** or **reject** (with a reason) events | | | ✔ |
| Check-in scanner (camera, image, typed code) | | ✔ | |
| Attendance & no-show reports, CSV, print | | ✔ | ✔ (read-only) |
| Mark present manually / undo a check-in | | ✔ | |
| Students page (attendance record per student) | | ✔ | ✔ |

Officers and advisers only see **their own organization's** events and students.

**Course-exclusive events:** in *Create event*, **Who can register?** is either *Open to all courses*
or *Specific courses only* (tick one or more, e.g. BSIT, BSN, Other). Every student still sees
the event on the homepage with an orange **"BSIT only"** badge, but students of other courses get a
disabled *Not for BSCS* button, and the server refuses their registration too. Logged-in students can
filter the homepage with **Only events open to (their course)**. A student's course is **locked after
sign-up** (Profile shows it read-only), so nobody can switch course just to join an exclusive event.
Students who already registered keep their ticket if an event is later restricted.

**Courses / programs:** the list (33 programs in groups such as Computing, Engineering, Business,
Education, Health Sciences) lives in **one file, `public/js/courses.js`**. The sign-up and profile
dropdowns, the event *Exclusive to* picker and the server checks all read it, so to add a program you
only edit that file. A student who picks **Other** must type their course in **Specify your course**;
that text is shown on their profile, ticket, reports and student list (events can still be made
exclusive to "Other").

**Event life cycle:**
`Officer creates → pending → Adviser approves → students can register → scan at the door → report`
If the adviser rejects it, the officer sees the note, edits the event, and it goes back to *pending*.

---

## ▶ Run it in VS Code

**Requirements:** [Node.js 22 LTS](https://nodejs.org) (or newer).

```bash
npm install        # install packages
npm run dev        # start server + Tailwind watcher (auto-reload)
```

Open **http://localhost:3000**

| Who | URL |
|---|---|
| Students | `http://localhost:3000/` |
| Officers & advisers | `http://localhost:3000/organizer` |

The first start creates `data/oera.db` and loads demo data.

### Demo accounts (password for all: `demo1234`)

| Email | Role | Organization |
|---|---|---|
| `student@oera.edu` | Student (Andrea Santos) | — |
| `officer@oera.edu` | Officer (President) | Computer Science Society |
| `adviser@oera.edu` | Adviser | Computer Science Society |
| `council@oera.edu` | Officer | Student Council |
| `council.adviser@oera.edu` | Adviser | Student Council |

Demo data includes an event happening **today**, a past event with attendance, one event
**waiting for approval**, and one that was **sent back** by the adviser.

### npm scripts

| Command | What it does |
|---|---|
| `npm run dev` | Server with auto-restart + Tailwind rebuild on save |
| `npm start` | Start the server (production) |
| `npm run build` | Build the minified Tailwind CSS (`public/css/app.css`) |
| `npm test` | Run all Jest + Supertest tests |
| `npm run seed` | **Wipe** the database and load the demo data again |

---

## 🧪 Try the full flow (5 minutes)

1. **Officer** (`/organizer`, officer@oera.edu) → Events → *Create event* → it shows *Waiting for adviser*.
2. **Adviser** (adviser@oera.edu, in another browser/incognito) → *Approvals* → **Approve**.
3. **Student** (`/`, student@oera.edu) → the event now appears → *Register* → QR ticket → *Download ticket*.
4. **Officer** → *Check-in Scanner* → choose the event → *Scan from image* (pick the PNG) or *Start camera*.
   ✅ *Checked in*. Scan again → ⚠️ *Already checked in*. Type `OERA-FAKE-0000` → ❌ *Invalid ticket*.
5. **Reports** and **Students** update. The student's **My Tickets** shows *Attended*.

> The camera only works on `localhost` or `https` (Render gives you https).

---

## 📁 Folder structure

```
oera/
├── server.js                  ← starts the app (npm start)
├── src/
│   ├── app.js                 ← builds the Express app (also used by tests)
│   ├── db.js                  ← opens SQLite + creates tables
│   ├── schema.sql             ← the 4 tables
│   ├── seed.js                ← demo data (npm run seed)
│   ├── queries.js             ← reusable event/ticket queries
│   ├── utils.js               ← dates, ticket codes, validation, HttpError
│   ├── middleware/auth.js     ← who is logged in, role checks, page guards
│   ├── routes/
│   │   ├── auth.js            ← /api/auth    sign up, login, profile
│   │   ├── events.js          ← /api/events  public list, register, cancel
│   │   ├── tickets.js         ← /api/tickets my tickets, QR PNG (qrcode npm)
│   │   ├── org.js             ← /api/org     officer & adviser features
│   │   └── pages.js           ← which URL shows which HTML page
│   └── styles/tailwind.css    ← Tailwind entry + theme colors + components
├── views/                     ← HTML pages (only served through routes/pages.js)
│   ├── student/               ← index, event, login, signup, my-tickets, profile
│   ├── organizer/             ← login, signup, dashboard, events, approvals,
│   │                             checkin, reports, students, account
│   └── 404.html
├── public/                    ← static files
│   ├── css/app.css            ← BUILT by Tailwind (don't edit)
│   ├── js/api.js              ← fetch wrapper
│   ├── js/courses.js          ← THE course/program list (browser + server)
│   ├── js/ui.js               ← icons, header/sidebar, dropdown, ticket image
│   ├── js/pages/*.js          ← one script per page
│   └── img/favicon.svg
├── tests/                     ← Jest + Supertest (109 tests)
├── data/                      ← SQLite database file (created automatically)
├── render.yaml                ← Render deployment blueprint
└── .env.example               ← environment variables
```

**Why are pages in `views/` and not `public/`?** So nobody can open a protected page directly.
`routes/pages.js` checks the login and role first, then sends the HTML.

---

## 🗄 Database (SQLite)

| Table | Key columns |
|---|---|
| `organizations` | `id, name` |
| `users` | `id, role (student/officer/adviser), full_name, email, password_hash, organization_id, position, student_no, course, course_other (typed when course = Other), year_level` |
| `events` | `id, organization_id, title, venue, date, start_time, end_time, capacity, allowed_courses (NULL = all, or e.g. `BSCS,BSIT`), status (pending/approved/rejected), review_note, reviewed_by, created_by` |
| `registrations` | `id, event_id, user_id, code (in the QR), checked_in_at, check_in_method, checked_in_by` — unique per (event, student) |

**Upgrading an existing database:** `src/db.js` adds new columns automatically when the server
starts (your data is kept; old events stay open to all courses).

Tip: install the **SQLite Viewer** extension (suggested by VS Code) and click `data/oera.db`.

---

## 🔌 API

All responses are JSON. Errors look like `{ "error": "message", "fields": { "email": "..." } }`.

| Method & path | Who | Purpose |
|---|---|---|
| `POST /api/auth/signup/student` | guest | Create student account |
| `POST /api/auth/signup/staff` | guest | Create officer/adviser account |
| `POST /api/auth/login` · `POST /api/auth/logout` | — | Log in / out |
| `GET /api/auth/me` · `PUT /api/auth/me` · `PUT /api/auth/password` | logged in | Profile |
| `GET /api/events` · `GET /api/events/:id` | anyone | Approved events |
| `POST /api/events/:id/register` · `DELETE …/register` | student | Register / cancel |
| `GET /api/tickets/mine` | student | My tickets + summary |
| `GET /api/tickets/:id/qr.png` | owner / org staff | QR image |
| `GET /api/org/dashboard` · `GET /api/org/events` | officer, adviser | Overview, events |
| `POST /api/org/events` · `PUT /api/org/events/:id` · `DELETE …` | officer | Manage events. Optional `audience: "all" \| "courses"` + `courses: ["BSIT", …]` |
| `POST /api/org/events/:id/review` | adviser | `{ decision: "approve" \| "reject", note }` |
| `GET /api/org/events/:id/report` | officer, adviser | Attendee list |
| `POST /api/org/checkin` | officer | `{ eventId, code }` → `ok` · `duplicate` · `wrong-event` · `invalid` |
| `POST /api/org/registrations/:id/manual` · `…/undo` | officer | Manual check-in / undo |
| `GET /api/org/students` | officer, adviser | Attendance per student |

---

## 🔒 How it stops fake attendance

| Paper sheet problem | How OERA handles it |
|---|---|
| Friends sign for absent students | Each QR belongs to one student account and is shown in person |
| Same ticket used twice | Second scan → *Already checked in* (database only updates once) |
| Made-up names / fake QR | Codes are random (`OERA-7KXM-P42H`); unknown codes → *Invalid ticket* |
| Ticket for another event | *Wrong event* |
| Unapproved events | Students can't see or register until the adviser approves |
| Slow tallying | Live counts, no-show lists, CSV export |

**Other security:** passwords hashed with bcrypt · signed, httpOnly login cookie (`cookie-session`) ·
helmet security headers · login rate limit · every `/api/org` request is limited to the user's
own organization · all user text is escaped before display.

---

## 🧪 Tests (Jest + Supertest)

```bash
npm test
```

Each test file uses a fresh **in-memory** SQLite database with the demo data.

| File | Covers |
|---|---|
| `tests/auth.test.js` | sign up, duplicates, login/logout, roles' home page, profile, password |
| `tests/events.test.js` | public visibility, who can create, approval workflow, edit/delete rules |
| `tests/checkin.test.js` | register, full/duplicate, QR access, ok/duplicate/invalid/wrong-event, manual/undo, reports |
| `tests/pages.test.js` | page access per role, redirects, 404s, security headers |
| `tests/security.test.js` | password rules, login lockout, sessions after a password change, forgot/reset, cross-site check, production secret, e-mail notifications |
| `tests/csv.test.js` | spreadsheet-formula protection in CSV downloads |
| `tests/courses.test.js` | course list, "Other" + typed course, course-exclusive events (saving, validation, who can register, editing, e-mail text), database upgrades |

`npm run lint` checks the code with ESLint; the same two commands run on every push in GitHub Actions (`.github/workflows/ci.yml`).

---

## 🚀 Deploy on Render

1. Push this folder to a **GitHub** repository.
2. In Render: **New → Blueprint** → choose the repo. Render reads `render.yaml`:
   - build: `npm ci && npm run build` · start: `npm start`
   - creates a random `SESSION_SECRET`, sets `TZ` and `NODE_ENV=production`
3. Open the `https://…onrender.com` URL. Students use `/`, staff use `/organizer`.

> ⚠ **Free plan = temporary disk.** The SQLite file is erased on every deploy/restart, and the
> demo data loads again. To keep real data, use a paid instance with a **persistent disk**
> (uncomment the `disk` section in `render.yaml` and set `DB_FILE=/var/data/oera.db`).
> Free services also sleep after ~15 minutes idle (first visit takes ~30–60 s).

### Environment variables

| Name | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port (Render sets it) |
| `SESSION_SECRET` | dev value | Signs the login cookie — **must** be set in production |
| `TZ` | `Asia/Taipei` | Time zone used for "today / upcoming / ended" |
| `DB_FILE` | `./data/oera.db` | SQLite file location |
| `SEED_DEMO` | `true` (`false` on Render) | Load demo data when the database is empty. The demo accounts share a public password, so keep it off on a real site |
| `ORG_SIGNUP_KEY` | empty | When set, starting a **new** organization needs this key (typed in the sign-up code box) |
| `INVITE_SALT` | empty | Change it to invalidate every invite code at once |
| `PUBLIC_URL` | — | Public address of the site (e.g. `https://oera.onrender.com`), used for links in e-mails. Required in production for password reset |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASS` `SMTP_SECURE` | — | Mail server. Without `SMTP_HOST` e-mails are only printed to the server log |
| `MAIL_FROM` | `OERA <no-reply@oera.local>` | The "From" address of e-mails |

Locally you can copy `.env.example` to `.env`; `npm start` / `npm run dev` load it automatically.

---

## 🔐 Accounts, invites & e-mail

- **Students** sign up freely. **Officers and advisers** need an **invite code** to join an existing
  organization: each adviser sees the officer and adviser codes of their organization on their
  **Dashboard** (an *Invite codes* card only advisers see) and shares them. The codes are derived from `SESSION_SECRET`, so they need no
  database table (and change if the secret or `INVITE_SALT` changes).
- **Starting a new organization** is only for advisers (and needs `ORG_SIGNUP_KEY` when it is set).
- **Passwords:** at least 8 characters with a letter and a number. After 8 wrong tries an account is
  locked for up to 15 minutes. Changing or resetting a password logs out every other device.
- **Forgot password:** `/forgot-password` e-mails a one-hour, single-use link (needs `PUBLIC_URL`
  and SMTP settings in production).
- **E-mails sent:** registration confirmation, "needs your review" (advisers), approved / sent-back
  (officers), event changed / cancelled (registered students).

## 🛠 Troubleshooting

- **`npm install` fails on better-sqlite3** → make sure you use Node.js **22 or newer**, and keep the
  `.npmrc` file (it stops npm from trying to compile SQLite from C++ source; the package already
  includes ready-made binaries for Windows, macOS and Linux).
- **Styles look broken** → run `npm run build` (or keep `npm run dev` running).
- **Want a clean demo again** → stop the server, run `npm run seed`, start again.
- **Camera doesn't open** → use `localhost` or https, and allow camera permission in the browser.

## Credits
QR generation: [qrcode](https://www.npmjs.com/package/qrcode) · QR scanning: [html5-qrcode](https://github.com/mebjas/html5-qrcode)
