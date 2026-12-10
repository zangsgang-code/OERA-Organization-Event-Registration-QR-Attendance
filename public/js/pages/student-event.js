/* ==========================================================================
   student-event.js — views/student/event.html  (/events/:id)
   Shows the event and, depending on who is looking:
     - not logged in  -> "Log in to register" / "Create account"
     - student        -> Register button, or their ticket if registered
     - officer/adviser-> preview notice
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $, esc } = UI;
  const me = await App.init({ area: "student", page: "home" });
  const id = location.pathname.split("/").pop();

  let event, ticket, emailNote = null;
  try {
    ({ event, ticket } = await api.get(`/api/events/${id}`));
  } catch {
    $("#banner").remove();
    $("#content").innerHTML = `<div class="card lg:col-span-2">${UI.empty("calendar", "Event not found", "The link may be wrong, or the event was removed.")}
      <div class="pb-8 text-center"><a class="btn btn-primary" href="/">Browse events</a></div></div>`;
    return;
  }
  document.title = `${event.title} · OERA`;

  /* ---------------------------------------------------- banner */
  const cat = UI.category(event.category);
  $("#banner").innerHTML = `${UI.cover(event)}
    <span class="cat-pill absolute left-4 top-4 text-sm">${Icon.with(cat.icon, "size-4")}${esc(cat.name)}</span>`;

  /* ---------------------------------------------------- event info */
  function renderInfo() {
    const s = event.stats;
    const d = new Date(event.date + "T00:00:00");
    const section = (title, body) => `<section class="mt-8"><h2 class="text-xl">${title}</h2><div class="mt-3">${body}</div></section>`;
    $("#event-info").innerHTML = `
      <div class="flex flex-wrap items-center gap-2">
        <span class="event-when text-base">${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</span>
        ${UI.timeBadge(event.timeStatus)}
      </div>
      <h1 class="mt-2 text-3xl leading-tight sm:text-4xl">${esc(event.title)}</h1>

      <!-- organizer strip -->
      <div class="mt-5 flex items-center gap-3 rounded-2xl bg-ash-50 p-4">
        <div class="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-sm font-extrabold text-white">${esc(UI.initials(event.organization.name))}</div>
        <div class="min-w-0 flex-1">
          <div class="text-sm text-ash-500">By</div>
          <div class="truncate font-bold">${esc(event.organization.name)}</div>
        </div>
        <span class="badge badge-blue max-sm:hidden">${Icon.with("shield", "size-3")}Adviser approved</span>
      </div>

      ${UI.isExclusive(event) ? `
        <div class="notice notice-warn mt-5 flex items-start gap-2">
          ${Icon.with("lock", "mt-0.5 size-4")}
          <div><b>Exclusive to ${esc(UI.courseList(event))} students.</b>
          Students from other courses can view this event but can't register.</div>
        </div>` : ""}

      ${section("Date and time", `
        <div class="flex items-start gap-3 text-ash-700">
          <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink">${Icon.calendar}</span>
          <div><div class="font-semibold text-ash-950">${UI.date(event.date)}</div><div>${UI.time(event.startTime)} – ${UI.time(event.endTime)}</div></div>
        </div>`)}
      ${section("Location", `
        <div class="flex items-start gap-3 text-ash-700">
          <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink">${Icon.pin}</span>
          <div><div class="font-semibold text-ash-950">${esc(event.venue)}</div><div class="text-sm">On campus</div></div>
        </div>`)}
      ${section("About this event", event.description
        ? `<p class="whitespace-pre-line leading-relaxed text-ash-700">${esc(event.description)}</p>`
        : `<p class="text-ash-500">The organizers haven't added a description yet.</p>`)}
      ${section("Seats", `
        <div class="mb-1.5 flex justify-between text-sm text-ash-600"><span><b class="text-ash-950">${s.registered}</b> registered</span><span>${s.slotsLeft} of ${event.capacity} seats left</span></div>
        <div class="bar blue"><span style="width:${Math.min(100, (s.registered / event.capacity) * 100)}%"></span></div>`)}

      <div class="no-print mt-8 flex flex-wrap items-center gap-4 rounded-2xl border border-ash-200 p-4">
        <div class="relative grid size-28 shrink-0 place-items-center">
          <div id="qr-loading" class="absolute inset-0 animate-pulse rounded-md bg-ash-100" aria-hidden="true"></div>
          <img id="poster-qr" class="relative hidden size-28" width="112" height="112" alt="QR code that opens this event page" />
        </div>
        <div class="min-w-0 flex-1">
          <b class="flex items-center gap-1.5">${Icon.with("share", "size-4 text-brand-ink")}Share this event</b>
          <p class="text-sm text-ash-500">Scan to open this page on a phone. Print it on posters.</p>
          <p id="qr-status" class="mt-1 text-sm text-ash-500" role="status">Loading QR code…</p>
          <div class="mt-1 flex flex-wrap gap-x-4">
            <a id="qr-download" class="hidden text-sm font-semibold" href="/api/events/${event.id}/poster-qr.png?size=600&download=1">Download QR (PNG)</a>
            <button id="copy-link" class="cursor-pointer text-sm font-semibold text-brand-ink hover:underline">Copy link</button>
          </div>
        </div>
      </div>`;
    $("#copy-link").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(location.href); UI.toast("Link copied"); }
      catch { UI.toast("Copy the address from your browser's address bar", "error"); }
    });
    loadPosterQr();
  }

  // The picture comes from OUR server, which asks the goQR API (or makes it locally if goQR is down)
  function loadPosterQr() {
    const img = $("#poster-qr");
    img.addEventListener("load", () => {
      $("#qr-loading").remove();
      img.classList.remove("hidden");
      $("#qr-status").textContent = "Scan me";
      $("#qr-download").classList.remove("hidden");
    });
    img.addEventListener("error", () => {
      $("#qr-loading").classList.remove("animate-pulse");
      $("#qr-status").textContent = "The QR code isn't available right now. You can still copy this page's link.";
      $("#qr-status").className = "mt-1 text-sm text-red-700";
    });
    img.src = `/api/events/${event.id}/poster-qr.png?size=300`;
  }

  /* ---------------------------------------------------- right side */
  function renderMobileBar() {
    const bar = $("#mobile-bar");
    const label = ticket ? "View my ticket" : event.timeStatus === "ended" ? "Event ended" : event.stats.slotsLeft === 0 ? "Full" : "Register";
    bar.classList.remove("hidden");
    bar.innerHTML = `
      <div class="mx-auto flex max-w-xl items-center justify-between gap-3">
        <div><b class="text-lg">Free</b> <span class="text-sm text-ash-500">· ${event.stats.slotsLeft} seats left</span></div>
        <a class="btn ${ticket ? "" : "btn-primary"}" href="#action">${label}</a>
      </div>`;
  }

  function renderAction() {
    const box = $("#action");
    renderMobileBar();

    // Already registered -> show the ticket
    if (ticket) {
      box.innerHTML = `
        <div class="no-print mb-4 text-center">
          <h2 class="text-xl font-bold">You're registered! 🎉</h2>
          <p class="text-sm text-ash-500">Show this QR at the entrance. It's also in <a href="/my-tickets">My Tickets</a>.</p>
          ${emailNote ? `<p class="mt-2 inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1 text-sm font-semibold text-green-800">${Icon.with("mail", "size-4")}Confirmation sent to ${esc(emailNote)}</p>` : ""}
        </div>
        ${Ticket.card(ticket, event, { fullName: me.fullName, studentNo: me.studentNo, course: UI.courseName(me), yearLevel: me.yearLevel })}
        <div class="no-print mt-5 flex flex-wrap justify-center gap-2">
          <button class="btn btn-primary" id="btn-download">${Icon.download} Download ticket</button>
          <button class="btn" id="btn-print">${Icon.printer} Print</button>
          ${!ticket.checkedInAt && event.timeStatus !== "ended" ? `<button class="btn btn-danger" id="btn-cancel">Cancel registration</button>` : ""}
        </div>`;
      $("#btn-download").addEventListener("click", () =>
        Ticket.download(ticket, event, { fullName: me.fullName, studentNo: me.studentNo, course: UI.courseName(me), yearLevel: me.yearLevel }));
      $("#btn-print").addEventListener("click", () => window.print());
      $("#btn-cancel")?.addEventListener("click", cancel);
      return;
    }

    const closed = event.timeStatus === "ended" ? "Registration is closed — this event has ended."
      : event.stats.slotsLeft === 0 ? "This event is full." : "";
    const only = UI.courseList(event);

    let body;
    if (!me) {
      const next = encodeURIComponent(location.pathname);
      body = closed ? `<div class="notice notice-error">${closed}</div>` : `
        <p class="mb-4 text-ash-600">Log in with your student account to register. You'll get your QR ticket right away.</p>
        ${UI.isExclusive(event) ? `<p class="mb-4 text-sm text-ash-600">${Icon.with("lock", "mr-1 inline size-4")}Only <b>${esc(only)}</b> students can register.</p>` : ""}
        <a class="btn btn-primary btn-lg w-full" href="/login?next=${next}">Log in to register</a>
        <p class="mt-3 text-center text-sm text-ash-500">New here? <a href="/signup?next=${next}"><b>Create a student account</b></a></p>`;
    } else if (me.role !== "student") {
      body = `<div class="notice notice-info">You're logged in as an <b>${me.role}</b>. This is how students see the event. Only student accounts can register.</div>`;
    } else if (!closed && !UI.courseAllows(event, me)) {
      // Exclusive event and this student's course is not on the list
      body = `
        <div class="notice notice-error flex items-start gap-2">
          ${Icon.with("lock", "mt-0.5 size-4")}
          <div><b>This event is only for ${esc(only)} students.</b><br>
          Your course is ${esc(UI.courseName(me))}, so you can't register. You can still see the details.</div>
        </div>
        <button class="btn btn-lg mt-4 w-full" disabled>${Icon.lock} Registration not available</button>`;
    } else {
      body = closed ? `<div class="notice notice-error">${closed}</div>` : `
        <div class="mb-4 rounded-lg border border-ash-200 bg-ash-50 p-4 text-sm">
          <div class="mb-1 font-semibold text-ash-700">Registering as</div>
          <div class="font-semibold">${esc(me.fullName)}</div>
          <div class="text-ash-500">${esc(me.studentNo)} · ${esc(UI.courseName(me))} ${UI.yearLabel(me.yearLevel)} · ${esc(me.email)}</div>
        </div>
        <label class="mb-4 flex items-center gap-2 text-sm text-ash-700"><input type="checkbox" id="agree" class="size-4 accent-brand" /> I will attend and show my QR code at the entrance.</label>
        <button class="btn btn-primary btn-lg w-full" id="btn-register">Register &amp; get QR ticket</button>
        <p class="mt-3 text-center text-xs text-ash-500">Your QR code is unique to you and can only be scanned once.</p>`;
    }

    box.innerHTML = `
      <div class="card overflow-hidden">
        <div class="flex items-center justify-between gap-3 border-b border-ash-200 px-5 py-4">
          <div><div class="text-2xl font-extrabold">Free</div><div class="text-sm text-ash-500">${event.stats.slotsLeft} seat${event.stats.slotsLeft === 1 ? "" : "s"} left</div></div>
          ${UI.timeBadge(event.timeStatus)}
        </div>
        <div class="p-5">${body}</div>
      </div>`;
    $("#btn-register")?.addEventListener("click", register);
  }

  /* ---------------------------------------------------- actions */
  async function register(ev) {
    if (!$("#agree").checked) return UI.toast("Please tick the box to confirm.", "error");
    try {
      let email;
      await UI.busy(ev.currentTarget, async () => {
        ({ ticket, email } = await api.post(`/api/events/${event.id}/register`));
        ({ event } = await api.get(`/api/events/${event.id}`));
      });
      emailNote = email?.sent ? email.to : null;
      renderInfo();
      renderAction();
      UI.toast(emailNote ? `You're registered! Your ticket was e-mailed to ${emailNote}.` : "You're registered! Your ticket is in My Tickets.");
      $("#action").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      UI.toast(err.message, "error");
    }
  }

  async function cancel() {
    if (!confirm("Cancel your registration? Your QR ticket will stop working.")) return;
    try {
      await api.del(`/api/events/${event.id}/register`);
      ({ event, ticket } = await api.get(`/api/events/${event.id}`));
      UI.toast("Registration cancelled");
      renderInfo();
      renderAction();
    } catch (err) {
      UI.toast(err.message, "error");
    }
  }

  /* ---------------------------------------------------- you may also like */
  api.get(`/api/events/${event.id}/similar`).then(({ suggestions }) => {
    if (!suggestions.length) return;
    $("#similar-box").classList.remove("hidden");
    $("#similar").innerHTML = suggestions.map((e) => UI.eventCard(e, me, { reason: e.reason })).join("");
  }).catch(() => {});

  renderInfo();
  renderAction();
});
