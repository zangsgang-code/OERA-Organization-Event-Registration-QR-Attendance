# OERA — Organization Event Registration & QR Attendance

**Online registration and QR-code check-in for school organization events — no more paper attendance sheets.**

[![CI](https://github.com/zangsgang-code/OERA-Organization-Event-Registration-QR-Attendance/actions/workflows/ci.yml/badge.svg)](https://github.com/zangsgang-code/OERA-Organization-Event-Registration-QR-Attendance/actions/workflows/ci.yml)
![Node 22](https://img.shields.io/badge/node-%3E%3D22-3c873a)
![Tests](https://img.shields.io/badge/tests-209%20passing-2453ff)

- **Live URL:** `https://<your-service>.onrender.com` ← *replace with your Render URL (also put it in the repo's About box and the sign-up sheet)*
- **Architecture page:** `/architecture` on the live site · [`docs/architecture.html`](docs/architecture.html)
- **AI slop vs. engineered:** `/compare` on the live site
- **Case study:** CS-09 Event Registration and QR Attendance · ELEC3, Pangasinan State University, SY 2026-2027

---

### Contents

1. [Project title](#oera--organization-event-registration--qr-attendance)
2. [Problem statement, objectives and users](#2-problem-statement-objectives-and-users)
3. [Features](#3-features)
4. [Tech stack](#4-tech-stack)
5. [System architecture](#5-system-architecture)
6. [Course topics map](#6-course-topics-map)
7. [RESTful API](#7-restful-api)
8. [External APIs](#8-external-apis)
9. [Installation and run](#9-installation-and-run)
10. [Environment variables](#10-environment-variables)
11. [Database setup and sample data](#11-database-setup-and-sample-data)
12. [Testing](#12-testing)
13. [Deployment](#13-deployment)
14. [AI slop vs. engineered comparison](#14-ai-slop-vs-engineered-comparison)
15. [AI usage disclosure](#15-ai-usage-disclosure)
16. [Contributors](#16-contributors)

---

## 2. Problem statement, objectives and users

**Problem.** School organizations still take attendance on paper sheets. Lines are slow, signatures can be
faked for absent friends, sheets get lost, and officers spend hours typing names into spreadsheets to find
out who came and who did not.

**Objectives**

1. Let officers **create events** and send them to their faculty adviser for **approval**.
2. Let students **register online** in one click and receive a **personal QR ticket**.
3. **Check in by scanning** the ticket with a phone camera — each ticket works once, only for its own event.
4. Produce **attendance and no-show reports** instantly, with CSV download.
5. Keep it safe: hashed passwords, roles, invitation codes for staff, and validation of every input.

**Intended users**

| Role | What they do in OERA |
|---|---|
| **Student** | Browse approved events, register, show the QR ticket, see their own attendance record |
| **Officer** | Create / edit / delete events, scan tickets at the door, mark present by hand, download reports |
| **Adviser** | Approve or send back events, watch reports, give invitation codes to new officers and advisers |
| Visitor | See approved events and event pages; sign up to register |

---

## 3. Features

| | |
|---|---|
| ![Student homepage](docs/screenshots/01-student-home.png) **Student homepage** — search in the header, featured event, **browse by category**, **Suggested for you**, and All / For you / Today / This week tabs. | ![Event page and ticket](docs/screenshots/02-event-ticket.png) **Event page → QR ticket** — cover banner, details, sticky register box, **You may also like**. The share QR comes from the goQR API. |
| ![My tickets](docs/screenshots/03-my-tickets.png) **My Tickets** — every ticket plus the student's own attendance rate. | ![Course-exclusive event](docs/screenshots/04-course-exclusive.png) **Course-exclusive events** — visible to all, but only students of the chosen courses can register. |
| ![Officer dashboard](docs/screenshots/05-officer-dashboard.png) **Officer dashboard** — today's event, live counts, what still needs approval. | ![Create event](docs/screenshots/06-create-event.png) **Create event** — validation of every field and a **public-holiday warning** from the Nager.Date API. |
| ![Check-in scanner](docs/screenshots/07-checkin.png) **Check-in scanner** — phone camera, image upload or typed code; green/red result with the reason. | ![Report](docs/screenshots/08-reports.png) **Attendance report** — present, no-shows, arrival times, manual check-in / undo, **CSV** and print. |
| ![Approvals](docs/screenshots/09-approvals.png) **Adviser approvals** — approve, or send back with a reason (the officer is e-mailed). | ![Invitation codes](docs/screenshots/10-adviser-invites.png) **Invitation codes** — on the adviser's dashboard; needed to join an organization as staff. |
| ![Confirmation e-mail](docs/screenshots/14-confirmation-email.png) **Confirmation e-mail** — sent to the student the moment they register, with the QR ticket attached. | ![Phone sign-up](docs/screenshots/11-phone-signup.png) **Phones** — every page is tested at 390 px; the event page has a sticky "Register" bar. |

More: 10 event categories with generated cover art, password reset by e-mail, account lockout after 8 wrong
passwords, "remember me", 33 courses with "Other → specify your course", and a clean design with
**blue `#2453FF` as the primary colour and yellow `#FFC531` as the secondary colour** (navy `#0B1B4D` for
dark sections, Plus Jakarta Sans font served by OERA itself). The layout takes ideas from big event sites
(header search, category row, tabs, cover cards) without copying any of them.

---

## 4. Tech stack

| Part | Choice |
|---|---|
| Language / runtime | JavaScript (ES Modules, `"type": "module"`) on **Node.js 22 LTS** |
| Web framework | **Express 5** (async errors go straight to the error handler) |
| Database | **SQLite** through `better-sqlite3` (file `data/oera.db`) |
| Frontend | HTML pages in `views/`, **Tailwind CSS v4**, plain browser JavaScript, `html5-qrcode` scanner, Plus Jakarta Sans (`@fontsource-variable`) |
| npm packages | `express`, `better-sqlite3`, `bcryptjs`, `cookie-session`, `helmet`, `express-rate-limit`, `qrcode`, `nodemailer`, `html5-qrcode` |
| Dev packages | `@tailwindcss/cli`, `tailwindcss`, `eslint`, `@eslint/js`, `globals` |
| Testing | **Node.js built-in test runner** (`node:test` + `node:assert`), `fetch` against the app on a test port, `mock.method()` for external APIs |
| External APIs | goQR (QR images), Nager.Date (public holidays), Brevo (e-mail, optional) |
| Hosting | **Render** free web service (`render.yaml`), GitHub Actions CI |

---

## 5. System architecture

The full page with statuses, the deployment pipeline and three runtime flows: **[`/architecture`](docs/architecture.html)**.

![Architecture page](docs/screenshots/12-architecture.png)

```mermaid
flowchart TB
  U["Users: Student · Officer · Adviser · Visitor"] -->|HTTPS| R["Render (free web service)"]
  R --> F["Frontend: views/*.html · Tailwind · public/js (fetch)"]
  F -->|"REST API · JSON"| B["Express 5 app: middleware → routes → controllers → services"]
  B -->|"SQL (better-sqlite3)"| D[("SQLite: organizations · users · events · registrations")]
  B -->|"HTTPS fetch · 5 s timeout · cache"| X["goQR · Nager.Date · Brevo"]
```

```
OERA/
├── src/
│   ├── server.js              starts the app (npm start / npm run dev)
│   ├── app.js                 Express app: middleware, routes, error handler
│   ├── routes/                one file per resource (auth, events, tickets, org, pages, system)
│   ├── controllers/           request handling (8 controllers)
│   ├── services/              business logic + external APIs (rules, attendance, qrService, holidayService, mailer, notify…)
│   ├── middleware/            auth/roles, request logger, CSRF + rate limits, error handler
│   ├── db/                    database.js, schema.sql, queries.js, seed.js
│   ├── utils/                 validators, dates, passwords, codes, courses, HttpError
│   └── styles/tailwind.css    Tailwind source → public/css/app.css
├── views/                     HTML pages (protected pages are sent only after a login check)
├── public/                    css, browser JavaScript, images
├── test/                      *.test.js (node:test) + helpers.js
├── ai-slop/                   the one-prompt AI versions (never deployed) + compare.slop.js
├── docs/                      architecture.html, screenshots, test-results.txt, slop-test-results.txt
├── scripts/ensure-env.js      creates .env from .env.example before `npm run dev`
├── .env.example · .gitignore · render.yaml · eslint.config.js · package.json
```

---

## 6. Course topics map

| Syllabus topic | Where it is used (file → function) |
|---|---|
| **JavaScript fundamentals** (variables, constants, types, operators, conditionals, loops, arrays, objects) | `src/services/attendance.js` → `eventStats()`, `percent()` (calculations, conditionals) · `src/services/eventRules.js` → `validateEventInput()` (validation rules) · `src/utils/codes.js` → `makeTicketCode()` (`for` loop) · `src/services/eventRules.js` → `statusAfterEdit()` (status change) |
| **Functions and methods** (parameters, return values, arrow functions, built-in methods) | `src/utils/validators.js` → `text()`, `isEmail()` (arrow functions, `trim()`, `slice()`) · `src/utils/dates.js` → `isoDate()` (`padStart()`) · `src/services/attendance.js` → `averageRate()` (`filter()`, `reduce()`) · `src/db/seed.js` → `sampleCounts()` (`Object.fromEntries()`) · `src/utils/validators.js` → `validate()` (`Object.keys()`) |
| **Callback functions** | Array callbacks: `src/controllers/eventController.js` → `listEvents()` (`events.filter(e => …)`) · Browser event handlers: `public/js/pages/staff-events.js` (`addEventListener("change", checkHoliday)`) · **Node callback API:** `src/middleware/logger.js` → `requestLogger()` uses `fs.appendFile(file, line, (err) => …)` · **EventEmitter listeners:** `res.on("finish", …)` in the same logger, `notify.on("registered", …)` in `src/services/notify.js` |
| **Synchronous vs. asynchronous, blocking vs. non-blocking** | **Async:** `src/controllers/authController.js` → `login()` awaits `verifyPassword()` (bcrypt runs without blocking other visitors); `src/services/holidayService.js` → `getPhHolidays()` (network). **Sync on purpose:** `src/utils/dates.js` → `isoDate()` (pure calculation); `src/db/database.js` explains why better-sqlite3 is synchronous (sub-millisecond, safe transactions); `readFileSync` only at start-up. |
| **Promises** (`.then` / `.catch` / `.finally`, async/await) | **Chain:** `src/services/notify.js` → `notify.send()` uses `.then().then().catch().finally()` · **async/await:** `src/services/qrService.js` → `fetchGoQr()`, `getPosterQr()`; `src/controllers/holidayController.js` → `holidays()` · Tests for resolved **and** rejected Promises: `test/utils.test.js`, `test/externalApis.test.js` |
| **Error handling** (throw, try…catch…finally, async errors) | `src/utils/httpError.js` → `HttpError` · `throw` in `src/services/registrationRules.js` → `checkRegistration()` · **try…catch…finally:** `src/services/holidayService.js` → `loadYear()` · try…catch with fallback: `src/services/qrService.js` → `getPosterQr()` · **Error-handling middleware:** `src/middleware/errorHandler.js` → `errorHandler()` returns `{ "error": … }` |
| **Modules** (ES Modules, CommonJS awareness) | Every file uses `import` / `export`; `package.json` has `"type": "module"` · CommonJS awareness: `better-sqlite3` and `bcryptjs` are CommonJS packages imported with a default import; `ai-slop/feature/canRegister.js` uses `module.exports` and therefore **can't be imported** — shown by `ai-slop/compare.slop.js` |
| **npm and package.json** | `package.json` → `dependencies`, `devDependencies`, scripts `prestart`, `start`, `dev`, `test`, `seed`, `build`, `lint`, `test:slop` |
| **Built-in modules** (fs, path, events, crypto, url) | `fs`: `src/middleware/logger.js` (log file), `src/db/database.js` (schema, data folder) · `path`: `src/routes/pages.js` · `crypto`: `src/utils/codes.js` → `makeTicketCode()`, `src/services/invites.js` → `inviteCode()` (HMAC) · `events`: `src/services/notify.js` → `createNotifier()` · `url`: `src/routes/system.js` (`fileURLToPath`), `src/middleware/security.js` → `sameOriginOnly()` (`new URL`) |
| **Web server, HTTP methods, REST, JSON** | `src/app.js` → `createApp()`; `src/routes/*.js` (GET, POST, PUT, DELETE); see [section 7](#7-restful-api) |
| **Array methods for suggestions** | `src/services/suggestions.js` → `suggestEvents()` (`filter`, `map`, `sort`, `slice`, `reduce`) |
| **Middleware** (built-in, custom, third-party, error-handling) | Built-in: `express.json()`, `express.static()` in `src/app.js` · Custom: `requestLogger()`, `loadUser()`, `requireRole()`, `sameOriginOnly()` · Third-party: `helmet`, `cookie-session`, `express-rate-limit` · Error-handling: `errorHandler(err, req, res, next)` |
| **Git and GitHub** | This repository, feature branches + pull requests, `.github/workflows/ci.yml` (lint + tests on every push) |

---

## 7. RESTful API

All endpoints are under `/api`, take and return JSON, and share **one error format**:

```json
{ "error": "Please fix the highlighted fields.", "fields": { "capacity": "Capacity must be a whole number from 1 to 10,000." } }
```

Status codes: **200** OK · **201** created · **204** deleted (no body) · **400** invalid input · **401** not logged in ·
**403** wrong role / not allowed · **404** not found · **409** duplicate · **429** too many tries ·
**503** external API down · **500** unexpected error.

### Accounts — `/api/auth`

| Method | Path | Description | Request body | Sample response | Role |
|---|---|---|---|---|---|
| POST | `/api/auth/signup/student` | Create a student account and log in | `{ fullName, studentNo, email, course, courseOther?, yearLevel, password }` | `201 { "user": { "id": 81, "role": "student", … }, "redirect": "/" }` | anyone |
| POST | `/api/auth/signup/staff` | Officer/adviser account (invitation code to join an organization) | `{ role, fullName, email, organization, position, inviteCode, password }` | `201 { "user": {…}, "redirect": "/organizer/dashboard" }` | anyone |
| POST | `/api/auth/login` | Log in (sets the session cookie) | `{ email, password, remember? }` | `200 { "user": { "role": "officer", "fullName": "Alex Rivera", … } }` | anyone |
| POST | `/api/auth/logout` | Log out | — | `200 { "ok": true }` | anyone |
| GET | `/api/auth/me` | Who is logged in | — | `200 { "user": null }` | anyone |
| PUT | `/api/auth/me` | Update profile (course is locked) | `{ fullName, yearLevel }` or `{ fullName, position }` | `200 { "user": {…} }` | logged in |
| PUT | `/api/auth/password` | Change password | `{ currentPassword, newPassword }` | `200 { "ok": true }` | logged in |
| POST | `/api/auth/forgot` | E-mail a reset link | `{ email }` | `200 { "ok": true, "message": "If that email has an account…" }` | anyone |
| POST | `/api/auth/reset` | Set a new password with the link's token | `{ token, password }` | `200 { "ok": true }` | anyone |
| GET | `/api/auth/organizations` | Organization names (sign-up form) | — | `200 { "organizations": [{ "id": 1, "name": "Computer Science Society" }] }` | anyone |

### Events and tickets — `/api/events`, `/api/tickets`

| Method | Path | Description | Request body | Sample response | Role |
|---|---|---|---|---|---|
| GET | `/api/events?q=&org=&category=` | Approved events, today or later | — | `200 { "events": [{ "id": 3, "title": "Hackathon Orientation", "category": "tech", "stats": { "registered": 11, "slotsLeft": 49 }, … }], "organizations": [...] }` | anyone |
| GET | `/api/events/suggestions?limit=8` | "Suggested for you" (personal for students, popular for others) | — | `200 { "personal": true, "suggestions": [{ "id": 6, "title": "Networking Fundamentals Lab", "reason": "Made for BSIT students", … }] }` | anyone |
| GET | `/api/events/:id/similar` | "You may also like": same category / organization | — | `200 { "suggestions": [{ "id": 5, "reason": "More Tech & Innovation", … }] }` · `404` | anyone |
| GET | `/api/events/:id` | One event (+ my ticket) | — | `200 { "event": {…}, "ticket": { "id": 40, "code": "OERA-2V24-445P" } }` · `404` | anyone |
| GET | `/api/events/:id/poster-qr.png` | QR of the event link (goQR, local fallback) | — | `200 image/png` (header `X-QR-Source: goqr`) | anyone |
| POST | `/api/events/:id/register` | Register → ticket + confirmation e-mail | — | `201 { "ticket": { "id": 257, "code": "OERA-7KXM-P42H" }, "email": { "sent": true, "to": "student@oera.edu" } }` · `400` full/ended · `403` course · `409` twice | student |
| DELETE | `/api/events/:id/register` | Cancel registration | — | `204` (no body) | student |
| GET | `/api/tickets/mine` | My tickets + attendance summary | — | `200 { "tickets": [...], "summary": { "registered": 3, "attended": 2, "missed": 0, "upcoming": 1, "rate": 100 } }` | student |
| GET | `/api/tickets/:id/qr.png` | Ticket QR (made locally) | — | `200 image/png` · `403` not your ticket | owner / staff |

### Organizers — `/api/org` (own organization only)

| Method | Path | Description | Request body | Sample response | Role |
|---|---|---|---|---|---|
| GET | `/api/org/dashboard` | Counts, today's event, pending, recent check-ins | — | `200 { "counts": { "events": 6, "approved": 4, "pending": 1, "avgAttendance": 72 }, "today": {…} }` | officer, adviser |
| GET | `/api/org/events?status=` | All events of my organization | — | `200 { "events": [...] }` | officer, adviser |
| GET | `/api/org/events/:id` | One event | — | `200 { "event": {…} }` · `404` | officer, adviser |
| POST | `/api/org/events` | Create (starts as pending) | `{ title, date, startTime, endTime, venue, capacity, category?, description?, audience?: "all"\|"courses", courses?: ["BSIT"] }` | `201 { "event": { "status": "pending", … } }` · `400` | officer |
| PUT | `/api/org/events/:id` | Edit (a rejected event goes back to pending) | same as create | `200 { "event": {…} }` · `400` past / capacity | officer |
| DELETE | `/api/org/events/:id` | Delete (not if anyone checked in) | — | `204` · `400` | officer |
| POST | `/api/org/events/:id/review` | Approve or send back | `{ decision: "approve"\|"reject", note? }` | `200 { "event": { "status": "approved" } }` | adviser |
| GET | `/api/org/events/:id/report` | Attendance list | — | `200 { "event": {…}, "attendees": [{ "student": {…}, "checkedInAt": "…" }] }` | officer, adviser |
| GET | `/api/org/events/:id/report.csv` | Attendance as a CSV file | — | `200 text/csv` (download) | officer, adviser |
| POST | `/api/org/checkin` | Scan a ticket | `{ eventId, code }` | `200 { "status": "ok"\|"duplicate"\|"wrong-event"\|"invalid", "stats": { "present": 7, "rate": 44 } }` | officer |
| POST | `/api/org/registrations/:id/manual` | Mark present without scanning | — | `200 { "attendee": {…} }` | officer |
| POST | `/api/org/registrations/:id/undo` | Undo a check-in | — | `200 { "attendee": {…} }` | officer |
| GET | `/api/org/students` | Attendance record per student | — | `200 { "students": [{ "fullName": "Andrea Santos", "attended": 2, "noShows": 0, "rate": 100 }] }` | officer, adviser |
| GET | `/api/org/invites` | Sign-up invitation codes | — | `200 { "officer": "3DRLM-JWAZP", "adviser": "C2FPA-H8GDF" }` | adviser |
| GET | `/api/org/holidays?date=YYYY-MM-DD` | Is that date a PH public holiday? (Nager.Date) | — | `200 { "holiday": { "name": "Christmas Day" } }` · `503 { "error": "Couldn't check public holidays right now…" }` | officer, adviser |

### System

| Method | Path | Description | Sample response | Role |
|---|---|---|---|---|
| GET | `/api/health` | Health check (Render) | `200 { "ok": true, "uptime": 42, "mail": "console" }` | anyone |

Every POST and PUT is validated on the server. To try the API by hand, open [`docs/api.http`](docs/api.http)
with the **REST Client** extension in VS Code (or copy the requests into Postman / Thunder Client): it logs in
first, keeps the cookie, and shows 201, 400, 404 and the holiday check. The automated tests are in section 12.

---

## 8. External APIs

| API | Link | Used for | Key needed? | Failure handling |
|---|---|---|---|---|
| **goQR** (QR code API) | <https://goqr.me/api/> | The QR code of each event's public link (event page "Share this event", officers' "Download QR" for posters) | No | 5 s timeout, checks `response.ok` and the content type, **24 h cache**, falls back to the local `qrcode` package so the page never breaks |
| **Nager.Date** (public holidays) | <https://date.nager.at> | Warns officers when the event date is a Philippine public holiday | No | 5 s timeout, **cached per year**, shared in-flight request, uses an older copy if the API fails, otherwise a friendly **503** — saving still works |
| **Brevo** (transactional e-mail) | <https://developers.brevo.com> | **Registration confirmations** (HTML + QR ticket attached), approval and password-reset e-mails | Yes: `BREVO_API_KEY` (in `.env` / Render only) | 8 s timeout; failures are logged and never break a request (`.catch` in `notify.send()`) |

- All calls are made **from the server** (`src/services/`), never from the browser; the browser only calls OERA.
- **Ticket** QR codes are made **locally** on purpose: a ticket code is the student's proof of registration, so it never leaves OERA.
- Nager.Date announced that its v3 endpoints end on **31 January 2027**; the base URL is the `NAGER_URL` variable, so switching needs no code change.
- Tests replace every external call with `mock.method(globalThis, "fetch", …)` (`test/externalApis.test.js`).

**Payments:** OERA does not collect money (organization events are free), so no payment provider is
integrated. Stripe test mode is listed as *Planned* on the architecture page.

---

## 9. Installation and run

Requirements: **Node.js 22 or newer** and Git.

```bash
git clone https://github.com/zangsgang-code/OERA-Organization-Event-Registration-QR-Attendance.git
cd OERA-Organization-Event-Registration-QR-Attendance

npm start        # installs every package (prestart), then starts on http://localhost:3000
npm run dev      # development: restarts on save (node --watch), reads .env (created from .env.example the first time)
```

| Command | What it does |
|---|---|
| `npm start` | `prestart` runs `npm install --ignore-scripts`, then `node src/server.js` |
| `npm run dev` | `node --watch --env-file=.env src/server.js` (the `predev` step creates `.env` if missing) |
| `npm run dev:css` | Rebuilds Tailwind CSS while you edit classes (second terminal) |
| `npm run build` | Builds the minified `public/css/app.css` |
| `npm test` | Runs every test with the Node.js built-in test runner |
| `npm run seed` | Wipes the database and loads the sample data again |
| `npm run lint` | ESLint |
| `npm run test:slop` | The same tests against the AI-slop feature (expected to fail some) |
| `npm run email:test -- you@gmail.com` | Sends one sample confirmation e-mail with your `.env` settings |

Open <http://localhost:3000> (students) and <http://localhost:3000/organizer> (officers and advisers).
The first start loads the sample data automatically.

> **Installing by hand?** Use `npm install --ignore-scripts`. `better-sqlite3` already contains ready-made
> binaries for Windows, macOS and Linux; without the flag npm tries to rebuild it from C++, which needs
> Python and Visual Studio build tools. `npm start` does this for you.

---

## 10. Environment variables

Copy `.env.example` to `.env` (`npm run dev` does it for you). Never commit `.env`.

| Variable | Example | Purpose |
|---|---|---|
| `PORT` | `3000` | Port to listen on (Render sets its own) |
| `NODE_ENV` | `development` | `production` on Render (secure cookies, HTTPS) |
| `SESSION_SECRET` | long random text | Signs the login cookie. **Required in production** — the server refuses to start without it |
| `TZ` | `Asia/Taipei` | Time zone for "today / upcoming / ended" (UTC+8, same as Manila) |
| `DB_FILE` | `./data/oera.db` | SQLite file |
| `SEED_DEMO` | `true` | Load the sample data when the database is empty |
| `LOG_FILE` | `./logs/access.log` | Request log written by the logger middleware |
| `PUBLIC_URL` | `https://oera.onrender.com` | Address used in e-mail links (required in production) |
| `ORG_SIGNUP_KEY` | random text | When set, starting a **new** organization needs this key |
| `INVITE_SALT` | any text | Change it to invalidate every invitation code |
| `GOQR_URL` | `https://api.qrserver.com/v1/create-qr-code/` | goQR endpoint |
| `NAGER_URL` | `https://date.nager.at/api/v3` | Nager.Date base URL |
| `BREVO_API_KEY` | *(secret)* | Brevo e-mail API key (optional) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | | Any SMTP server instead of Brevo (optional) |
| `MAIL_FROM` | `OERA <no-reply@example.com>` | Sender address (verified in Brevo) |

Without `BREVO_API_KEY` and `SMTP_HOST`, e-mails are printed to the server console.

### Turning on the registration e-mails

Students get a confirmation e-mail (event details + their QR ticket) as soon as they register — once an
e-mail provider is set:

1. **On Render use Brevo.** Render's free plan blocks the SMTP ports (25, 465, 587), so Gmail SMTP will not
   work there; Brevo sends over HTTPS. Create a free account at <https://www.brevo.com>, verify a sender
   e-mail (*Senders, domains & dedicated IPs → Senders*), and create an API key (*SMTP & API → API keys*).
2. Put `BREVO_API_KEY=…` and `MAIL_FROM=OERA <the-verified-sender@example.com>` in `.env`, and the same two
   values under **Environment** in Render.
3. Check it: `npm run email:test -- your@gmail.com` (look in the spam folder too).

For local testing only, Gmail works too: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`,
`SMTP_USER=you@gmail.com`, `SMTP_PASS=<a Google "app password">`.

---

## 11. Database setup and sample data

The tables are created automatically on start from [`src/db/schema.sql`](src/db/schema.sql); older
databases are upgraded by `migrate()` in `src/db/database.js` (existing data is kept).

```mermaid
erDiagram
  organizations ||--o{ users : "has staff"
  organizations ||--o{ events : "runs"
  users ||--o{ events : "creates / reviews"
  users ||--o{ registrations : "registers"
  events ||--o{ registrations : "has"
  organizations {
    int id PK
    text name UK
  }
  users {
    int id PK
    text role
    text full_name
    text email UK
    text password_hash
    int organization_id FK
    text position
    text student_no UK
    text course
    text course_other
    int year_level
  }
  events {
    int id PK
    int organization_id FK
    text title
    text venue
    text date
    text start_time
    text end_time
    int capacity
    text allowed_courses
    text category
    text status
    text review_note
    int reviewed_by FK
    int created_by FK
  }
  registrations {
    int id PK
    int event_id FK
    int user_id FK
    text code UK
    text registered_at
    text checked_in_at
    text check_in_method
    int checked_in_by FK
  }
```

**Seed:** `npm run seed` (wipes and reloads). The server also seeds an **empty** database on start, so the
live site on Render's temporary disk always has data. All people are made up; every password is hashed with bcrypt.

| User role | Sample users |
|---|---|
| Student | **40** (courses from BSCS to BSN, including one "Other → BS Marine Biology") |
| Officer | **20** (one per organization) |
| Adviser | **20** (one per organization) |

| Main table | Sample rows |
|---|---|
| `organizations` | **20** |
| `users` | **80** |
| `events` | **25** (10 categories; approved, pending, rejected; past, today, upcoming; one BSIT-only) |
| `registrations` | **256** (check-ins by scan and by hand, and no-shows) |

**Test accounts** (password for all: `demo1234`)

| Role | E-mail | Organization |
|---|---|---|
| Officer | `officer@oera.edu` | Computer Science Society |
| Adviser | `adviser@oera.edu` | Computer Science Society |
| Student | `student@oera.edu` | — (BSCS) |
| Student | `miguel.reyes@school.edu` | — (BSIT, can join the BSIT-only lab) |
| Officer | `council@oera.edu` | Student Council |
| Adviser | `teresa.abad@oera.edu` | Environmental Club |

---

## 12. Testing

```bash
npm test                              # node --test : runs every test/*.test.js
npm test > docs/test-results.txt      # saved output (see docs/test-results.txt)
```

**209 tests, all passing** (about 6 seconds). Each test file starts the app **on a test port** with a fresh
in-memory database and calls it with `fetch`.

| File | What it covers |
|---|---|
| `test/attendance.test.js` | Business logic: `percent`, `eventStats`, `attendanceSummary`, `averageRate` — positive, negative and boundary cases |
| `test/rules.test.js` | `validateEventInput`, `checkRegistration`, `reviewDecision`, `checkCapacity`, `classifyScan`… — positive, negative, boundary |
| `test/utils.test.js` | Validators, dates, ticket codes, invitation codes, CSV; **resolved and rejected Promises** (`hashPassword`) |
| `test/externalApis.test.js` | goQR, Nager.Date and Brevo with **mocked `fetch`**: success, non-200, timeout, cache, fallback, the 503 endpoint |
| `test/api.test.js` | Status codes 201/200/204/404, 400 bad JSON, 401/403/409, CSV export, logger file callback, sample-data counts |
| `test/auth.test.js` | Sign-up (student + staff with invitation codes), login, logout, profile, password change |
| `test/events.test.js` | Create / edit / delete / approve events, validation, organization isolation |
| `test/checkin.test.js` | Register, cancel, scanning (ok / duplicate / wrong event / fake), manual check-in, undo, reports |
| `test/suggestions.test.js` | Suggestions: scores and reasons, never registered/full/blocked events, limits, ties, both endpoints |
| `test/courses.test.js` | Course list, "Other", course-exclusive events, database upgrade |
| `test/security.test.js` | Password rules, lockout, sessions, reset links, CSRF origin check, production secret, e-mails |
| `test/pages.test.js` | Every page loads, guests are redirected, security headers |
| `test/csv.test.js` | Browser-side CSV escaping (spreadsheet formula protection) |

![Test results](docs/screenshots/13-test-results.png)

---

## 13. Deployment

**Platform:** Render, free web service (Blueprint in [`render.yaml`](render.yaml)).

1. Push the repository to GitHub.
2. In Render: **New → Blueprint** → pick the repository. Render reads `render.yaml`:
   build `npm ci --ignore-scripts && npm run build`, start **`npm start`**, health check `/api/health`.
3. Render generates `SESSION_SECRET` and `ORG_SIGNUP_KEY`. Set `PUBLIC_URL` to the service URL
   (and optionally `BREVO_API_KEY` + `MAIL_FROM`) under **Environment**.
4. Open the live URL, log in with the test accounts, and run the main workflow, the holiday check and the poster QR.

**Free-tier limits we ran into**

- **No permanent disk:** the SQLite file is wiped on every deploy or restart. `SEED_DEMO=true` reloads the sample data on start, so the panel always sees 20+ users per role — but real registrations made on the live site are lost after a restart. A paid disk (`DB_FILE=/var/data/oera.db`) or a hosted database would fix this.
- **Sleeps after 15 minutes without traffic** and takes about a minute to wake: open the URL a few minutes before presenting.
- 750 instance hours per month on the free plan.

---

## 14. AI slop vs. engineered comparison

Both "before" versions were generated from **one short prompt** and accepted without review
([`ai-slop/PROMPTS.md`](ai-slop/PROMPTS.md)). They live in `ai-slop/` and are **never deployed**.
The side-by-side page is **`/compare`** in the running system.

**Main screen** (prompt: *"Create the main screen for an event registration and QR attendance web app."*)

| | Desktop | Phone |
|---|---|---|
| Before (AI slop) | ![Slop desktop](public/img/compare/slop-desktop.png) | ![Slop phone](public/img/compare/slop-phone.png) |
| After (OERA) | ![OERA desktop](public/img/compare/oera-desktop.png) | ![OERA phone](public/img/compare/oera-phone.png) |

**One feature: "can this student register?"** — `ai-slop/feature/canRegister.js` vs.
`src/services/registrationRules.js`. The same 12 tests run against both (`npm run test:slop`,
saved in [`docs/slop-test-results.txt`](docs/slop-test-results.txt)):
**engineered 12 / 12, AI slop 6 / 12**. The slop version can't be imported (CommonJS in an ES-module
project), refuses same-day sign-ups after 8 AM (UTC date bug), lets students into events the adviser
has not approved, ignores the course rule and the account type, and never says *why*.

| Area | AI slop (one prompt, no review) | Engineered OERA |
|---|---|---|
| Code structure | One HTML file with inline styles and `onclick`; one loose function | ES modules: routes, controllers, services, middleware, db, utils |
| Readability | Copy-pasted cards, magic values | Small named functions with comments; one course list in one place |
| Validation | None in the page; the function trusts any input | Every POST/PUT checked on the server; all wrong fields reported at once |
| Error handling | `alert()` always says "success"; `false` with no reason | `HttpError` + one error-handling middleware → `{ "error": … }`; friendly 503 when an external API is down |
| Security | No login, no roles; anyone can "register" | Hashed passwords, roles, signed cookies, CSRF check, helmet, rate limits, invitation codes |
| Accessibility | White on light purple (low contrast), emoji icons, links to `#` | Labels on every field, focus rings, keyboard dropdowns, status messages |
| Responsiveness | Fixed 3-column grid: 563 px wide on a 390 px phone | Phone-first; tested at 390 px with no sideways scrolling |
| Performance | Large gradients and blur filters everywhere | Minified CSS, cached QR images, database indexes |
| Tests | None — fails 6 of our 12 tests | 209 `node --test` tests, mocked external APIs, 12 / 12 here |
| Documentation | None | This README, API table, architecture page, comments in every file |

---

## 15. AI usage disclosure

| Tool | Used for | How it was checked |
|---|---|---|
| **Claude (Anthropic)** — chat and agent sessions | Help with the Tailwind UI and the blue/yellow redesign, event suggestions, the confirmation e-mail, refactoring to ES Modules and the folder layout, converting tests to `node:test`, the external-API services, the architecture page, and this README | Every change was run: `npm test` (209 passing), `npm run lint`, and browser checks of each page on desktop and phone. *(Group: confirm every member has reviewed the code and can explain it.)* |
| **Claude** — "slop" generation | The two "before" versions in `ai-slop/`, from the single prompts in `ai-slop/PROMPTS.md`, saved without review on purpose | Compared with the engineered version in section 14 |

*(Group: add any other AI tools or design skills you used, e.g. Antigravity CLI, Impeccable, UI UX Pro Max.)*

---

## 16. Contributors

> **Group: fill in this table.** Every member must appear in GitHub's **Contributors** list with
> commits from their **own** account (run `git config --global user.email` with your GitHub e-mail first),
> and work on feature branches merged through reviewed pull requests.

| Name | GitHub username | Role / main parts |
|---|---|---|
| *Member 1* | [@zangsgang-code](https://github.com/zangsgang-code) | *e.g. backend: REST API, database, tests* |
| *Member 2* | *@username* | *e.g. frontend: pages, Tailwind UI, scanner* |
| *Member 3* | *@username* | *e.g. external APIs, deployment, documentation* |

Instructor: Carl Gustaf Patrik B. Ferrer · ELEC3, BSIT IV · Pangasinan State University
