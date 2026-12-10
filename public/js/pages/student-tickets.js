/* ==========================================================================
   student-tickets.js — views/student/my-tickets.html
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $, $$, esc } = UI;
  const me = await App.init({ area: "student", page: "tickets" });
  const student = { fullName: me.fullName, studentNo: me.studentNo, course: UI.courseName(me), yearLevel: me.yearLevel };

  const { tickets, summary } = await api.get("/api/tickets/mine");
  let tab = "upcoming";

  $("#hello").textContent = `Hi, ${me.fullName.split(" ")[0]}!`;
  $("#who").textContent = `${me.fullName} · ${me.studentNo} · ${UI.courseName(me)} ${UI.yearLabel(me.yearLevel)}`;

  $("#summary").innerHTML =
    UI.statCard("ticket", "Registered", summary.registered, "events in total") +
    UI.statCard("calendar", "Upcoming", summary.upcoming, "tickets to use") +
    UI.statCard("checkCircle", "Attended", summary.attended, "checked in", "green") +
    UI.statCard("chart", "Attendance rate", summary.rate === null ? "—" : summary.rate + "%", `${summary.missed} missed`, "yellow");

  // Upcoming = not used yet and the event hasn't ended
  const isHistory = (t) => !!t.checkedInAt || t.event.timeStatus === "ended";
  $("#c-up").textContent = tickets.filter((t) => !isHistory(t)).length;
  $("#c-hist").textContent = tickets.filter(isHistory).length;

  function render() {
    const list = tickets.filter((t) => (tab === "upcoming" ? !isHistory(t) : isHistory(t)));
    if (tab === "history") list.reverse();

    if (!list.length) {
      $("#list").innerHTML = tab === "upcoming"
        ? UI.empty("ticket", "No upcoming tickets", `<a href="/">Find an event</a> to register for.`)
        : UI.empty("ticket", "No history yet", "Events you attend or miss will show here.");
      return;
    }

    $("#list").innerHTML = list.map((t) => {
      const e = t.event, past = isHistory(t);
      const badge = t.checkedInAt
        ? `<span class="badge badge-green">${Icon.with("check", "size-3")}Attended · ${UI.clock(t.checkedInAt)}</span>`
        : e.timeStatus === "ended" ? `<span class="badge badge-red">Missed</span>` : UI.timeBadge(e.timeStatus);
      return `
        <div class="flex flex-wrap items-center gap-4 border-b border-ash-200 px-5 py-4 last:border-b-0 hover:bg-sun-soft/50 ${past ? "opacity-80" : ""}">
          <img src="${Ticket.qrUrl(t.id, 160)}" alt="" class="size-16 rounded-lg border border-ash-200 bg-white p-1 ${past ? "opacity-50 grayscale" : ""}" />
          <div class="min-w-0 flex-1">
            <div class="text-xs font-semibold text-brand-ink">${esc(e.organization.name)}</div>
            <div class="font-semibold">${esc(e.title)}</div>
            <div class="text-sm text-ash-500">${UI.date(e.date)} · ${UI.time(e.startTime)} · ${esc(e.venue)}</div>
            <div class="mt-1.5 flex flex-wrap items-center gap-2">${badge}<span class="font-mono text-xs text-ash-500">${esc(t.code)}</span></div>
          </div>
          <div class="flex gap-2">
            <button class="btn btn-sm ${past ? "" : "btn-primary"}" data-show="${t.id}">${Icon.qr} Show QR</button>
            <button class="btn btn-sm btn-icon" data-dl="${t.id}" title="Download ticket">${Icon.download}</button>
          </div>
        </div>`;
    }).join("");
  }

  $("#tabs").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    tab = b.dataset.tab;
    $$("#tabs button").forEach((x) => x.classList.toggle("active", x === b));
    render();
  });

  /* ---------- ticket pop-up + download ---------- */
  const modal = $("#ticket-modal");
  let current = null;
  $("#list").addEventListener("click", (ev) => {
    const show = ev.target.closest("[data-show]"), dl = ev.target.closest("[data-dl]");
    const find = (id) => tickets.find((t) => String(t.id) === id);
    if (dl) { const t = find(dl.dataset.dl); Ticket.download(t, t.event, student); }
    if (show) {
      current = find(show.dataset.show);
      $("#modal-ticket").innerHTML = Ticket.card(current, current.event, student);
      modal.showModal();
    }
  });
  $("#modal-close").addEventListener("click", () => modal.close());
  $("#modal-download").addEventListener("click", () => Ticket.download(current, current.event, student));

  render();
});
