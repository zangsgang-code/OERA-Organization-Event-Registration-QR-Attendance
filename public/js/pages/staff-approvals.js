/* ==========================================================================
   staff-approvals.js — views/organizer/approvals.html (advisers only)
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $, esc } = UI;
  await App.init({ area: "staff", page: "approvals" });
  let events = [];
  let rejecting = null;

  async function load() {
    ({ events } = await api.get("/api/org/events"));
    render();
    App.staffSidebar("approvals"); // refresh the pending counter
  }

  function render() {
    const pending = events.filter((e) => e.status === "pending");
    $("#count").textContent = `(${pending.length})`;

    $("#pending").innerHTML = pending.length ? pending.map((e) => `
      <article class="card overflow-hidden">
        <div class="flex gap-4 p-5">
          ${UI.dateChip(e.date)}
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <h3 class="text-lg font-semibold">${esc(e.title)}</h3>
              ${UI.statusBadge(e.status)}
            </div>
            <div class="mt-1 grid gap-x-6 gap-y-1 text-sm text-ash-600 sm:grid-cols-2">
              <div class="flex items-center gap-1.5">${Icon.with("calendar", "size-4")}${UI.date(e.date)}</div>
              <div class="flex items-center gap-1.5">${Icon.with("clock", "size-4")}${UI.time(e.startTime)} – ${UI.time(e.endTime)}</div>
              <div class="flex items-center gap-1.5">${Icon.with("pin", "size-4")}${esc(e.venue)}</div>
              <div class="flex items-center gap-1.5">${Icon.with("users", "size-4")}Capacity ${e.capacity}</div>
              <div class="flex items-center gap-1.5 sm:col-span-2">${Icon.with("lock", "size-4")}Open to:
                ${UI.isExclusive(e) ? `<b>${esc(UI.courseList(e))} students only</b>` : "all courses"}</div>
            </div>
            ${e.description ? `<p class="mt-3 whitespace-pre-line text-sm text-ash-700">${esc(e.description)}</p>` : ""}
            <div class="mt-3 text-xs text-ash-500">Submitted by ${esc(e.createdBy || "an officer")} · ${UI.dateTime(e.updatedAt)}</div>
          </div>
        </div>
        <div class="flex flex-wrap justify-end gap-2 border-t border-ash-200 bg-ash-50 px-5 py-3">
          <a class="btn btn-sm" href="/events/${e.id}" target="_blank">${Icon.external} Preview</a>
          <button class="btn btn-sm btn-danger" data-reject="${e.id}">${Icon.x} Request changes</button>
          <button class="btn btn-sm btn-primary" data-approve="${e.id}">${Icon.check} Approve</button>
        </div>
      </article>`).join("")
      : `<div class="card">${UI.empty("inbox", "Nothing to review", "New events from your officers will appear here.")}</div>`;

    const reviewed = events
      .filter((e) => e.status !== "pending" && e.reviewedAt)
      .sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))
      .slice(0, 10);
    $("#history").innerHTML = reviewed.length ? reviewed.map((e) => `
      <li class="flex flex-wrap items-center gap-3 border-b border-ash-200 px-5 py-3 last:border-b-0">
        <div class="min-w-0 flex-1">
          <div class="truncate font-semibold">${esc(e.title)}</div>
          <div class="text-sm text-ash-500">${UI.date(e.date)} · reviewed ${UI.dateTime(e.reviewedAt)}${e.reviewedBy ? ` by ${esc(e.reviewedBy)}` : ""}</div>
          ${e.status === "rejected" && e.reviewNote ? `<div class="mt-1 text-xs text-ash-600">“${esc(e.reviewNote)}”</div>` : ""}
        </div>
        ${UI.statusBadge(e.status)}
      </li>`).join("")
      : `<li class="px-5 py-4 text-sm text-ash-500">No reviews yet.</li>`;
  }

  /* ---------- approve ---------- */
  $("#pending").addEventListener("click", async (ev) => {
    const approve = ev.target.closest("[data-approve]");
    const reject = ev.target.closest("[data-reject]");
    if (approve) {
      const e = events.find((x) => String(x.id) === approve.dataset.approve);
      if (!confirm(`Approve "${e.title}"?\nStudents will be able to see it and register.`)) return;
      try {
        await api.post(`/api/org/events/${e.id}/review`, { decision: "approve" });
        UI.toast("Event approved — registration is now open");
        load();
      } catch (err) { UI.toast(err.message, "error"); }
    }
    if (reject) {
      rejecting = events.find((x) => String(x.id) === reject.dataset.reject);
      $("#reject-form").reset();
      UI.clearErrors($("#reject-form"));
      $("#reject-modal").showModal();
      $("#note").focus();
    }
  });

  /* ---------- reject with a reason ---------- */
  $("#reject-cancel").addEventListener("click", () => $("#reject-modal").close());
  $("#reject-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try {
      await api.post(`/api/org/events/${rejecting.id}/review`, { decision: "reject", note: $("#note").value });
      $("#reject-modal").close();
      UI.toast("Sent back to the officers");
      load();
    } catch (err) {
      UI.showErrors($("#reject-form"), err);
    }
  });

  load();
});
