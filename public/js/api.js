/* ==========================================================================
   api.js — Talks to the Express server (fetch wrapper)
   --------------------------------------------------------------------------
   const { events } = await api.get("/api/events");
   await api.post("/api/auth/login", { email, password });
   Errors are thrown with .status and .fields (per-field messages).
   ========================================================================== */

const api = {
  async request(method, url, body) {
    const res = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: body !== undefined ? { "Content-Type": "application/json" } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    let data = {};
    try { data = await res.json(); } catch { /* empty response */ }

    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.fields = data.fields || {};
      throw err;
    }
    return data;
  },
  get(url) { return api.request("GET", url); },
  post(url, body = {}) { return api.request("POST", url, body); },
  put(url, body = {}) { return api.request("PUT", url, body); },
  del(url) { return api.request("DELETE", url); },
};
