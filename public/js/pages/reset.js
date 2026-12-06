/* ==========================================================================
   reset.js — "Forgot password" and "Choose a new password" forms
   Used by: /forgot-password, /reset-password
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $ } = UI;
  await App.init({ area: "student", page: document.body.dataset.page });

  /* ------------------------------------------------ ask for the link */
  const forgot = $("#forgot-form");
  forgot?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const { email } = UI.formData(forgot);
    if (!email) return UI.showErrors(forgot, { message: "Please enter your email." });
    try {
      const data = await UI.busy(forgot.querySelector("[type=submit]"), () => api.post("/api/auth/forgot", { email }));
      UI.clearErrors(forgot);
      const ok = $(".form-success", forgot);
      ok.textContent = data.message;
      ok.classList.remove("hidden");
    } catch (err) {
      UI.showErrors(forgot, err);
    }
  });

  /* ------------------------------------------------ save the new password */
  const reset = $("#reset-form");
  reset?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = UI.formData(reset);
    if (f.password !== f.password2) {
      return UI.showErrors(reset, { message: "Please fix the highlighted fields.", fields: { password2: "Passwords do not match." } });
    }
    try {
      await UI.busy(reset.querySelector("[type=submit]"), () =>
        api.post("/api/auth/reset", { token: UI.param("token") || "", password: f.password }));
      reset.classList.add("hidden");
      $("#reset-done").classList.remove("hidden");
    } catch (err) {
      UI.showErrors(reset, err);
    }
  });
});
