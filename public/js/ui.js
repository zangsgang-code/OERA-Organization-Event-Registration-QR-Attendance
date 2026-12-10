/* ==========================================================================
   ui.js — Shared browser code for every page
   --------------------------------------------------------------------------
   Icon        small inline SVG icon set
   UI          formatting, toasts, form errors, CSV, helpers
   Dropdown    themed replacement for <select>
   Ticket      draws a downloadable ticket image
   App.init()  loads the logged-in user and draws the header / sidebar
   ========================================================================== */

/* ================================================================== ICONS */
const Icon = (() => {
  const s = (p) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const paths = {
    // event categories
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
    flag: '<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
    palette: '<path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2a2 2 0 0 0-1.5 3.3A2 2 0 0 1 12 22z"/><circle cx="7.5" cy="10.5" r="1.2"/><circle cx="12" cy="7" r="1.2"/><circle cx="16.5" cy="10.5" r="1.2"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z"/>',
    hands: '<path d="M11 14h2a2 2 0 0 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16"/><path d="m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.8-2.9l-4.2 3.9"/><path d="m2 15 6 6"/><path d="M19.5 8.5c.7-.7 1.5-1.6 1.5-2.7A2.7 2.7 0 0 0 16 4a2.8 2.8 0 0 0-5 1.8c0 1.2.8 2 1.5 2.8L16 12z"/>',
    sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  };
  const icons = Object.fromEntries(Object.entries(paths).map(([k, v]) => [k, s(v)]));
  return {
    ...icons,
    paths,
    qr: s('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>'),
    home: s('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
    calendar: s('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
    scan: s('<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>'),
    chart: s('<path d="M3 3v18h18"/><path d="M8 16v-5M13 16V8M18 16v-9"/>'),
    users: s('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'),
    user: s('<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a7 7 0 0 1 14 0v1"/>'),
    check: s('<path d="M20 6 9 17l-5-5"/>'),
    checkCircle: s('<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>'),
    shield: s('<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
    x: s('<path d="M18 6 6 18M6 6l12 12"/>'),
    alert: s('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
    userX: s('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m17 8 5 5M22 8l-5 5"/>'),
    plus: s('<path d="M12 5v14M5 12h14"/>'),
    clock: s('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    pin: s('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    link: s('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
    trash: s('<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>'),
    download: s('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>'),
    printer: s('<path d="M6 9V2h12v7"/><rect x="6" y="14" width="12" height="8"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>'),
    search: s('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
    camera: s('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'),
    image: s('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>'),
    external: s('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>'),
    undo: s('<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>'),
    logout: s('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
    ticket: s('<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v2M13 11v2M13 16v2"/>'),
    lock: s('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    mail: s('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
    eye: s('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    edit: s('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    chevron: s('<path d="m6 9 6 6 6-6"/>'),
    inbox: s('<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>'),
  };
})();

// Icon.with("check", "size-4 text-brand") -> same icon with other classes
Icon.with = (name, cls) => Icon[name].replace('class="icon"', `class="icon ${cls}"`);

/* ================================================================ HELPERS */
const UI = {
  $(sel, root = document) { return root.querySelector(sel); },
  $$(sel, root = document) { return [...root.querySelectorAll(sel)]; },

  // ALWAYS escape text from users before putting it into innerHTML
  esc(v) {
    return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  },
  param(name) { return new URLSearchParams(location.search).get(name); },

  // "2026-11-27" -> "Fri, Nov 27, 2026"
  date(iso) {
    return new Date(iso + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  },
  // "13:00" -> "1:00 PM"
  time(hhmm) {
    const [h, m] = hhmm.split(":").map(Number);
    const d = new Date(); d.setHours(h, m);
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  },
  // ISO timestamp -> "Nov 27, 9:04 AM"
  dateTime(ts) { return new Date(ts).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); },
  clock(ts) { return new Date(ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); },
  // Local date "YYYY-MM-DD", optionally +/- N days
  todayISO(offsetDays = 0) {
    const d = new Date(), p = (n) => String(n).padStart(2, "0");
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  },
  initials(name) { return name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && !w.endsWith(".")).slice(0, 2).map((w) => w[0]).join("").toUpperCase(); },
  yearLabel(y) { return ["", "1st year", "2nd year", "3rd year", "4th year", "5th year"][y] || ""; },

  dateChip(iso) {
    const d = new Date(iso + "T00:00:00");
    return `<div class="date-chip"><div class="text-[10px] font-bold uppercase tracking-wider text-brand-ink">${d.toLocaleDateString("en-US", { month: "short" })}</div><div class="text-lg font-extrabold leading-tight">${d.getDate()}</div></div>`;
  },

  // Badge for when the event happens
  timeBadge(t) {
    return { upcoming: `<span class="badge badge-dot badge-grey">Upcoming</span>`,
             today: `<span class="badge badge-dot badge-today">Today</span>`,
             ended: `<span class="badge badge-dot badge-grey opacity-70">Ended</span>` }[t];
  },
  // Badge for the approval status
  statusBadge(s) {
    return { approved: `<span class="badge badge-green">${Icon.with("check", "size-3")}Approved</span>`,
             pending: `<span class="badge badge-dot badge-yellow">Waiting for adviser</span>`,
             rejected: `<span class="badge badge-dot badge-red">Needs changes</span>` }[s];
  },

  /* ---- courses ---- */
  // What to show for a student's course: the code, or what they typed for "Other"
  courseName(p) { return p && p.course === "Other" && p.courseOther ? p.courseOther : (p && p.course) || ""; },
  // <option>s for a course <select>, grouped (list: public/js/courses.js)
  courseOptions() {
    return Courses.GROUPS.map((g) => `<optgroup label="${UI.esc(g.name)}">${g.courses.map(([code, name]) =>
      `<option value="${code}" data-title="${code === "Other" ? "Other" : code}" data-sub="${UI.esc(name)}">${code}</option>`).join("")}</optgroup>`).join("");
  },

  /* ---- course-exclusive events (allowedCourses: [] = open to all) ---- */
  courseList(event) { return (event.allowedCourses || []).join(", "); },
  isExclusive(event) { return !!(event.allowedCourses && event.allowedCourses.length); },
  // Can this user register? Guests are not blocked here (they log in first).
  courseAllows(event, me) {
    return !UI.isExclusive(event) || !me || me.role !== "student" || event.allowedCourses.includes(me.course);
  },
  // Orange "BSIT only" badge (nothing for events open to everyone)
  courseBadge(event) {
    if (!UI.isExclusive(event)) return "";
    const list = UI.esc(UI.courseList(event));
    return `<span class="badge badge-orange" title="Only ${list} students can register">${Icon.with("lock", "size-3")}${list} only</span>`;
  },

  /* ---- categories + cover art ---- */
  category(id) { return Categories.find((c) => c.id === id) || Categories[0]; },

  // "Sat, Dec 13 · 9:00 AM"
  when(e) {
    const d = new Date(e.date + "T00:00:00");
    return `${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · ${UI.time(e.startTime)}`;
  },

  /**
   * A cover picture for an event, drawn as SVG from its category:
   * gradient + dots + soft circles + a yellow wave + the category icon.
   * The same event always gets the same picture (shapes come from its id).
   */
  cover(e) {
    const cat = UI.category(e.category);
    const [c1, c2] = cat.colors;
    let seed = (e.id * 7919) % 233280;
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const uid = `c${e.id}-${(UI._coverCount = (UI._coverCount || 0) + 1)}`;
    const circles = [0, 1, 2].map(() =>
      `<circle cx="${Math.round(rnd() * 400)}" cy="${Math.round(rnd() * 200)}" r="${Math.round(40 + rnd() * 70)}" fill="#fff" opacity="${(0.06 + rnd() * 0.08).toFixed(2)}"/>`).join("");
    const wave = Math.round(120 + rnd() * 35);
    return `<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" class="absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <linearGradient id="g${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
        <pattern id="p${uid}" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="#fff" opacity=".16"/></pattern>
      </defs>
      <rect width="400" height="200" fill="url(#g${uid})"/>
      <rect width="400" height="200" fill="url(#p${uid})"/>
      ${circles}
      <path d="M0 ${wave + 40} C 90 ${wave} 170 ${wave + 70} 260 ${wave + 30} S 380 ${wave + 10} 400 ${wave + 20} V200 H0 Z" fill="#ffc531" opacity=".95"/>
      <g transform="translate(286 34) scale(3.6)" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".92">${Icon.paths[cat.icon]}</g>
    </svg>`;
  },

  /**
   * One event card (homepage grid, suggestions, "You may also like").
   *   opts.reason  yellow tag on the picture ("Made for BSIT students")
   */
  eventCard(e, me, opts = {}) {
    const esc = UI.esc;
    const cat = UI.category(e.category);
    const full = e.stats.slotsLeft === 0;
    const blocked = !UI.courseAllows(e, me); // exclusive event, not this student's course
    const action = e.isRegistered
      ? `<a class="btn btn-sm border-green-200 bg-green-50 text-green-800" href="/my-tickets">${Icon.check} Registered</a>`
      : blocked ? `<button class="btn btn-sm" disabled title="Only ${esc(UI.courseList(e))} students can register">${Icon.lock} Not for ${esc(UI.courseName(me))}</button>`
      : full ? `<span class="badge badge-red">Full</span>`
      : `<a class="btn btn-sm btn-primary" href="/events/${e.id}">Register</a>`;
    return `
      <article class="event-card">
        <a class="cover block" href="/events/${e.id}" aria-label="${esc(e.title)}">
          ${UI.cover(e)}
          <span class="cat-pill absolute left-3 top-3">${Icon.with(cat.icon, "size-3.5")}${esc(cat.name)}</span>
          ${e.timeStatus === "today" ? `<span class="badge badge-today absolute right-3 top-3 shadow">Today</span>` : ""}
          ${opts.reason ? `<span class="reason-tag absolute bottom-3 left-3 max-w-[85%] truncate shadow">${Icon.with("star", "size-3.5")}${esc(opts.reason)}</span>` : ""}
        </a>
        <div class="flex flex-1 flex-col p-4">
          <div class="event-when">${UI.when(e)}</div>
          <h3 class="mt-1 line-clamp-2 text-[17px] font-bold leading-snug"><a class="text-ash-950 hover:text-brand-ink hover:no-underline" href="/events/${e.id}">${esc(e.title)}</a></h3>
          <div class="mt-1 flex items-center gap-1.5 text-sm text-ash-500">${Icon.with("pin", "size-3.5 shrink-0")}<span class="truncate">${esc(e.venue)}</span></div>
          <div class="mt-0.5 truncate text-sm font-semibold text-ash-700">${esc(e.organization.name)}</div>
          ${UI.isExclusive(e) ? `<div class="mt-2">${UI.courseBadge(e)}</div>` : ""}
          <div class="mt-auto flex items-center justify-between gap-2 pt-4">
            <span class="text-sm text-ash-600" title="${full ? "No seats left" : `${e.stats.slotsLeft} seats left`}"><b class="text-ash-950">Free</b> · ${full ? "full" : `${e.stats.slotsLeft} left`}</span>
            <div class="flex gap-1.5">
              <a class="btn btn-sm max-sm:hidden" href="/events/${e.id}">Details</a>
              ${action}
            </div>
          </div>
        </div>
      </article>`;
  },

  statCard(icon, label, value, note, tone = "") {
    const tones = { "": "bg-ash-100 text-ash-600", blue: "bg-brand-soft text-brand-ink", green: "bg-green-50 text-green-700", red: "bg-red-50 text-red-700", yellow: "bg-sun-soft text-yellow-800" };
    return `
      <div class="card flex items-start gap-3.5 p-5">
        <div class="grid size-10 shrink-0 place-items-center rounded-lg ${tones[tone]}">${Icon[icon]}</div>
        <div class="min-w-0">
          <div class="text-sm font-medium text-ash-500">${label}</div>
          <div class="text-2xl font-bold tracking-tight">${value}</div>
          ${note ? `<div class="text-xs text-ash-500">${note}</div>` : ""}
        </div>
      </div>`;
  },

  empty(icon, title, text = "") {
    return `<div class="empty">${Icon[icon]}<h3>${title}</h3>${text ? `<p class="text-sm">${text}</p>` : ""}</div>`;
  },

  // Bottom-right pop-up message
  toast(message, type = "success") {
    let root = document.getElementById("toast-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "toast-root";
      root.className = "fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5";
      document.body.appendChild(root);
    }
    const t = document.createElement("div");
    t.className = `max-w-sm rounded-lg border-l-4 bg-brand-950 px-4 py-3 text-sm text-white shadow-xl pop ${type === "error" ? "border-red-400" : "border-sun"}`;
    t.textContent = message;
    root.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  },

  /* ---- form errors from the API: { fields: { email: "..." } } ---- */
  clearErrors(form) {
    UI.$$(".field", form).forEach((f) => f.classList.remove("invalid"));
    const box = UI.$(".form-error", form);
    if (box) box.classList.add("hidden");
  },
  showErrors(form, err) {
    UI.clearErrors(form);
    const fields = err.fields || {};
    for (const [name, msg] of Object.entries(fields)) {
      const input = form.querySelector(`[name="${name}"]`);
      const field = input && input.closest(".field");
      if (!field) continue;
      field.classList.add("invalid");
      const e = UI.$(".field-error", field);
      if (e) e.textContent = msg;
    }
    const box = UI.$(".form-error", form);
    if (box) { box.textContent = err.message; box.classList.remove("hidden"); }
    else if (!Object.keys(fields).length) UI.toast(err.message, "error");
  },
  formData(form) { return Object.fromEntries(new FormData(form)); },

  // Disable a button while waiting for the server
  async busy(button, work) {
    const old = button.innerHTML;
    button.disabled = true;
    button.innerHTML = "Please wait…";
    try { return await work(); } finally { button.disabled = false; button.innerHTML = old; }
  },

  async copy(text) {
    try { await navigator.clipboard.writeText(text); UI.toast("Link copied to clipboard"); }
    catch { prompt("Copy this:", text); }
  },

  // One CSV cell. Text that starts with = + - @ (or a tab / line break) would be run
  // as a formula by Excel / Sheets, so it gets a leading ' (a student can type
  // anything as their name). Real numbers are left alone.
  csvCell(v) {
    let s = String(v ?? "");
    if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  },

  downloadCSV(filename, rows) {
    const csv = rows.map((r) => r.map(UI.csvCell).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  },
};

/* =============================================================== DROPDOWN */
// Browsers draw the open list of a <select> in their own blue (CSS can't
// change it). This hides the real <select> and shows a themed list instead.
// The hidden <select> keeps the value and still fires "change" events.
const Dropdown = {
  enhance(select) {
    if (select.dataset.enhanced) return;
    select.dataset.enhanced = "1";

    const wrap = document.createElement("div");
    wrap.className = "dd";
    wrap.style.cssText = select.style.cssText;
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add("dd-native");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "input dd-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    const menu = document.createElement("ul");
    menu.className = "dd-menu";
    menu.setAttribute("role", "listbox");
    wrap.append(btn, menu);

    if (select.id) {
      btn.id = select.id + "-dd";
      UI.$$(`label[for="${select.id}"]`).forEach((l) => (l.htmlFor = btn.id));
    }

    let active = -1, typed = "", typedAt = 0;
    const options = () => [...select.options].filter((o) => o.value !== "");
    const label = (o) => o.dataset.sub
      ? `${UI.esc(o.dataset.title || o.text)}<span class="sub">${UI.esc(o.dataset.sub)}</span>`
      : UI.esc(o.text);

    function sync() {
      const o = select.options[select.selectedIndex];
      const empty = !o || o.value === "";
      btn.innerHTML = `<span class="dd-value ${empty ? "placeholder" : ""}">${o ? label(o) : "Select…"}</span>${Icon.with("chevron", "dd-chevron")}`;
      btn.disabled = select.disabled;
    }
    function build() {
      let group = null;
      menu.innerHTML = options().map((o, i) => {
        // <optgroup> labels become small headings in the list
        const g = o.parentElement.tagName === "OPTGROUP" ? o.parentElement.label : null;
        const heading = g && g !== group ? `<li class="dd-group" role="presentation">${UI.esc(g)}</li>` : "";
        group = g;
        return `${heading}
        <li class="dd-option ${o.value === select.value ? "selected" : ""} ${i === active ? "active" : ""}" role="option" data-i="${i}">
          <span class="txt">${label(o)}</span>${Icon.with("check", "tick")}
        </li>`;
      }).join("");
      // keep the highlighted (or chosen) option in view in long lists
      (menu.querySelector(".dd-option.active") || menu.querySelector(".dd-option.selected"))?.scrollIntoView({ block: "nearest" });
    }
    const open = () => {
      if (select.disabled) return;
      UI.$$(".dd.open").forEach((d) => d !== wrap && d.classList.remove("open"));
      active = -1; wrap.classList.add("open"); build();
    };
    const close = () => wrap.classList.remove("open");
    function choose(i) {
      const o = options()[i];
      if (!o) return;
      const changed = select.value !== o.value;
      select.value = o.value; sync(); close(); btn.focus();
      if (changed) select.dispatchEvent(new Event("change", { bubbles: true }));
    }

    btn.addEventListener("click", () => (wrap.classList.contains("open") ? close() : open()));
    menu.addEventListener("mousedown", (e) => e.preventDefault());
    menu.addEventListener("click", (e) => { const li = e.target.closest(".dd-option"); if (li) choose(+li.dataset.i); });
    document.addEventListener("click", (e) => { if (!wrap.contains(e.target)) close(); });
    btn.addEventListener("keydown", (e) => {
      const isOpen = wrap.classList.contains("open"), n = options().length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!isOpen) return open();
        if (active < 0) active = options().findIndex((o) => o.value === select.value);
        active = (active + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
        build();
      } else if ((e.key === "Enter" || e.key === " ") && isOpen) { e.preventDefault(); choose(active); }
      else if (e.key === "Escape" || e.key === "Tab") close();
      else if (isOpen && e.key.length === 1 && /\w/.test(e.key)) {
        // type a letter to jump: "n" -> BSN ... (matches the code or the full name)
        typed = (Date.now() - typedAt < 700 ? typed : "") + e.key.toLowerCase(); typedAt = Date.now();
        const list = options(), find = (o) => o.text.toLowerCase().replace(/^(bs|ab|b)/, "").startsWith(typed) ||
          (o.dataset.sub || "").toLowerCase().startsWith(typed) || o.text.toLowerCase().startsWith(typed);
        const hit = list.findIndex((o, i) => i > active && find(o));
        const at = hit >= 0 ? hit : list.findIndex(find);
        if (at >= 0) { active = at; build(); }
      }
    });

    select.addEventListener("change", sync);
    if (select.form) select.form.addEventListener("reset", () => setTimeout(sync));
    new MutationObserver(sync).observe(select, { childList: true, attributes: true, attributeFilter: ["disabled"] });
    sync();
  },
  enhanceAll(root = document) {
    // <select data-courses> gets the course list from public/js/courses.js
    UI.$$("select[data-courses]", root).forEach((s) => {
      if (!s.dataset.filled) { s.insertAdjacentHTML("beforeend", UI.courseOptions()); s.dataset.filled = "1"; }
    });
    // <select data-categories> gets the event categories
    UI.$$("select[data-categories]", root).forEach((s) => {
      if (!s.dataset.filled) {
        s.insertAdjacentHTML("beforeend", Categories.map((c) => `<option value="${c.id}">${UI.esc(c.name)}</option>`).join(""));
        s.dataset.filled = "1";
      }
    });
    UI.$$("select.input", root).forEach((s) => Dropdown.enhance(s));
  },
};

/* ================================================================= TICKET */
// Builds a downloadable ticket PNG. The QR picture comes from the server
// (made with the `qrcode` npm package): /api/tickets/:id/qr.png
const Ticket = {
  qrUrl(ticketId, size = 360) { return `/api/tickets/${ticketId}/qr.png?size=${size}`; },

  // ticket = { id, code }, event = event object, student = { fullName, studentNo, course, yearLevel }
  async download(ticket, event, student) {
    const W = 600, H = 940, QR = 380;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");

    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    const grad = g.createLinearGradient(0, 0, W, 220);
    grad.addColorStop(0, "#0b1b4d"); grad.addColorStop(1, "#2453ff");
    g.fillStyle = grad; g.fillRect(0, 0, W, 220);
    g.fillStyle = "#ffc531"; g.fillRect(0, 220, W, 8);

    g.fillStyle = "#ffc531"; g.font = "700 18px Segoe UI, Arial";
    g.fillText(event.organization.name.toUpperCase(), 40, 60);
    g.fillStyle = "#fff"; g.font = "700 32px Segoe UI, Arial";
    Ticket.wrap(g, event.title, 40, 105, W - 80, 38, 2);
    g.font = "18px Segoe UI, Arial"; g.fillStyle = "rgba(255,255,255,.88)";
    g.fillText(`${UI.date(event.date)} · ${UI.time(event.startTime)}–${UI.time(event.endTime)}`, 40, 190);

    // QR image from the server, drawn 1:1 on whole pixels (keeps it scannable)
    const img = new Image();
    img.src = Ticket.qrUrl(ticket.id, QR);
    await img.decode();
    const qx = Math.round((W - QR) / 2), qy = 250;
    g.drawImage(img, qx, qy, QR, QR);

    g.textAlign = "center";
    g.fillStyle = "#111827"; g.font = "700 30px Segoe UI, Arial";
    g.fillText(student.fullName, W / 2, qy + QR + 60, W - 60); // squeezed if very long
    g.fillStyle = "#6b7178"; g.font = "20px Segoe UI, Arial";
    g.fillText(`${student.studentNo} · ${student.course} ${student.yearLevel}`, W / 2, qy + QR + 95, W - 60);
    g.fillStyle = "#3d4248"; g.font = "600 24px Consolas, monospace";
    g.fillText(ticket.code, W / 2, qy + QR + 140);
    g.fillStyle = "#6b7178"; g.font = "16px Segoe UI, Arial";
    g.fillText(event.venue, W / 2, H - 40);

    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `ticket-${ticket.code}.png`;
    a.click();
  },

  wrap(g, text, x, y, maxW, lineH, maxLines) {
    const words = text.split(" ");
    let line = "", lines = 1;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (g.measureText(test).width > maxW && line) {
        if (lines === maxLines) { line += "…"; break; }
        g.fillText(line, x, y); y += lineH; line = w; lines++;
      } else line = test;
    }
    g.fillText(line, x, y);
  },

  // The on-screen ticket card (HTML)
  card(ticket, event, student) {
    const status = ticket.checkedInAt
      ? `<span class="badge badge-green">${Icon.with("check", "size-3")}Checked in · ${UI.dateTime(ticket.checkedInAt)}</span>`
      : `<span class="badge badge-grey">Not yet checked in</span>`;
    return `
      <div class="mx-auto max-w-sm overflow-hidden rounded-2xl border border-ash-200 bg-white shadow-xl">
        <div class="border-b-4 border-sun bg-gradient-to-br from-brand-950 to-brand px-6 py-5 text-white">
          <div class="text-xs font-bold uppercase tracking-wider text-sun">${UI.esc(event.organization.name)}</div>
          <h2 class="mt-1 text-xl font-bold">${UI.esc(event.title)}</h2>
          <div class="mt-1.5 text-sm text-brand-100">${UI.date(event.date)} · ${UI.time(event.startTime)}–${UI.time(event.endTime)}</div>
          <div class="text-sm text-brand-100">${UI.esc(event.venue)}</div>
        </div>
        <div class="px-6 py-6 text-center">
          <img src="${Ticket.qrUrl(ticket.id)}" alt="QR code ${UI.esc(ticket.code)}" class="mx-auto mb-3 size-56" />
          <div class="text-lg font-bold">${UI.esc(student.fullName)}</div>
          <div class="text-sm text-ash-500">${UI.esc(student.studentNo)} · ${UI.esc(student.course)} ${UI.esc(student.yearLevel)}</div>
          <div class="mt-3 inline-block rounded-lg border border-ash-200 bg-ash-50 px-3 py-1.5 font-mono font-semibold tracking-wider">${UI.esc(ticket.code)}</div>
          <div class="mt-3">${status}</div>
        </div>
      </div>`;
  },
};

/* ==================================================================== APP */
const App = {
  user: null,

  /**
   * Call once at the top of every page:
   *   const me = await App.init({ area: "student" | "staff", page: "home" });
   * Draws the header/sidebar, themed dropdowns, icons and password toggles.
   */
  async init({ area, page }) {
    try { App.user = (await api.get("/api/auth/me")).user; } catch { App.user = null; }
    if (area === "student") App.studentChrome(page);
    if (area === "staff") App.staffSidebar(page);

    // <span data-icon="mail"></span>  ->  icon
    UI.$$("[data-icon]").forEach((el) => {
      if (Icon[el.dataset.icon]) el.outerHTML = Icon.with(el.dataset.icon, el.className);
    });
    // <button class="toggle-pw" data-target="id">  show / hide password
    UI.$$(".toggle-pw").forEach((b) => {
      const input = document.getElementById(b.dataset.target);
      b.innerHTML = Icon.with("eye", "size-4");
      b.addEventListener("click", () => (input.type = input.type === "password" ? "text" : "password"));
    });
    Dropdown.enhanceAll();
    return App.user;
  },

  async logout(to) {
    await api.post("/api/auth/logout");
    location.href = to;
  },

  /* ---------------- student header + footer ---------------- */
  // Logo: blue tile with the QR mark + yellow corner
  logo(sub = "") {
    return `<span class="relative grid size-9 place-items-center rounded-xl bg-brand text-white shadow-sm shadow-brand/30">${Icon.qr}<span class="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-sun ring-2 ring-white"></span></span>
      <span class="leading-tight"><b class="block text-[17px] font-extrabold tracking-tight text-ash-950">OERA</b>${sub ? `<span class="block text-[10.5px] font-semibold uppercase tracking-wider text-ash-500">${sub}</span>` : ""}</span>`;
  },

  studentChrome(page) {
    const me = App.user;
    const link = (key, href, icon, label) =>
      `<a class="top-link ${page === key ? "active" : ""}" href="${href}" title="${label}">${Icon[icon]}<span class="max-md:hidden">${label}</span></a>`;

    let right;
    if (me && me.role === "student") {
      right = `${link("tickets", "/my-tickets", "ticket", "My Tickets")}
               <a class="top-link ${page === "profile" ? "active" : ""}" href="/profile" title="Profile">
                 <span class="grid size-7 place-items-center rounded-full bg-sun text-[11px] font-extrabold text-ash-950">${UI.esc(UI.initials(me.fullName))}</span>
                 <span class="max-lg:hidden">${UI.esc(me.fullName.split(" ")[0])}</span></a>
               <button class="top-link cursor-pointer" id="logout-btn" title="Log out">${Icon.logout}<span class="sr-only">Log out</span></button>`;
    } else if (me) {
      right = `<a class="btn btn-sm btn-primary" href="/organizer/dashboard">${Icon.home} Organizer area</a>`;
    } else {
      right = `<a class="top-link max-sm:hidden" href="/organizer">For organizers</a>
               <a class="btn btn-sm" href="/login">Log in</a>
               <a class="btn btn-sm btn-primary" href="/signup">Sign up</a>`;
    }

    // Search lives in the header on every student page (Enter -> homepage results)
    const q = UI.param("q") || "";
    const search = (cls) => `
      <form action="/" method="get" class="${cls}" role="search">
        <label class="relative block">
          <span class="sr-only">Search events</span>
          ${Icon.with("search", "pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ash-400")}
          <input name="q" type="search" value="${UI.esc(q)}" data-search class="h-11 w-full rounded-full border border-ash-200 bg-ash-50 pl-11 pr-4 text-[15px] placeholder:text-ash-400 focus:border-brand focus:bg-white focus:outline-none focus:ring-3 focus:ring-brand/20" placeholder="Search events, organizations, venues" autocomplete="off" />
        </label>
      </form>`;

    const header = document.getElementById("student-header");
    if (header) {
      header.className = "sticky top-0 z-40 border-b border-ash-200 bg-white/95 backdrop-blur no-print";
      header.innerHTML = `
        <div class="mx-auto flex max-w-7xl items-center gap-4 px-5 py-3">
          <a href="/" class="flex shrink-0 items-center gap-2.5 no-underline hover:no-underline">${App.logo()}</a>
          ${search("mx-auto hidden w-full max-w-xl md:block")}
          <nav class="ml-auto flex shrink-0 items-center gap-1">${link("home", "/", "calendar", "Find events")}${right}</nav>
        </div>
        <div class="px-5 pb-3 md:hidden">${search("")}</div>`;
      UI.$("#logout-btn")?.addEventListener("click", () => App.logout("/"));
    }

    const footer = document.getElementById("student-footer");
    if (footer) {
      footer.classList.add("mt-auto", "bg-brand-950", "text-brand-100", "no-print"); // keep classes set in the page
      const col = (title, links) => `<div><h3 class="mb-3 text-sm font-bold text-white">${title}</h3><ul class="space-y-2 text-sm">${
        links.map(([href, label]) => `<li><a class="text-brand-100 hover:text-sun" href="${href}">${label}</a></li>`).join("")}</ul></div>`;
      footer.innerHTML = `
        <div class="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-5 py-12 md:grid-cols-4">
          <div class="col-span-2 md:col-span-1">
            <a href="/" class="flex items-center gap-2.5 no-underline hover:no-underline">
              <span class="relative grid size-9 place-items-center rounded-xl bg-brand text-white">${Icon.qr}<span class="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-sun ring-2 ring-brand-950"></span></span>
              <b class="text-lg font-extrabold text-white">OERA</b>
            </a>
            <p class="mt-3 max-w-xs text-sm text-brand-200">Organization Event Registration &amp; QR Attendance — register online, scan in at the door, no paper sheets.</p>
          </div>
          ${col("Students", [["/", "Find events"], ["/my-tickets", "My tickets"], ["/signup", "Create an account"], ["/profile", "Profile"]])}
          ${col("Organizers", [["/organizer", "Organizer sign in"], ["/organizer/signup", "Create an organizer account"], ["/organizer/checkin", "Check-in scanner"]])}
          ${col("About OERA", [["/architecture", "System architecture"], ["/compare", "AI slop vs. engineered"], ["/forgot-password", "Forgot password"]])}
        </div>
        <div class="border-t border-white/10">
          <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs text-brand-200">
            <span>© ${new Date().getFullYear()} OERA · ELEC3 case study, Pangasinan State University</span>
            <a class="btn btn-sm btn-outline-light" href="/organizer">${Icon.user} Organizer sign in</a>
          </div>
        </div>`;
    }
  },

  /* ---------------- staff sidebar ---------------- */
  staffSidebar(page) {
    const me = App.user;
    const el = document.getElementById("sidebar");
    if (!el || !me) return;

    const links = me.role === "adviser"
      ? [["dashboard", "Dashboard", "home"], ["approvals", "Approvals", "shield"], ["events", "Events", "calendar"],
         ["reports", "Reports", "chart"], ["students", "Students", "users"]]
      : [["dashboard", "Dashboard", "home"], ["events", "Events", "calendar"], ["checkin", "Check-in Scanner", "scan"],
         ["reports", "Reports", "chart"], ["students", "Students", "users"]];
    const item = ([key, label, icon]) =>
      `<a class="side-link ${page === key ? "active" : ""}" href="/organizer/${key}" title="${label}">${Icon[icon]}<span class="max-sm:hidden">${label}</span>${key === "approvals" ? `<span id="pending-count" class="ml-auto hidden rounded-full bg-sun px-2 text-xs font-bold text-ash-950 max-lg:hidden"></span>` : ""}</a>`;

    el.className = "no-print sticky top-0 z-40 flex shrink-0 items-center gap-2 overflow-x-auto border-b border-ash-200 bg-white px-3 py-2.5 lg:h-screen lg:w-64 lg:flex-col lg:items-stretch lg:gap-0 lg:overflow-visible lg:border-b-0 lg:border-r lg:px-3.5 lg:py-5";
    el.innerHTML = `
      <a href="/organizer/dashboard" class="flex items-center gap-2.5 pr-2 no-underline hover:no-underline lg:px-2 lg:pb-5">
        ${App.logo(me.role === "adviser" ? "Adviser" : "Officer").replace('<span class="leading-tight">', '<span class="leading-tight max-lg:hidden">')}
      </a>
      <nav class="flex gap-0.5 lg:flex-col">
        <div class="px-2.5 pb-1.5 pt-4 text-[11px] font-bold uppercase tracking-widest text-ash-400 max-lg:hidden">Manage</div>
        ${links.map(item).join("")}
        <div class="px-2.5 pb-1.5 pt-4 text-[11px] font-bold uppercase tracking-widest text-ash-400 max-lg:hidden">Settings</div>
        <a class="side-link ${page === "account" ? "active" : ""}" href="/organizer/account" title="My Account">${Icon.user}<span class="max-sm:hidden">My Account</span></a>
        <a class="side-link" href="/" target="_blank" title="Student Portal">${Icon.external}<span class="max-sm:hidden">Student Portal</span></a>
      </nav>
      <div class="mt-auto max-lg:hidden">
        <div class="mb-3 rounded-xl bg-brand-soft p-3">
          <div class="flex items-center gap-2.5">
            <div class="grid size-9 shrink-0 place-items-center rounded-full bg-sun text-xs font-extrabold text-ash-950">${UI.esc(UI.initials(me.fullName))}</div>
            <div class="min-w-0">
              <div class="truncate text-sm font-bold text-ash-950">${UI.esc(me.fullName)}</div>
              <div class="truncate text-xs font-semibold text-brand-ink">${UI.esc(me.organization.name)}</div>
            </div>
          </div>
        </div>
        <button id="logout-btn" class="btn btn-sm w-full">${Icon.logout} Log out</button>
      </div>`;
    UI.$("#logout-btn").addEventListener("click", () => App.logout("/organizer"));

    // Advisers: show how many events are waiting
    if (me.role === "adviser") {
      api.get("/api/org/events?status=pending").then(({ events }) => {
        const badge = UI.$("#pending-count");
        if (badge && events.length) { badge.textContent = events.length; badge.classList.remove("hidden"); }
      }).catch(() => {});
    }
  },
};
