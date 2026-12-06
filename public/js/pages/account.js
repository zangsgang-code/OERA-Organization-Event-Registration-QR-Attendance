/* ==========================================================================
   account.js — Profile + change password
   Used by: /profile (students) and /organizer/account (officers/advisers)
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const { $ } = UI;
  const isStaff = document.body.dataset.area === "staff";
  let me = await App.init({ area: isStaff ? "staff" : "student", page: isStaff ? "account" : "profile" });

  // Fill whichever fields this page has
  const fill = () => {
    const values = {
      fullName: me.fullName, email: me.email, studentNo: me.studentNo, course: me.course,
      yearLevel: me.yearLevel, position: me.position, role: me.role === "adviser" ? "Adviser" : "Officer",
      organization: me.organization?.name,
    };
    for (const [id, v] of Object.entries(values)) {
      const el = document.getElementById(id);
      if (el && v != null) { el.value = v; el.dispatchEvent(new Event("change")); }
    }
  };
  fill();

  document.getElementById("btn-logout")?.addEventListener("click", () => App.logout("/organizer"));

  /* ---------- save profile ---------- */
  const profile = $("#profile-form");
  profile.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try {
      ({ user: me } = await UI.busy(profile.querySelector("[type=submit]"), () => api.put("/api/auth/me", UI.formData(profile))));
      UI.clearErrors(profile);
      UI.toast("Profile saved");
      App.user = me;
      if (isStaff) App.staffSidebar("account"); else App.studentChrome("profile");
    } catch (err) {
      UI.showErrors(profile, err);
    }
  });

  /* ---------- adviser: invite codes ---------- */
  if (isStaff && me.role === "adviser") {
    try {
      const inv = await api.get("/api/org/invites");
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
    } catch { /* the card simply stays hidden */ }
  }

  /* ---------- change password ---------- */
  const pw = $("#password-form");
  pw.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = UI.formData(pw);
    if (f.newPassword !== f.newPassword2) {
      return UI.showErrors(pw, { message: "", fields: { newPassword2: "Passwords do not match." } });
    }
    try {
      await UI.busy(pw.querySelector("[type=submit]"), () =>
        api.put("/api/auth/password", { currentPassword: f.currentPassword, newPassword: f.newPassword }));
      UI.clearErrors(pw);
      pw.reset();
      UI.toast("Password updated");
    } catch (err) {
      UI.showErrors(pw, err);
    }
  });
});
