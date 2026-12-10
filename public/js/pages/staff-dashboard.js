/* ==========================================================================
   staff-dashboard.js — views/organizer/dashboard.html
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $, esc } = UI;
  const me = await App.init({ area: "staff", page: "dashboard" });
  const isAdviser = me.role === "adviser";
  const d = await api.get("/api/org/dashboard");
  const c = d.counts;

  $("#hello").textContent = `Welcome, ${me.fullName.replace(/^(Prof\.|Dr\.)\s*/, "").split(" ")[0]}!`;
  $("#org-line").innerHTML = `<b class="text-ash-700">${esc(me.organization.name)}</b> · ${esc(me.position || "")} (${isAdviser ? "Adviser" : "Officer"})`;
  if (UI.param("welcome")) UI.toast(isAdviser ? "Welcome! You'll review your organization's events here." : "Welcome! Start by creating your first event.");

  $("#actions").innerHTML = isAdviser
    ? `<a class="btn btn-primary" href="/organizer/approvals">${Icon.shield} Review approvals${c.pending ? ` (${c.pending})` : ""}</a>`
    : `<a class="btn" href="/organizer/checkin">${Icon.scan} Open scanner</a>
       <a class="btn btn-primary" href="/organizer/events?new=1">${Icon.plus} Create event</a>`;

  /* ---------- adviser: invitation codes ---------- */
  if (isAdviser) {
    api.get("/api/org/invites").then((inv) => {
      $("#invites-org").textContent = inv.organization;
      $("#invite-officer").value = inv.officer;
      $("#invite-adviser").value = inv.adviser;
      $("#invites-card").classList.remove("hidden");
      document.querySelectorAll("[data-copy]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          const input = document.getElementById(btn.dataset.copy);
          try { await navigator.clipboard.writeText(input.value); UI.toast("Code copied"); }
          catch { input.select(); UI.toast("Press Ctrl+C to copy"); }
        }));
    }).catch(() => { /* the card simply stays hidden */ });
  }

  /* ---------- today's event banner ---------- */
  if (d.today) {
    const t = d.today, s = t.stats;
    $("#today").classList.remove("hidden");
    $("#today").innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-5 rounded-xl border-l-[5px] border-sun bg-gradient-to-r from-brand-950 to-brand-900 px-6 py-5 text-white">
        <div>
          <div class="text-xs font-semibold uppercase tracking-widest text-sun">Happening today</div>
          <h2 class="mt-0.5 text-xl font-bold">${esc(t.title)}</h2>
          <div class="text-sm text-brand-100">${UI.time(t.startTime)} – ${UI.time(t.endTime)} · ${esc(t.venue)}</div>
        </div>
        <div class="flex flex-wrap items-center gap-5">
          <div class="w-56">
            <div class="mb-1.5 text-sm text-brand-100"><b class="text-white">${s.present}</b> of ${s.registered} checked in (${s.rate}%)</div>
            <div class="bar sun bg-white/20"><span style="width:${s.rate}%"></span></div>
          </div>
          ${isAdviser
            ? `<a class="btn btn-accent" href="/organizer/reports?event=${t.id}">${Icon.chart} Live report</a>`
            : `<a class="btn btn-accent" href="/organizer/checkin?event=${t.id}">${Icon.scan} Start check-in</a>`}
        </div>
      </div>`;
  }

  /* ---------- numbers ---------- */
  $("#stats").innerHTML =
    UI.statCard("calendar", "Approved events", c.approved, `${c.upcoming} upcoming or today`) +
    (isAdviser
      ? UI.statCard("shield", "Waiting for you", c.pending, "events to review", c.pending ? "yellow" : "")
      : UI.statCard("users", "Registrations", c.registrations, "across approved events")) +
    UI.statCard("checkCircle", "Checked in", c.checkedIn, "via QR scan or manual", "green") +
    UI.statCard("chart", "Avg. attendance", c.avgAttendance === null ? "—" : c.avgAttendance + "%", `from ${c.endedEvents} past event(s)`, "yellow");

  /* ---------- upcoming list ---------- */
  $("#upcoming").innerHTML = d.upcoming.length
    ? d.upcoming.map((e) => `
        <li class="flex items-center gap-3 border-b border-ash-200 px-5 py-3 last:border-b-0">
          ${UI.dateChip(e.date)}
          <div class="min-w-0 flex-1">
            <div class="truncate font-semibold">${esc(e.title)}</div>
            <div class="truncate text-sm text-ash-500">${esc(e.venue)} · ${e.stats.registered}/${e.capacity} registered</div>
          </div>
          ${UI.timeBadge(e.timeStatus)}
          <a class="btn btn-sm" href="/organizer/reports?event=${e.id}">Report</a>
        </li>`).join("")
    : `<li>${UI.empty("calendar", "No upcoming approved events", isAdviser ? "" : `<a href="/organizer/events?new=1">Create an event</a> and send it for approval.`)}</li>`;

  /* ---------- needs attention ---------- */
  // Adviser: events to approve. Officer: events waiting / sent back.
  const attention = isAdviser ? d.pending : [];
  if (!isAdviser) {
    const { events } = await api.get("/api/org/events");
    attention.push(...events.filter((e) => e.status !== "approved" && e.timeStatus !== "ended"));
  }
  $("#attention-title").textContent = isAdviser ? "Waiting for your approval" : "Not yet approved";
  $("#attention").innerHTML = attention.length
    ? attention.map((e) => `
        <li class="border-b border-ash-200 px-5 py-3 last:border-b-0">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="truncate font-semibold">${esc(e.title)}</div>
              <div class="text-sm text-ash-500">${UI.date(e.date)} · by ${esc(e.createdBy || "officer")}</div>
            </div>
            ${UI.statusBadge(e.status)}
          </div>
          ${e.status === "rejected" && e.reviewNote ? `<div class="notice notice-warn mt-2 text-xs"><b>Adviser:</b> ${esc(e.reviewNote)}</div>` : ""}
        </li>`).join("") +
      `<li class="px-5 py-3"><a class="btn btn-sm w-full" href="/organizer/${isAdviser ? "approvals" : "events"}">${isAdviser ? "Review now" : "Open events"}</a></li>`
    : `<li class="px-5 py-4 text-sm text-ash-500">${Icon.with("checkCircle", "mr-1 inline size-4 text-brand-ink")} All caught up.</li>`;

  /* ---------- recent check-ins ---------- */
  $("#recent").innerHTML = d.recentCheckIns.length
    ? d.recentCheckIns.map((r) => `
        <li class="flex items-center gap-3 border-b border-ash-200 px-5 py-2.5 last:border-b-0">
          <div class="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-ink">${esc(UI.initials(r.student.fullName))}</div>
          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-semibold">${esc(r.student.fullName)}</div>
            <div class="truncate text-xs text-ash-500">${esc(r.eventTitle || "")}</div>
          </div>
          <span class="text-xs text-ash-500">${UI.dateTime(r.checkedInAt)}</span>
        </li>`).join("")
    : `<li class="px-5 py-4 text-sm text-ash-500">No check-ins yet.</li>`;
});
