/* ==========================================================================
   staff-students.js — views/organizer/students.html
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $, $$, esc } = UI;
  const me = await App.init({ area: "staff", page: "students" });
  const { students } = await api.get("/api/org/students");
  let tab = "all";

  $("#org-line").innerHTML = `Attendance record of every student across <b class="text-ash-700">${esc(me.organization.name)}</b> events.`;

  const finished = students.filter((s) => s.rate !== null);
  const avg = finished.length ? Math.round(finished.reduce((n, s) => n + s.rate, 0) / finished.length) : null;
  $("#stats").innerHTML =
    UI.statCard("users", "Students", students.length, "registered at least once") +
    UI.statCard("checkCircle", "Perfect attendance", finished.filter((s) => s.rate === 100).length, "never missed an event", "green") +
    UI.statCard("userX", "With no-shows", students.filter((s) => s.noShows > 0).length, "missed 1+ event", "red") +
    UI.statCard("chart", "Avg. attendance", avg === null ? "—" : avg + "%", "of finished events", "yellow");

  function rows() {
    const q = $("#search").value.trim().toLowerCase();
    const by = {
      name: (a, b) => a.fullName.localeCompare(b.fullName),
      attended: (a, b) => b.attended - a.attended || a.fullName.localeCompare(b.fullName),
      noshows: (a, b) => b.noShows - a.noShows || a.fullName.localeCompare(b.fullName),
      rate: (a, b) => (a.rate ?? 101) - (b.rate ?? 101),
    }[$("#sort").value];
    return students
      .filter((s) => tab === "all" || (tab === "perfect" ? s.rate === 100 : s.noShows > 0))
      .filter((s) => !q || `${s.fullName} ${s.studentNo} ${s.email}`.toLowerCase().includes(q))
      .sort(by);
  }

  function render() {
    const list = rows();
    $("#rows").innerHTML = list.length ? list.map((s) => `
      <tr>
        <td><b>${esc(s.fullName)}</b><div class="text-xs text-ash-500">${esc(s.email)}</div></td>
        <td class="whitespace-nowrap font-mono">${esc(s.studentNo)}</td>
        <td>${esc(UI.courseName(s))} – ${s.yearLevel}</td>
        <td class="text-center">${s.registered}</td>
        <td class="text-center font-bold">${s.attended}</td>
        <td class="text-center">${s.noShows ? `<span class="badge badge-red">${s.noShows}</span>` : `<span class="text-ash-400">0</span>`}</td>
        <td class="min-w-36">${s.rate === null
          ? `<span class="text-xs text-ash-500">No finished events${s.upcoming ? ` · ${s.upcoming} upcoming` : ""}</span>`
          : `<div class="flex items-center gap-2"><div class="bar green flex-1"><span style="width:${s.rate}%"></span></div><b class="text-xs">${s.rate}%</b></div>`}</td>
        <td class="whitespace-nowrap text-xs">${s.lastSeen ? UI.dateTime(s.lastSeen) : `<span class="text-ash-400">—</span>`}</td>
      </tr>`).join("")
      : `<tr><td colspan="8">${UI.empty("users", "No students here", "Students appear once they register for your approved events.")}</td></tr>`;
  }

  $("#tabs").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    tab = b.dataset.tab;
    $$("#tabs button").forEach((x) => x.classList.toggle("active", x === b));
    render();
  });
  $("#search").addEventListener("input", render);
  $("#sort").addEventListener("change", render);

  $("#btn-csv").addEventListener("click", () => {
    UI.downloadCSV(`students-${me.organization.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.csv`, [
      ["Name", "Student ID", "Email", "Course", "Year", "Registered", "Attended", "No-shows", "Attendance %", "Last check-in"],
      ...rows().map((s) => [s.fullName, s.studentNo, s.email, UI.courseName(s), s.yearLevel, s.registered, s.attended, s.noShows,
        s.rate ?? "", s.lastSeen ? new Date(s.lastSeen).toLocaleString() : ""]),
    ]);
  });

  render();
});
