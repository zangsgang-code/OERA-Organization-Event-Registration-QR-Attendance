/* ==========================================================================
   utils/passwords.js — Hashing and checking passwords (bcrypt)
   --------------------------------------------------------------------------
   SYNC vs ASYNC: hashing a password on purpose takes ~0.2 s of CPU.
   - Inside request handlers we use the ASYNC versions (hashPassword,
     verifyPassword). bcryptjs then works in small slices, so other visitors
     are still served while one password is being hashed (non-blocking).
   - The seed script runs once at start-up, before any visitor, so it may
     use the simpler synchronous hashPasswordSync().
   ========================================================================== */

import bcrypt from "bcryptjs";

// bcrypt cost: 12 in real use, 4 in tests so the test suite stays fast
export const BCRYPT_ROUNDS = process.env.NODE_ENV === "test" ? 4 : 12;

export const hashPassword = (pw) => bcrypt.hash(pw, BCRYPT_ROUNDS);          // Promise<string>
export const verifyPassword = (pw, hash) => bcrypt.compare(String(pw), hash); // Promise<boolean>
export const hashPasswordSync = (pw) => bcrypt.hashSync(pw, BCRYPT_ROUNDS);

/**
 * Returns a message when the password is not acceptable, otherwise null.
 * bcrypt only reads the first 72 bytes, so longer passwords are refused.
 */
export function passwordProblem(pw, email = "") {
  if (typeof pw !== "string" || pw.length < 8) return "Password must be at least 8 characters.";
  if (Buffer.byteLength(pw) > 72) return "Password can be at most 72 characters.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Password needs at least one letter and one number.";
  if (email && pw.toLowerCase() === String(email).toLowerCase()) return "Password can't be the same as your email.";
  return null;
}
