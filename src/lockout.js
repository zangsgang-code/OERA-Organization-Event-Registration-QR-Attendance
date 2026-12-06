/* ==========================================================================
   lockout.js — Slows down password guessing on one account
   --------------------------------------------------------------------------
   Counts failed log-ins per e-mail address (kept in memory, so no database
   is needed). After MAX_FAILS wrong passwords the account refuses log-ins
   for the rest of the window. A correct log-in clears the counter.
   The counter is also kept for e-mails that do not exist, so an attacker
   cannot tell real accounts from fake ones.
   ========================================================================== */

function createLockout({ maxFails = 8, windowMs = 15 * 60 * 1000 } = {}) {
  const entries = new Map(); // email -> { fails, resetAt }

  const prune = (now) => {
    if (entries.size < 5000) return;
    for (const [k, e] of entries) if (e.resetAt <= now) entries.delete(k);
  };

  return {
    // Minutes left if this e-mail is locked, otherwise 0
    lockedMinutes(email, now = Date.now()) {
      const e = entries.get(email);
      if (!e || e.resetAt <= now || e.fails < maxFails) return 0;
      return Math.ceil((e.resetAt - now) / 60000);
    },
    fail(email, now = Date.now()) {
      prune(now);
      let e = entries.get(email);
      if (!e || e.resetAt <= now) e = { fails: 0, resetAt: now + windowMs };
      e.fails += 1;
      entries.set(email, e);
    },
    clear(email) {
      entries.delete(email);
    },
  };
}

module.exports = { createLockout };
