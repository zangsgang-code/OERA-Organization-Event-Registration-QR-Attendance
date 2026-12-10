/* ==========================================================================
   staff-checkin.js — views/organizer/checkin.html (officers only)
   Uses the html5-qrcode library to read QR codes from the camera or a file.
   Every code is sent to POST /api/org/checkin, which decides the result.
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $, esc } = UI;
  await App.init({ area: "staff", page: "checkin" });

  /* ---------------------------------------------------- choose the event */
  const { events } = await api.get("/api/org/events?status=approved");
  const usable = events.filter((e) => e.timeStatus !== "ended")
    .concat(events.filter((e) => e.timeStatus === "ended").reverse());
  const select = $("#event-select");

  if (!usable.length) {
    select.innerHTML = `<option value="">No approved events</option>`;
    $("#recent").innerHTML = `<li class="px-5 py-4 text-sm text-ash-500">No approved events yet.</li>`;
  } else {
    select.innerHTML = usable.map((e) =>
      `<option value="${e.id}" data-title="${esc(e.title)}" data-sub="${UI.date(e.date)}">${esc(e.title)} — ${UI.date(e.date)}</option>`).join("");
    const wanted = usable.find((e) => String(e.id) === UI.param("event"))
      || usable.find((e) => e.timeStatus === "today") || usable[0];
    select.value = wanted.id;
  }
  let eventId = Number(select.value) || null;

  select.addEventListener("change", () => {
    eventId = Number(select.value);
    history.replaceState(null, "", `?event=${eventId}`);
    resetResult();
    refresh();
  });

  /* ---------------------------------------------------- counter + list */
  async function refresh() {
    if (!eventId) return;
    const { event, attendees } = await api.get(`/api/org/events/${eventId}/report`);
    updateCounter(event.stats);
    $("#report-link").href = `/organizer/reports?event=${eventId}`;

    const warn = $("#day-warning");
    warn.classList.toggle("hidden", event.timeStatus === "today");
    warn.innerHTML = event.timeStatus === "upcoming"
      ? `${Icon.with("alert", "mr-1 inline size-4")} This event is on <b>${UI.date(event.date)}</b>, not today. Check-ins will still be saved.`
      : `${Icon.with("alert", "mr-1 inline size-4")} This event already ended on <b>${UI.date(event.date)}</b>.`;

    const recent = attendees.filter((a) => a.checkedInAt).sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt)).slice(0, 6);
    $("#recent").innerHTML = recent.length ? recent.map((a) => `
      <li class="flex items-center gap-3 border-b border-ash-200 px-5 py-2.5 last:border-b-0">
        <div class="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-ink">${esc(UI.initials(a.student.fullName))}</div>
        <div class="min-w-0 flex-1">
          <div class="truncate text-sm font-semibold">${esc(a.student.fullName)}</div>
          <div class="text-xs text-ash-500">${esc(a.student.studentNo)}${a.checkInMethod === "manual" ? " · manual" : ""}</div>
        </div>
        <span class="text-xs text-ash-500">${UI.clock(a.checkedInAt)}</span>
      </li>`).join("") : `<li class="px-5 py-4 text-sm text-ash-500">No one has checked in yet.</li>`;
  }

  function updateCounter(s) {
    $("#c-present").textContent = s.present;
    $("#c-total").textContent = s.registered;
    $("#c-bar").style.width = s.rate + "%";
  }

  /* ---------------------------------------------------- handle a code */
  let lastCode = "", lastTime = 0;

  async function handleCode(code, force = false) {
    if (!eventId) return UI.toast("There is no approved event to check in to.", "error");
    // The camera sees the same QR many times per second — ignore repeats for 3s
    const now = Date.now();
    if (!force && code === lastCode && now - lastTime < 3000) return;
    lastCode = code; lastTime = now;

    try {
      const res = await api.post("/api/org/checkin", { eventId, code });
      showResult(res);
      updateCounter(res.stats);
      if (res.status === "ok") refresh();
    } catch (err) {
      UI.toast(err.message, "error");
    }
  }

  function showResult(res) {
    const a = res.attendee;
    const who = a ? `<div class="text-lg font-semibold text-ash-950">${esc(a.student.fullName)}</div>
                     <div class="text-sm">${esc(a.student.studentNo)} · ${esc(UI.courseName(a.student))} ${a.student.yearLevel}</div>` : "";
    const look = {
      ok:            ["border-green-300 bg-brand-soft", "bg-brand text-ash-900", "check", "text-brand-ink", "Checked in",
                      `${who}<div class="mt-1 text-sm">at ${a ? UI.clock(a.checkedInAt) : ""}</div>`],
      duplicate:     ["border-orange-300 bg-orange-50", "bg-orange-600 text-white", "alert", "text-orange-700", "Already checked in",
                      `${who}<div class="mt-1 text-sm">This ticket was already used at ${a ? UI.clock(a.checkedInAt) : ""}.</div>`],
      "wrong-event": ["border-red-300 bg-red-50", "bg-red-600 text-white", "x", "text-red-700", "Wrong event",
                      `${who}<div class="mt-1 text-sm">Registered for: <b>${esc(res.otherEventTitle || "another event")}</b></div>`],
      invalid:       ["border-red-300 bg-red-50", "bg-red-600 text-white", "x", "text-red-700", "Invalid ticket",
                      `<div class="text-sm">No registration matches <code>${esc(res.code)}</code>.<br>The QR may be fake or mistyped.</div>`],
    }[res.status];
    const [box, iconBg, icon, titleColor, title, body] = look;

    const el = $("#result");
    el.className = `flex min-h-[220px] flex-col items-center justify-center gap-1 rounded-xl border-2 p-6 text-center text-ash-700 pop ${box}`;
    el.innerHTML = `<div class="mb-1.5 grid size-14 place-items-center rounded-full ${iconBg}">${Icon.with(icon, "size-8")}</div>
                    <h2 class="text-xl font-bold ${titleColor}">${title}</h2>${body}`;
    beep(res.status === "ok");
  }

  function resetResult() {
    const el = $("#result");
    el.className = "flex min-h-[220px] flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-ash-200 p-6 text-center text-ash-500";
    el.innerHTML = `<h3 class="font-semibold text-ash-700">Waiting for a scan…</h3><p class="text-sm">Results appear here instantly.</p>`;
  }

  /* ---------------------------------------------------- camera */
  // Say WHY the camera did not start, so staff know what to fix
  function cameraProblem(err) {
    const name = err?.name || "";
    const msg = String(err?.message || err || "");
    if (!window.isSecureContext) return "The camera only works on https (or localhost). Open the site with https://.";
    if (name === "NotAllowedError" || /permission|denied/i.test(msg)) return "Camera permission was blocked. Allow the camera for this site in your browser settings, then try again.";
    if (name === "NotFoundError" || /no camera|not found|requested device/i.test(msg)) return "No camera was found on this device. Type the ticket code or upload a picture of the QR instead.";
    if (name === "NotReadableError" || /in use|could not start|not readable/i.test(msg)) return "The camera is busy. Close other apps or tabs that use it, then try again.";
    return "Could not open the camera. You can still type the ticket code or upload a picture of the QR.";
  }

  let scanner = null;
  $("#btn-start").addEventListener("click", async () => {
    scanner ||= new Html5Qrcode("reader");
    try {
      await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => handleCode(text), () => {});
      $("#placeholder").classList.add("hidden");
      $("#btn-start").classList.add("hidden");
      $("#btn-stop").classList.remove("hidden");
    } catch (err) {
      console.error(err);
      UI.toast(cameraProblem(err), "error");
    }
  });
  $("#btn-stop").addEventListener("click", async () => {
    if (scanner?.isScanning) await scanner.stop();
    $("#placeholder").classList.remove("hidden");
    $("#btn-start").classList.remove("hidden");
    $("#btn-stop").classList.add("hidden");
  });
  window.addEventListener("beforeunload", () => scanner?.isScanning && scanner.stop());

  /* ---------------------------------------------------- image file */
  $("#file-input").addEventListener("change", async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    try {
      const text = await new Html5Qrcode("file-reader").scanFile(file, false);
      handleCode(text, true);
    } catch {
      UI.toast("No QR code found in that image.", "error");
    }
    ev.target.value = "";
  });

  /* ---------------------------------------------------- typed code */
  $("#manual-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const input = $("#manual-code");
    if (!input.value.trim()) return;
    handleCode(input.value.trim(), true);
    input.value = "";
    input.focus();
  });

  /* ---------------------------------------------------- beep */
  let audio;
  function beep(good) {
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = good ? "sine" : "square";
      o.frequency.value = good ? 880 : 220;
      g.gain.value = 0.08;
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + (good ? 0.15 : 0.35));
    } catch { /* sound is optional */ }
  }

  refresh();
});
