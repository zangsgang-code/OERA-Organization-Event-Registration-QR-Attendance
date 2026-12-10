/* ==========================================================================
   staff-events.js — views/organizer/events.html
   Officers: create, edit, delete, copy link.  Advisers: view (+ review link).
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $, $$, esc } = UI;
  const me = await App.init({ area: "staff", page: "events" });
  const isOfficer = me.role === "officer";
  let events = [];
  let tab = "all";
  let editing = null;

  $("#org-line").innerHTML = isOfficer
    ? `Events of <b class="text-ash-700">${esc(me.organization.name)}</b>. New events go to your adviser for approval.`
    : `Events of <b class="text-ash-700">${esc(me.organization.name)}</b>. Review waiting events on the <a href="/organizer/approvals">Approvals</a> page.`;
  if (isOfficer) $("#btn-create").classList.remove("hidden");

  async function load() {
    ({ events } = await api.get("/api/org/events"));
    render();
  }

  /* ---------------------------------------------------- cards */
  function inTab(e) {
    if (tab === "past") return e.timeStatus === "ended";
    if (tab === "all") return true;
    return e.status === tab && e.timeStatus !== "ended";
  }

  function render() {
    const q = $("#search").value.trim().toLowerCase();
    const list = events.filter(inTab).filter((e) => !q || `${e.title} ${e.venue}`.toLowerCase().includes(q));
    if (tab !== "past") list.sort((a, b) => (a.timeStatus === "ended") - (b.timeStatus === "ended"));

    if (!list.length) {
      $("#grid").innerHTML = `<div class="card md:col-span-2 xl:col-span-3">${UI.empty("calendar", "No events here", isOfficer ? "Create an event to get started." : "")}</div>`;
      return;
    }
    $("#grid").innerHTML = list.map(card).join("");
  }

  function card(e) {
    const s = e.stats, ended = e.timeStatus === "ended", approved = e.status === "approved";
    const progress = approved && e.timeStatus !== "upcoming"
      ? `<div class="mb-1.5 flex justify-between text-sm text-ash-500"><span>Attendance</span><span><b class="text-ash-950">${s.present}</b> / ${s.registered} (${s.rate}%)</span></div>
         <div class="bar green"><span style="width:${s.rate}%"></span></div>`
      : `<div class="mb-1.5 flex justify-between text-sm text-ash-500"><span>Registered</span><span><b class="text-ash-950">${s.registered}</b> / ${e.capacity}</span></div>
         <div class="bar"><span style="width:${Math.min(100, (s.registered / e.capacity) * 100)}%"></span></div>`;

    const note = e.status === "rejected" && e.reviewNote
      ? `<div class="notice notice-warn mx-5 mb-4 text-xs"><b>${esc(e.reviewedBy || "Adviser")}:</b> ${esc(e.reviewNote)}</div>`
      : e.status === "pending" ? `<div class="mx-5 mb-4 text-xs text-ash-500">Students can't see this event until the adviser approves it.</div>` : "";

    const btn = (cls, attrs, html, title = "") => `<button class="btn btn-sm ${cls}" ${attrs} title="${title}">${html}</button>`;
    let actions = "";
    if (isOfficer) {
      actions += approved ? `<a class="btn btn-sm" href="/organizer/checkin?event=${e.id}">Check-in</a>` : "";
      actions += approved ? `<a class="btn btn-sm" href="/organizer/reports?event=${e.id}">Report</a>` : "";
      actions += `<span class="flex-1"></span>`;
      if (approved && !ended) actions += btn("btn-icon", `data-act="copy" data-id="${e.id}"`, Icon.link, "Copy student registration link");
      if (approved && !ended) actions += `<a class="btn btn-sm btn-icon" href="/api/events/${e.id}/poster-qr.png?size=600&download=1" title="Download QR code for posters" aria-label="Download QR code for posters">${Icon.qr}</a>`;
      if (!ended) actions += btn("btn-icon", `data-act="edit" data-id="${e.id}"`, Icon.edit, e.status === "rejected" ? "Edit & resubmit" : "Edit");
      if (!s.present) actions += btn("btn-icon btn-danger", `data-act="delete" data-id="${e.id}"`, Icon.trash, "Delete");
    } else {
      actions += e.status === "pending" ? `<a class="btn btn-sm btn-primary" href="/organizer/approvals">${Icon.shield} Review</a>` : "";
      actions += approved ? `<a class="btn btn-sm" href="/organizer/reports?event=${e.id}">Report</a>` : "";
      actions += `<span class="flex-1"></span><a class="btn btn-sm" href="/events/${e.id}" target="_blank">Preview</a>`;
    }

    return `
      <article class="card flex flex-col overflow-hidden transition hover:border-sun ${ended ? "opacity-80" : ""}">
        <div class="flex gap-3.5 p-5 pb-4">
          ${UI.dateChip(e.date)}
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">${UI.statusBadge(e.status)}${approved ? UI.timeBadge(e.timeStatus) : ""}${UI.courseBadge(e)}<span class="badge badge-blue">${Icon.with(UI.category(e.category).icon, "size-3")}${esc(UI.category(e.category).name)}</span></div>
            <h3 class="mb-2 mt-1.5 font-semibold">${esc(e.title)}</h3>
            <div class="flex items-center gap-1.5 text-sm text-ash-500">${Icon.with("clock", "size-4")}${UI.time(e.startTime)} – ${UI.time(e.endTime)}</div>
            <div class="flex items-center gap-1.5 text-sm text-ash-500">${Icon.with("pin", "size-4")}${esc(e.venue)}</div>
          </div>
        </div>
        <div class="px-5 pb-4">${progress}</div>
        ${note}
        <div class="mt-auto flex items-center gap-1.5 border-t border-ash-200 bg-ash-50 px-3 py-3">${actions}</div>
      </article>`;
  }

  /* ---------------------------------------------------- card buttons */
  $("#grid").addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-act]");
    if (!b) return;
    const e = events.find((x) => String(x.id) === b.dataset.id);
    if (b.dataset.act === "copy") UI.copy(`${location.origin}/events/${e.id}`);
    if (b.dataset.act === "edit") openModal(e);
    if (b.dataset.act === "delete") {
      if (!confirm(`Delete "${e.title}"?${e.stats.registered ? `\n${e.stats.registered} student registration(s) will be removed.` : ""}`)) return;
      try { await api.del(`/api/org/events/${e.id}`); UI.toast("Event deleted"); load(); }
      catch (err) { UI.toast(err.message, "error"); }
    }
  });

  $("#tabs").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    tab = b.dataset.tab;
    $$("#tabs button").forEach((x) => x.classList.toggle("active", x === b));
    render();
  });
  $("#search").addEventListener("input", render);

  /* ---------------------------------------------------- create / edit modal */
  const modal = $("#event-modal"), form = $("#event-form");

  /* ---- "Who can register?" ---- */
  const chip = "chip relative inline-flex items-center gap-1.5 has-[:checked]:border-brand has-[:checked]:bg-brand has-[:checked]:text-white has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-brand/40";
  $("#course-chips").innerHTML = Courses.GROUPS.map((g) => `
    <div>
      <div class="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ash-400">${esc(g.name)}</div>
      <div class="flex flex-wrap gap-2">${g.courses.map(([code, name]) => `
        <label class="${chip}" title="${esc(code === "Other" ? "Students who picked Other at sign-up" : name)}">
          <input type="checkbox" name="courses" value="${code}" class="sr-only" />${code === "Other" ? "Other (not listed)" : code}</label>`).join("")}
      </div>
    </div>`).join("");
  const coursePicker = $("#course-picker");
  const showPicker = () => coursePicker.classList.toggle("hidden", form.elements.audience.value !== "courses");
  $$("[name=audience]", form).forEach((r) => r.addEventListener("change", showPicker));

  function setAudience(courses = []) {
    form.elements.audience.value = courses.length ? "courses" : "all";
    $$("[name=courses]", form).forEach((box) => (box.checked = courses.includes(box.value)));
    showPicker();
  }

  /* ---- public-holiday check (our server asks the Nager.Date API) ---- */
  const holidayHint = $("#holiday-hint");
  let holidayAsk = 0;
  async function checkHoliday() {
    const date = $("#date").value;
    const ask = ++holidayAsk; // ignore answers to older questions
    holidayHint.className = "hint";
    if (!date) return (holidayHint.textContent = "");
    holidayHint.textContent = "Checking public holidays…";
    try {
      const { holiday } = await api.get(`/api/org/holidays?date=${encodeURIComponent(date)}`);
      if (ask !== holidayAsk) return;
      if (holiday) {
        holidayHint.className = "hint font-semibold text-yellow-800";
        holidayHint.textContent = `⚠ ${UI.date(date)} is a public holiday: ${holiday.name}. Many students may be away.`;
      } else {
        holidayHint.textContent = "Not a public holiday in the Philippines.";
      }
    } catch (err) {
      if (ask !== holidayAsk) return;
      holidayHint.textContent = err.status === 503 ? err.message : "";
    }
  }
  $("#date").addEventListener("change", checkHoliday);

  function openModal(e = null) {
    editing = e;
    form.reset();
    UI.clearErrors(form);
    $("#modal-title").textContent = e ? "Edit event" : "Create event";
    $("#modal-submit").textContent = !e ? "Send for approval" : e.status === "rejected" ? "Save & resubmit" : "Save changes";
    $("#modal-note").innerHTML = !e
      ? `${Icon.with("shield", "mr-1 inline size-4")} New events are sent to your adviser. Students see them once approved.`
      : e.status === "rejected"
        ? `${Icon.with("alert", "mr-1 inline size-4")} <b>Adviser's note:</b> ${esc(e.reviewNote || "")}<br>Saving sends it back for approval.`
        : `Organization: <b>${esc(me.organization.name)}</b>`;
    const min = UI.todayISO();
    $("#date").min = min;
    if (e) {
      for (const k of ["title", "date", "capacity", "startTime", "endTime", "venue", "description", "category"]) form.elements[k].value = e[k];
      setAudience(e.allowedCourses);
    } else {
      $("#date").value = UI.todayISO(7); // default: one week from today
      $("#category").value = "academic";
      setAudience([]);
    }
    $("#category").dispatchEvent(new Event("change")); // refresh the themed dropdown
    modal.showModal();
    checkHoliday();
    $("#title").focus();
  }

  $("#btn-create").addEventListener("click", () => openModal());
  $$("[data-close]", modal).forEach((b) => b.addEventListener("click", () => modal.close()));

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const body = UI.formData(form);
    body.capacity = Number(body.capacity);
    // FormData keeps only one value per name, so collect every ticked course
    body.courses = $$("[name=courses]:checked", form).map((box) => box.value);
    try {
      await UI.busy($("#modal-submit"), () =>
        editing ? api.put(`/api/org/events/${editing.id}`, body) : api.post("/api/org/events", body));
      modal.close();
      UI.toast(!editing ? "Event sent to your adviser for approval" : editing.status === "rejected" ? "Changes saved and resubmitted" : "Event updated");
      load();
    } catch (err) {
      UI.showErrors(form, err);
    }
  });

  if (UI.param("new") && isOfficer) openModal();
  load();
});
