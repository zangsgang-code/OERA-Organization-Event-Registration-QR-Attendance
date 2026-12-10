/* ==========================================================================
   student-home.js — views/student/index.html  (the student homepage)
   --------------------------------------------------------------------------
   Data: GET /api/events (all upcoming approved events)
         GET /api/events/suggestions ("Suggested for you" / "Popular on campus")
         GET /api/tickets/mine (logged-in students: their next ticket)
   Filters (all in the browser): search box in the header, category,
   organization, the When tabs, and "Only events open to my course".
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $, $$, esc } = UI;
  const me = await App.init({ area: "student", page: "home" });
  const isStudent = me?.role === "student";

  const [{ events, organizations }, sug] = await Promise.all([
    api.get("/api/events"),
    api.get("/api/events/suggestions?limit=10").catch(() => ({ suggestions: [], personal: false })),
  ]);
  const suggestedIds = new Set(sug.suggestions.map((s) => s.id));

  let when = "all", category = UI.param("category") || "all", onlyMine = false;
  const searchBoxes = $$("[data-search]"); // desktop + phone search in the header

  /* ---------- hero numbers + featured event ---------- */
  const stat = (n, label) => `<div><b class="block text-3xl font-extrabold leading-tight text-white">${n}</b><span class="text-sm text-brand-200">${label}</span></div>`;
  $("#hero-stats").innerHTML =
    stat(events.length, "open events") +
    stat(organizations.length, "organizations") +
    stat(events.filter((e) => e.timeStatus === "today").length, "happening today");

  // Today's event first, otherwise the next one with the most sign-ups
  const featured = events.find((e) => e.timeStatus === "today") ||
    [...events].slice(0, 6).sort((a, b) => b.stats.registered - a.stats.registered)[0];
  if (featured) {
    const cat = UI.category(featured.category);
    $("#featured").innerHTML = `
      <a href="/events/${featured.id}" class="group block overflow-hidden rounded-2xl bg-white text-ash-950 no-underline shadow-2xl shadow-black/30 ring-1 ring-white/20 hover:no-underline">
        <div class="relative aspect-[2/1]">${UI.cover(featured)}
          <span class="cat-pill absolute left-4 top-4">${Icon.with(cat.icon, "size-3.5")}${esc(cat.name)}</span>
          <span class="reason-tag absolute right-4 top-4 shadow">${featured.timeStatus === "today" ? "Happening today" : "Featured"}</span>
        </div>
        <div class="p-5">
          <div class="event-when">${UI.when(featured)}</div>
          <div class="mt-1 text-xl font-extrabold leading-snug group-hover:text-brand-ink">${esc(featured.title)}</div>
          <div class="mt-1 text-sm text-ash-500">${esc(featured.organization.name)} · ${esc(featured.venue)}</div>
          <div class="mt-4 flex items-center justify-between gap-3">
            <div class="min-w-0 flex-1">
              <div class="text-xs text-ash-500"><b class="text-ash-950">${featured.stats.registered}</b> registered · ${featured.stats.slotsLeft} seats left</div>
              <div class="bar blue mt-1.5"><span style="width:${Math.round((featured.stats.registered / featured.capacity) * 100)}%"></span></div>
            </div>
            <span class="btn btn-primary">${featured.isRegistered ? "View ticket" : "Register"} ${Icon.arrowRight}</span>
          </div>
        </div>
      </a>`;
  }

  /* ---------- your next event (logged-in student) ---------- */
  if (isStudent) {
    api.get("/api/tickets/mine").then(({ tickets }) => {
      const next = tickets.find((t) => !t.checkedInAt && t.event.timeStatus !== "ended");
      if (!next) return;
      const box = $("#next-ticket");
      box.classList.remove("hidden");
      box.innerHTML = `
        <div class="flex flex-wrap items-center gap-5 rounded-2xl border border-brand-100 bg-brand-soft p-5">
          <img src="${Ticket.qrUrl(next.id, 160)}" alt="" class="size-[76px] rounded-xl border border-white bg-white p-1 shadow-sm" />
          <div class="min-w-[200px] flex-1">
            <div class="text-sm font-semibold text-brand-ink">Hi ${esc(me.fullName.split(" ")[0])}! Your next event</div>
            <div class="text-lg font-extrabold">${esc(next.event.title)}</div>
            <div class="text-sm text-ash-600">${UI.when(next.event)} · ${esc(next.event.venue)}</div>
          </div>
          <a class="btn btn-primary" href="/my-tickets">${Icon.ticket} Show my QR</a>
        </div>`;
    }).catch(() => {});
  }

  /* ---------- category row ---------- */
  const counts = Object.fromEntries(Categories.map((c) => [c.id, events.filter((e) => e.category === c.id).length]));
  const catButton = (id, name, icon, n) => `
    <button type="button" data-cat="${id}" class="group flex w-[88px] shrink-0 cursor-pointer flex-col items-center gap-2 text-center sm:w-24" aria-pressed="${category === id}">
      <span class="grid size-16 place-items-center rounded-full border-2 transition sm:size-[72px]
                   ${category === id ? "border-brand bg-brand text-white shadow-lg shadow-brand/30" : "border-ash-200 bg-white text-brand-ink group-hover:border-brand-200 group-hover:bg-brand-soft"}">
        ${Icon.with(icon, "size-7")}
      </span>
      <span class="text-[13px] font-semibold leading-tight ${category === id ? "text-brand-ink" : "text-ash-700"}">${esc(name)}</span>
      <span class="-mt-1.5 text-[11px] text-ash-400">${n} event${n === 1 ? "" : "s"}</span>
    </button>`;
  function drawCategories() {
    $("#categories").innerHTML = catButton("all", "All events", "grid", events.length) +
      Categories.map((c) => catButton(c.id, c.name, c.icon, counts[c.id])).join("");
  }
  $("#categories").addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-cat]");
    if (!btn) return;
    category = btn.dataset.cat;
    drawCategories();
    render();
  });

  /* ---------- suggestions ---------- */
  if (sug.suggestions.length) {
    $("#suggest-box").classList.remove("hidden");
    $("#suggest-title").textContent = sug.personal ? "Suggested for you" : "Popular on campus";
    $("#suggest-sub").textContent = sug.personal
      ? "Picked from your course and the organizations and categories you joined before."
      : "Log in to get suggestions for your course.";
    $("#suggestions").innerHTML = sug.suggestions.map((s) => UI.eventCard(s, me, { reason: s.reason })).join("");
  }
  if (isStudent && sug.personal) $("#foryou-tab").classList.remove("hidden");

  /* ---------- organization filter (themed dropdown) ---------- */
  const orgSelect = $("#org-filter");
  orgSelect.insertAdjacentHTML("beforeend", organizations.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join(""));
  Dropdown.enhance(orgSelect);
  orgSelect.addEventListener("change", render);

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

  /* ---------- the grid ---------- */
  function matchesWhen(e) {
    const today = UI.todayISO();
    if (when === "today") return e.date === today;
    if (when === "week") return e.date <= UI.todayISO(7);
    if (when === "month") return e.date <= UI.todayISO(31);
    if (when === "later") return e.date > UI.todayISO(31);
    if (when === "foryou") return suggestedIds.has(e.id);
    return true;
  }

  function render() {
    const q = (searchBoxes[0]?.value || "").trim().toLowerCase();
    const org = orgSelect.value;
    const list = events
      .filter(matchesWhen)
      .filter((e) => category === "all" || e.category === category)
      .filter((e) => org === "all" || String(e.organization.id) === org)
      .filter((e) => !onlyMine || UI.courseAllows(e, me))
      .filter((e) => !q || `${e.title} ${e.organization.name} ${e.venue} ${e.description}`.toLowerCase().includes(q));

    const parts = [];
    if (q) parts.push(`matching “${esc(q)}”`);
    if (category !== "all") parts.push(`in ${esc(UI.category(category).name)}`);
    $("#result-line").innerHTML = `<b class="text-ash-950">${list.length}</b> event${list.length === 1 ? "" : "s"} ${parts.join(" ")}` +
      (q || category !== "all" || org !== "all" ? ` · <button class="cursor-pointer font-semibold text-brand-ink hover:underline" id="clear-filters">Clear filters</button>` : "");
    $("#clear-filters")?.addEventListener("click", () => {
      searchBoxes.forEach((b) => (b.value = ""));
      category = "all"; drawCategories();
      orgSelect.value = "all"; orgSelect.dispatchEvent(new Event("change"));
    });

    $("#event-grid").innerHTML = list.length
      ? list.map((e) => UI.eventCard(e, me)).join("")
      : `<div class="rounded-2xl border border-dashed border-ash-300 sm:col-span-2 lg:col-span-3 xl:col-span-4">${UI.empty("calendar", "No events match", "Try another search, category or date.")}</div>`;
  }

  /* ---------- tabs + header search ---------- */
  $("#when-tabs").addEventListener("click", (ev) => {
    const tab = ev.target.closest("button[data-when]");
    if (!tab) return;
    when = tab.dataset.when;
    $$("#when-tabs button").forEach((b) => { b.classList.toggle("active", b === tab); b.setAttribute("aria-selected", b === tab); });
    render();
  });
  searchBoxes.forEach((box) => {
    box.addEventListener("input", () => { searchBoxes.forEach((b) => b !== box && (b.value = box.value)); render(); });
    box.form.addEventListener("submit", (ev) => { ev.preventDefault(); render(); $("#events").scrollIntoView({ behavior: "smooth" }); });
  });

  drawCategories();
  render();
  if (UI.param("q")) $("#events").scrollIntoView();
});
