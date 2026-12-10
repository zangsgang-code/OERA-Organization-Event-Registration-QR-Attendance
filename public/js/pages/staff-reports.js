/* ==========================================================================
   staff-reports.js — views/organizer/reports.html
   Advisers: read-only.  Officers: can also mark present / undo.
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $, $$, esc } = UI;
  const me = await App.init({ area: "staff", page: "reports" });
  const canEdit = me.role === "officer";
  if (!canEdit) $("#th-action").remove();

  const { events } = await api.get("/api/org/events?status=approved");
  const select = $("#event-select");
  let report = null, tab = "all";

  if (!events.length) {
    $("#subtitle").innerHTML = "No approved events yet.";
    select.innerHTML = `<option value="">No approved events</option>`;
    return;
  }
  // Newest first
  const ordered = [...events].sort((a, b) => b.date.localeCompare(a.date));
  select.innerHTML = ordered.map((e) =>
    `<option value="${e.id}" data-title="${esc(e.title)}" data-sub="${UI.date(e.date)}">${esc(e.title)} — ${UI.date(e.date)}</option>`).join("");
  const wanted = ordered.find((e) => String(e.id) === UI.param("event"))
    || ordered.find((e) => e.timeStatus === "today")
    || ordered.find((e) => e.timeStatus === "ended") || ordered[0];
  select.value = wanted.id;

  select.addEventListener("change", () => {
    history.replaceState(null, "", `?event=${select.value}`);
    load();
  });

  async function load() {
    report = await api.get(`/api/org/events/${select.value}/report`);
    render();
  }

  /* ---------------------------------------------------- render */
  function render() {
    const { event: e, attendees } = report;
    const s = e.stats;
    const ended = e.timeStatus === "ended";
    // Before the event ends, absent students are "not yet arrived", not "no-show"
    const absentWord = ended ? "No-show" : "Not yet arrived";

    $("#subtitle").innerHTML = `${esc(e.title)} · ${UI.date(e.date)} ${UI.timeBadge(e.timeStatus)}`;
    $("#stats").innerHTML =
      UI.statCard("users", "Registered", s.registered, `capacity ${e.capacity}`) +
      UI.statCard("checkCircle", "Present", s.present, "checked in", "green") +
      UI.statCard("userX", absentWord, s.absent, ended ? "registered but absent" : "event not finished", "red") +
      UI.statCard("chart", "Attendance rate", s.rate + "%", "present ÷ registered", "yellow");

    // Donut chart made with a CSS conic-gradient
    $("#donut").style.background = `conic-gradient(var(--color-brand) ${s.rate}%, var(--color-ash-200) 0)`;
    $("#donut-label").textContent = s.rate + "%";
    const manual = attendees.filter((a) => a.checkInMethod === "manual").length;
    $("#legend").innerHTML = `
      <div class="flex items-center gap-2"><span class="size-2.5 rounded-sm bg-brand"></span>Present<b class="ml-auto">${s.present}</b></div>
      <div class="flex items-center gap-2"><span class="size-2.5 rounded-sm bg-ash-200"></span>${absentWord}<b class="ml-auto">${s.absent}</b></div>
      <div class="pt-1 text-xs text-ash-500">${s.present - manual} by QR scan · ${manual} manual</div>`;

    renderArrivals(attendees);

    $("#c-all").textContent = s.registered;
    $("#c-present").textContent = s.present;
    $("#c-absent").textContent = s.absent;
    $("#absent-word").textContent = absentWord;
    renderTable(absentWord, ended);
  }

  function filtered() {
    const q = $("#search").value.trim().toLowerCase();
    return report.attendees
      .filter((a) => tab === "all" || (tab === "present" ? a.checkedInAt : !a.checkedInAt))
      .filter((a) => !q || `${a.student.fullName} ${a.student.studentNo} ${a.student.email}`.toLowerCase().includes(q));
  }

  function renderTable(absentWord, ended) {
    const rows = filtered();
    if (!rows.length) {
      $("#rows").innerHTML = `<tr><td colspan="7">${UI.empty("users", "No students here", "Nothing matches this filter.")}</td></tr>`;
      return;
    }
    $("#rows").innerHTML = rows.map((a, i) => `
      <tr>
        <td class="text-ash-500">${i + 1}</td>
        <td><b>${esc(a.student.fullName)}</b><div class="text-xs text-ash-500">${esc(a.student.email)}</div></td>
        <td class="whitespace-nowrap font-mono">${esc(a.student.studentNo)}</td>
        <td>${esc(UI.courseName(a.student))} – ${a.student.yearLevel}</td>
        <td>${a.checkedInAt ? `<span class="badge badge-green">Present</span>`
              : `<span class="badge ${ended ? "badge-red" : "badge-grey"}">${absentWord}</span>`}</td>
        <td class="whitespace-nowrap">${a.checkedInAt
              ? `${UI.clock(a.checkedInAt)}<div class="text-xs text-ash-500">${a.checkInMethod === "manual" ? "Manual" : "QR scan"}</div>`
              : `<span class="text-ash-400">—</span>`}</td>
        ${canEdit ? `<td class="no-print text-right">${a.checkedInAt
              ? `<button class="btn btn-sm" data-undo="${a.id}">${Icon.undo} Undo</button>`
              : `<button class="btn btn-sm" data-manual="${a.id}">${Icon.check} Mark present</button>`}</td>` : ""}
      </tr>`).join("");
  }

  // Group check-in times into 15-minute slots (wider if the range is long)
  function renderArrivals(attendees) {
    const times = attendees.filter((a) => a.checkedInAt).map((a) => new Date(a.checkedInAt).getTime()).sort((a, b) => a - b);
    const box = $("#arrivals");
    if (!times.length) { box.innerHTML = `<div class="w-full self-center text-center text-sm text-ash-500">No check-ins yet.</div>`; return; }

    let step = 15 * 60000;
    while ((times.at(-1) - Math.floor(times[0] / step) * step) / step >= 10) step *= 2;
    const first = Math.floor(times[0] / step) * step;
    const counts = new Array(Math.floor((times.at(-1) - first) / step) + 1).fill(0);
    times.forEach((t) => counts[Math.floor((t - first) / step)]++);
    const max = Math.max(...counts);

    box.innerHTML = counts.map((c, i) => `
      <div class="group flex h-full flex-1 flex-col items-center justify-end gap-1" title="${c} check-in(s)">
        <b class="text-xs text-ash-700">${c || ""}</b>
        <span class="block w-full rounded-t bg-ash-600 group-hover:bg-sun" style="height:${(c / max) * 75}%; min-height: 2px"></span>
        <small class="whitespace-nowrap text-[10px] text-ash-500">${UI.clock(new Date(first + i * step).toISOString())}</small>
      </div>`).join("");
  }

  /* ---------------------------------------------------- interactions */
  $("#tabs").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    tab = b.dataset.tab;
    $$("#tabs button").forEach((x) => x.classList.toggle("active", x === b));
    render();
  });
  $("#search").addEventListener("input", render);

  $("#rows").addEventListener("click", async (ev) => {
    const manual = ev.target.closest("[data-manual]"), undo = ev.target.closest("[data-undo]");
    try {
      if (manual) { await api.post(`/api/org/registrations/${manual.dataset.manual}/manual`); UI.toast("Marked present"); }
      if (undo) {
        if (!confirm("Undo this check-in?")) return;
        await api.post(`/api/org/registrations/${undo.dataset.undo}/undo`); UI.toast("Check-in removed");
      }
      if (manual || undo) load();
    } catch (err) { UI.toast(err.message, "error"); }
  });

  $("#btn-csv").addEventListener("click", () => {
    const e = report.event;
    // Whole list: the server builds the file (GET /api/org/events/:id/report.csv)
    if (tab === "all") return void (location.href = `/api/org/events/${e.id}/report.csv`);
    const word = e.timeStatus === "ended" ? "No-show" : "Not yet arrived";
    const rows = filtered().map((a) => [
      a.student.fullName, a.student.studentNo, a.student.email, UI.courseName(a.student), a.student.yearLevel,
      a.checkedInAt ? "Present" : word, a.checkedInAt ? new Date(a.checkedInAt).toLocaleString() : "",
      a.checkInMethod || "", a.code,
    ]);
    UI.downloadCSV(`attendance-${e.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${tab}.csv`,
      [["Name", "Student ID", "Email", "Course", "Year", "Status", "Check-in time", "Method", "Ticket code"], ...rows]);
  });
  $("#btn-print").addEventListener("click", () => window.print());

  load();
});
