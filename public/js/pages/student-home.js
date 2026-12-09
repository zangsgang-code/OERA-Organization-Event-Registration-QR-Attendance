/* ==========================================================================
   student-home.js — views/student/index.html
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $, $$, esc } = UI;
  const me = await App.init({ area: "student", page: "home" });

  const { events, organizations } = await api.get("/api/events");
  let when = "all", org = "all", onlyMine = false;
  const isStudent = me?.role === "student";

  /* ---------- hero numbers ---------- */
  const stat = (n, label) => `<div><b class="block text-2xl leading-tight text-neo">${n}</b><span class="text-sm text-ash-400">${label}</span></div>`;
  $("#hero-stats").innerHTML =
    stat(events.length, "open events") +
    stat(organizations.length, "organizations") +
    stat(events.filter((e) => e.timeStatus === "today").length, "happening today");

  /* ---------- organization chips ---------- */
  $("#org-chips").innerHTML = `<button class="chip active" data-org="all">All organizations</button>` +
    organizations.map((o) => `<button class="chip" data-org="${o.id}">${esc(o.name)}</button>`).join("");

  /* ---------- "Open to my course" filter (students only) ---------- */
  if (isStudent && events.some(UI.isExclusive)) {
    const box = $("#course-filter");
    box.classList.remove("hidden");
    box.innerHTML = `<button class="chip inline-flex items-center gap-1.5" id="mine-chip">${Icon.with("check", "size-4")}Only events open to ${esc(UI.courseName(me))}</button>`;
    $("#mine-chip").addEventListener("click", (ev) => {
      onlyMine = !onlyMine;
      ev.currentTarget.classList.toggle("active", onlyMine);
      render();
    });
  }

  /* ---------- "your next event" for a logged-in student ---------- */
  if (me?.role === "student") {
    const { tickets } = await api.get("/api/tickets/mine");
    const next = tickets.find((t) => !t.checkedInAt && t.event.timeStatus !== "ended");
    if (next) {
      const box = $("#next-ticket");
      box.classList.remove("hidden");
      box.innerHTML = `
        <div class="card flex flex-wrap items-center gap-5 p-5">
          <img src="${Ticket.qrUrl(next.id, 160)}" alt="" class="size-[72px] rounded-lg border border-ash-200 p-1" />
          <div class="min-w-[200px] flex-1">
            <div class="text-sm text-ash-500">Hi ${esc(me.fullName.split(" ")[0])}! Your next event</div>
            <div class="text-lg font-bold">${esc(next.event.title)}</div>
            <div class="text-sm text-ash-500">${UI.date(next.event.date)} · ${UI.time(next.event.startTime)} · ${esc(next.event.venue)}</div>
          </div>
          <a class="btn btn-primary" href="/my-tickets">${Icon.ticket} Show my QR</a>
        </div>`;
    }
  }

  /* ---------- event cards ---------- */
  function matchesWhen(e) {
    const today = UI.todayISO();
    const weekISO = UI.todayISO(7);
    if (when === "today") return e.date === today;
    if (when === "week") return e.date <= weekISO;
    if (when === "later") return e.date > weekISO;
    return true;
  }

  function render() {
    const q = $("#search").value.trim().toLowerCase();
    const list = events
      .filter(matchesWhen)
      .filter((e) => org === "all" || String(e.organization.id) === org)
      .filter((e) => !onlyMine || UI.courseAllows(e, me))
      .filter((e) => !q || `${e.title} ${e.organization.name} ${e.venue} ${e.description}`.toLowerCase().includes(q));

    if (!list.length) {
      $("#event-grid").innerHTML = `<div class="card sm:col-span-2 lg:col-span-3">${UI.empty("calendar", "No events match", "Try a different search or filter.")}</div>`;
      return;
    }

    $("#event-grid").innerHTML = list.map((e) => {
      const full = e.stats.slotsLeft === 0;
      const blocked = !UI.courseAllows(e, me); // exclusive event, not this student's course
      const action = e.isRegistered
        ? `<a class="btn btn-sm btn-dark" href="/my-tickets">${Icon.check} Registered</a>`
        : blocked ? `<button class="btn btn-sm" disabled title="Only ${esc(UI.courseList(e))} students can register">${Icon.lock} Not for ${esc(UI.courseName(me))}</button>`
        : full ? `<span class="badge badge-red">Full</span>`
        : `<a class="btn btn-sm btn-primary" href="/events/${e.id}">Register</a>`;
      return `
        <article class="card flex flex-col overflow-hidden transition hover:border-sun ${blocked ? "opacity-90" : ""}">
          <div class="flex gap-3.5 p-5">
            ${UI.dateChip(e.date)}
            <div class="min-w-0 flex-1">
              <div class="flex items-start justify-between gap-2">
                <div class="text-xs font-semibold uppercase tracking-wide text-neo-ink">${esc(e.organization.name)}</div>
                ${UI.timeBadge(e.timeStatus)}
              </div>
              <h3 class="mb-2 mt-0.5 text-base font-semibold">${esc(e.title)}</h3>
              ${UI.isExclusive(e) ? `<div class="mb-2">${UI.courseBadge(e)}</div>` : ""}
              <div class="flex items-center gap-1.5 text-sm text-ash-500">${Icon.with("clock", "size-4")}${UI.time(e.startTime)} – ${UI.time(e.endTime)}</div>
              <div class="flex items-center gap-1.5 text-sm text-ash-500">${Icon.with("pin", "size-4")}${esc(e.venue)}</div>
              ${e.description ? `<p class="mt-2 line-clamp-2 text-sm text-ash-500">${esc(e.description)}</p>` : ""}
            </div>
          </div>
          <div class="mt-auto flex items-center justify-between gap-2 border-t border-ash-200 bg-ash-50 px-5 py-3">
            <span class="text-sm text-ash-500"><b class="text-ash-950">${e.stats.slotsLeft}</b> of ${e.capacity} slots left</span>
            <div class="flex gap-1.5">
              <a class="btn btn-sm" href="/events/${e.id}">Details</a>
              ${action}
            </div>
          </div>
        </article>`;
    }).join("");
  }

  /* ---------- filters ---------- */
  function chips(container, attr, set) {
    $(container).addEventListener("click", (ev) => {
      const chip = ev.target.closest(".chip");
      if (!chip) return;
      set(chip.dataset[attr]);
      $$(".chip", $(container)).forEach((c) => c.classList.toggle("active", c === chip));
      render();
    });
  }
  chips("#when-chips", "when", (v) => (when = v));
  chips("#org-chips", "org", (v) => (org = v));
  $("#search").addEventListener("input", render);
  $("#hero-search").addEventListener("submit", (ev) => {
    ev.preventDefault();
    render();
    $("#event-grid").scrollIntoView({ behavior: "smooth" });
  });

  render();
});
