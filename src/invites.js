/* ==========================================================================
   invites.js — Organization invite codes and password-reset tokens
   --------------------------------------------------------------------------
   Nothing here is stored in the database. Everything is derived from the
   server secret with HMAC, so it can be checked again later:

   - Invite code: HMAC(secret, "invite:<orgId>:<role>")  -> "ABCDE-FGHJK"
     Advisers see the codes on their Account page and hand them to people
     who should join the organization as an officer or another adviser.
   - Reset token: signed { userId, expires, password fingerprint }.
     It stops working as soon as the password changes (single use).
   ========================================================================== */

const crypto = require("crypto");

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no look-alike characters

const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest();

// Constant-time string comparison
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/* ------------------------------------------------------- invite codes */

function inviteCode(secret, orgId, role) {
  const bytes = hmac(secret, `invite:${orgId}:${role}`);
  let s = "";
  for (let i = 0; i < 10; i++) s += ALPHABET[bytes[i] % ALPHABET.length];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

// Ignore case, spaces and dashes when people type the code
const normalizeCode = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

function checkInviteCode(secret, orgId, role, given) {
  return safeEqual(normalizeCode(inviteCode(secret, orgId, role)), normalizeCode(given));
}

/* ------------------------------------------------------- reset tokens */

// Changes whenever the password changes (also used to end old sessions)
const passwordFingerprint = (passwordHash) =>
  crypto.createHash("sha256").update(String(passwordHash)).digest("hex").slice(0, 16);

function makeResetToken(secret, user, ttlMs = 60 * 60 * 1000) {
  const body = Buffer.from(JSON.stringify({
    uid: user.id, exp: Date.now() + ttlMs, pv: passwordFingerprint(user.password_hash),
  })).toString("base64url");
  const sig = hmac(secret, `reset:${body}`).toString("base64url");
  return `${body}.${sig}`;
}

// Returns { uid, pv } for a valid, unexpired token, otherwise null
function readResetToken(secret, token) {
  if (typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  if (!safeEqual(hmac(secret, `reset:${body}`).toString("base64url"), sig)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString());
    if (!Number.isInteger(data.uid) || typeof data.exp !== "number" || data.exp < Date.now()) return null;
    return { uid: data.uid, pv: data.pv };
  } catch {
    return null;
  }
}

module.exports = { inviteCode, checkInviteCode, makeResetToken, readResetToken, passwordFingerprint, safeEqual };
