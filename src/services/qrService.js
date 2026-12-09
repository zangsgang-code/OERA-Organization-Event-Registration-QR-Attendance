/* ==========================================================================
   services/qrService.js — QR code pictures
   --------------------------------------------------------------------------
   Two kinds of QR codes, made in two ways ON PURPOSE:

   1. EVENT POSTER QR  -> EXTERNAL API: goQR (api.qrserver.com, free, no key)
      It only holds the public link of an event page, so nothing secret
      leaves our server. Called from the backend (never from the browser),
      with a 5-second timeout, a cache, and a fallback: if goQR is down or
      slow, the same picture is made locally, so the page never breaks.

   2. STUDENT TICKET QR -> made locally with the `qrcode` npm package.
      A ticket code is the student's proof of registration. Sending it to a
      third-party server would let it be logged there, so it never leaves OERA.

   API docs: https://goqr.me/api/doc/create-qr-code/
   ========================================================================== */

import QRCode from "qrcode";

export const GOQR_URL = process.env.GOQR_URL || "https://api.qrserver.com/v1/create-qr-code/";
const TIMEOUT_MS = 5000;
const CACHE_MAX = 200;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // a link's QR never changes; keep it a day

// Small in-memory cache: "size|data" -> { png, savedAt }  (stays within free limits)
const cache = new Map();
export const clearQrCache = () => cache.clear();

const clampSize = (size) => Math.min(Math.max(Number(size) || 360, 120), 1000);

/**
 * Asks goQR for a PNG. Resolves with a Buffer, or REJECTS with an Error when
 * the API is down, too slow (timeout) or answers with a non-200 status.
 */
export async function fetchGoQr(data, size = 360) {
  if (!data || typeof data !== "string") throw new TypeError("fetchGoQr needs the text to encode");
  const px = clampSize(size);
  const url = new URL(GOQR_URL);
  url.searchParams.set("data", data);
  url.searchParams.set("size", `${px}x${px}`);
  url.searchParams.set("format", "png");
  url.searchParams.set("ecc", "M");
  url.searchParams.set("margin", "16");

  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "User-Agent": "OERA/1.0 (school event attendance system)" },
  });
  if (!res.ok) throw new Error(`goQR returned ${res.status}`);
  const type = res.headers.get("content-type") || "";
  if (!type.startsWith("image/")) throw new Error(`goQR returned ${type || "no content type"} instead of an image`);
  return Buffer.from(await res.arrayBuffer());
}

// Same picture, made on our own server (also used for every ticket)
export function localQr(data, size = 360) {
  return QRCode.toBuffer(data, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 4,          // the white "quiet zone" scanners need
    width: clampSize(size),
    color: { dark: "#17191cff", light: "#ffffffff" },
  });
}

/**
 * QR code for an event's public link.
 * Resolves with { png, source } where source is "goqr", "cache" or "local".
 * Never rejects because of goQR: a failure falls back to the local picture.
 */
export async function getPosterQr(link, size = 360) {
  const key = `${clampSize(size)}|${link}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.savedAt < CACHE_TTL_MS) return { png: hit.png, source: "cache" };

  try {
    const png = await fetchGoQr(link, size);
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value); // drop the oldest
    cache.set(key, { png, savedAt: Date.now() });
    return { png, source: "goqr" };
  } catch (err) {
    console.warn(`goQR unavailable (${err.name === "TimeoutError" ? "timeout" : err.message}); using the local QR generator.`);
    return { png: await localQr(link, size), source: "local" };
  }
}
