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
  return {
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

// Icon.with("check", "size-4 text-neo") -> same icon with other classes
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
    return `<div class="date-chip"><div class="text-[10px] font-bold uppercase tracking-wider text-neo">${d.toLocaleDateString("en-US", { month: "short" })}</div><div class="text-lg font-bold leading-tight">${d.getDate()}</div></div>`;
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

  statCard(icon, label, value, note, tone = "") {
    const tones = { "": "bg-ash-100 text-ash-600", green: "bg-neo-soft text-neo-ink", red: "bg-red-50 text-red-700", yellow: "bg-sun-soft text-yellow-800" };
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
    t.className = `max-w-sm rounded-lg border-l-4 bg-ash-900 px-4 py-3 text-sm text-white shadow-xl pop ${type === "error" ? "border-red-400" : "border-neo"}`;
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
    grad.addColorStop(0, "#1d1f22"); grad.addColorStop(1, "#33373c");
    g.fillStyle = grad; g.fillRect(0, 0, W, 220);
    g.fillStyle = "#39ff14"; g.fillRect(0, 220, W, 8);

    g.fillStyle = "#39ff14"; g.font = "600 18px Segoe UI, Arial";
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
    g.fillStyle = "#17191c"; g.font = "700 30px Segoe UI, Arial";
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
        <div class="border-b-4 border-neo bg-gradient-to-br from-ash-900 to-ash-800 px-6 py-5 text-white">
          <div class="text-xs font-semibold uppercase tracking-wider text-neo">${UI.esc(event.organization.name)}</div>
          <h2 class="mt-1 text-xl font-bold">${UI.esc(event.title)}</h2>
          <div class="mt-1.5 text-sm text-ash-300">${UI.date(event.date)} · ${UI.time(event.startTime)}–${UI.time(event.endTime)}</div>
          <div class="text-sm text-ash-300">${UI.esc(event.venue)}</div>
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
  studentChrome(page) {
    const me = App.user;
    const link = (key, href, icon, label) =>
      `<a class="top-link ${page === key ? "active" : ""}" href="${href}">${Icon[icon]}<span class="max-sm:hidden">${label}</span></a>`;

    let right;
    if (me && me.role === "student") {
      right = `${link("tickets", "/my-tickets", "ticket", "My Tickets")}
               ${link("profile", "/profile", "user", UI.esc(me.fullName.split(" ")[0]))}
               <button class="top-link cursor-pointer" id="logout-btn" title="Log out">${Icon.logout}<span class="max-sm:hidden">Log out</span></button>`;
    } else if (me) {
      right = `<a class="btn btn-sm btn-primary" href="/organizer/dashboard">${Icon.home} Organizer area</a>`;
    } else {
      right = `<a class="btn btn-sm btn-outline-light" href="/login">Log in</a>
               <a class="btn btn-sm btn-primary" href="/signup">Sign up</a>`;
    }

    const header = document.getElementById("student-header");
    if (header) {
      header.className = "sticky top-0 z-40 bg-ash-900 no-print";
      header.innerHTML = `
        <div class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <a href="/" class="flex items-center gap-2.5 text-white no-underline hover:no-underline">
            <span class="grid size-9 place-items-center rounded-lg bg-neo text-ash-900">${Icon.qr}</span>
            <span class="leading-tight"><b class="block">OERA</b><span class="text-[11px] uppercase tracking-wider text-ash-400 max-sm:hidden">Student Portal</span></span>
          </a>
          <nav class="flex items-center gap-1">${link("home", "/", "calendar", "Events")}${right}</nav>
        </div>`;
      UI.$("#logout-btn")?.addEventListener("click", () => App.logout("/"));
    }

    const footer = document.getElementById("student-footer");
    if (footer) {
      footer.className = "border-t border-ash-200 bg-white no-print";
      footer.innerHTML = `
        <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm text-ash-500">
          <div><b class="text-ash-700">OERA</b> · Organization Event Registration &amp; QR Attendance</div>
          <div class="flex items-center gap-2.5">
            <span>Officer or adviser?</span>
            <a class="btn btn-sm btn-dark" href="/organizer">${Icon.user} Organizer Sign in</a>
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
      `<a class="side-link ${page === key ? "active" : ""}" href="/organizer/${key}">${Icon[icon]}<span class="max-sm:hidden">${label}</span>${key === "approvals" ? `<span id="pending-count" class="ml-auto hidden rounded-full bg-sun px-2 text-xs font-bold text-ash-950 max-lg:hidden"></span>` : ""}</a>`;

    el.className = "no-print sticky top-0 z-40 flex shrink-0 items-center gap-2 overflow-x-auto bg-ash-900 px-3 py-2.5 text-ash-300 lg:h-screen lg:w-64 lg:flex-col lg:items-stretch lg:gap-0 lg:overflow-visible lg:px-3.5 lg:py-5";
    el.innerHTML = `
      <a href="/organizer/dashboard" class="flex items-center gap-2.5 pr-2 text-white no-underline hover:no-underline lg:px-2 lg:pb-5">
        <span class="grid size-9 place-items-center rounded-lg bg-neo text-ash-900">${Icon.qr}</span>
        <span class="leading-tight max-lg:hidden"><b class="block">OERA</b><span class="text-[11px] uppercase tracking-wider text-ash-400">${me.role === "adviser" ? "Adviser" : "Officer"}</span></span>
      </a>
      <nav class="flex gap-0.5 lg:flex-col">
        <div class="px-2.5 pb-1.5 pt-4 text-[11px] uppercase tracking-widest text-ash-500 max-lg:hidden">Manage</div>
        ${links.map(item).join("")}
        <div class="px-2.5 pb-1.5 pt-4 text-[11px] uppercase tracking-widest text-ash-500 max-lg:hidden">Settings</div>
        <a class="side-link ${page === "account" ? "active" : ""}" href="/organizer/account">${Icon.user}<span class="max-sm:hidden">My Account</span></a>
        <a class="side-link" href="/" target="_blank">${Icon.external}<span class="max-sm:hidden">Student Portal</span></a>
      </nav>
      <div class="mt-auto border-t border-white/10 pt-3 max-lg:hidden">
        <div class="mb-3 flex items-center gap-2.5 px-1">
          <div class="grid size-9 shrink-0 place-items-center rounded-full bg-neo text-xs font-bold text-ash-900">${UI.esc(UI.initials(me.fullName))}</div>
          <div class="min-w-0">
            <div class="truncate text-sm font-semibold text-white">${UI.esc(me.fullName)}</div>
            <div class="truncate text-xs text-neo">${UI.esc(me.organization.name)}</div>
          </div>
        </div>
        <button id="logout-btn" class="btn btn-sm btn-outline-light w-full">${Icon.logout} Log out</button>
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
