/* ==========================================================================
   auth.js — Login and sign-up forms (students AND officers/advisers)
   Used by: /login, /signup, /organizer, /organizer/signup
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $ } = UI;
  const isStaffPage = document.body.dataset.area === "staff";
  await App.init({ area: isStaffPage ? null : "student", page: document.body.dataset.page });

  // ?next=/events/3 -> go back there after logging in (only same-site paths)
  const raw = UI.param("next");
  const next = raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : null;
  if (next) {
    ["#signup-link", "#login-link"].forEach((sel) => {
      const a = $(sel);
      if (a) a.href += `?next=${encodeURIComponent(next)}`;
    });
  }
  const go = (redirect) => (location.href = next || redirect);

  /* ---------------------------------------------------------- LOGIN */
  const loginForm = $("#login-form");
  loginForm?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = UI.formData(loginForm);
    if (!f.email || !f.password) return UI.showErrors(loginForm, { message: "Please enter your email and password." });
    try {
      const data = await UI.busy(loginForm.querySelector("[type=submit]"), () =>
        api.post("/api/auth/login", { email: f.email, password: f.password, remember: !!f.remember }));
      go(data.redirect);
    } catch (err) {
      UI.showErrors(loginForm, err);
      $("#password").value = "";
      $("#password").focus();
    }
  });

  /* ---------------------------------------------------------- SIGN UP */
  const signupForm = $("#signup-form");

  // Student sign-up: Course = "Other" -> show "Specify your course"
  const course = $("#course"), otherField = $("#courseOther-field");
  if (course && otherField) {
    const toggleOther = () => {
      const isOther = course.value === "Other";
      otherField.classList.toggle("hidden", !isOther);
      if (isOther) $("#courseOther").focus();
      else $("#courseOther").value = "";
    };
    course.addEventListener("change", toggleOther);
  }
  signupForm?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = UI.formData(signupForm);

    // Checked here first so the user gets instant feedback
    if (f.password !== f.password2) {
      return UI.showErrors(signupForm, { message: "Please fix the highlighted fields.", fields: { password2: "Passwords do not match." } });
    }
    delete f.password2;

    const url = isStaffPage ? "/api/auth/signup/staff" : "/api/auth/signup/student";
    try {
      const data = await UI.busy(signupForm.querySelector("[type=submit]"), () => api.post(url, f));
      go(isStaffPage ? `${data.redirect}?welcome=1` : data.redirect);
    } catch (err) {
      UI.showErrors(signupForm, err);
    }
  });

  /* ------------------------------------------ staff: officer / adviser */
  // The two big role cards on /organizer/signup
  document.querySelectorAll("[name=role]").forEach((radio) =>
    radio.addEventListener("change", () => {
      const isAdviser = $("[name=role]:checked").value === "adviser";
      const pos = $("#position");
      if (pos && isAdviser) { pos.value = "Faculty Adviser"; pos.dispatchEvent(new Event("change")); }
    }));

  // Organization suggestions
  const orgList = $("#org-list");
  if (orgList) {
    const { organizations } = await api.get("/api/auth/organizations");
    orgList.innerHTML = organizations.map((o) => `<option value="${UI.esc(o.name)}">`).join("");

    // The code box means different things for an existing and a new organization
    const orgInput = $("#organization"), hint = $("#invite-hint"), label = $("#invite-label");
    const explain = () => {
      const exists = organizations.some((o) => o.name.toLowerCase() === orgInput.value.trim().toLowerCase());
      const role = $("[name=role]:checked")?.value;
      if (exists) {
        label.textContent = "Invitation code";
        hint.textContent = `Required to join this organization as ${role === "adviser" ? "an adviser" : "an officer"}. Ask your adviser — the invitation code is on their Dashboard.`;
      } else {
        label.textContent = "Registration key";
        hint.textContent = role === "adviser"
          ? "Starting a new organization? Enter the registration key from the OERA administrator if your school uses one."
          : "Only an adviser can start a new organization. Ask your adviser to sign up first.";
      }
    };
    orgInput?.addEventListener("input", explain);
    document.querySelectorAll("[name=role]").forEach((r) => r.addEventListener("change", explain));
    explain();
  }
});
