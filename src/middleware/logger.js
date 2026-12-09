/* ==========================================================================
   middleware/logger.js — Custom request logger (console + log file)
   --------------------------------------------------------------------------
   One line per API request:  2026-12-09T13:05:12Z POST /api/org/checkin 200 14ms
   - res.on("finish", ...) is an EventEmitter listener: it runs when the
     response has been sent, so we know the status code and the time taken.
   - fs.appendFile(file, line, callback) is a Node.js CALLBACK API: Node
     writes the line in the background and calls our function when done.
     The request never waits for the disk (non-blocking).
   ========================================================================== */

import fs from "node:fs";
import path from "node:path";

export function requestLogger({ file = process.env.LOG_FILE || path.join(import.meta.dirname, "..", "..", "logs", "access.log"), quiet = false } = {}) {
  let fileOk = true;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  } catch {
    fileOk = false; // read-only disk: log to the console only
  }

  return (req, res, next) => {
    const started = Date.now();
    res.on("finish", () => {
      const url = req.originalUrl.split("?")[0];
      if (url === "/api/health") return; // Render calls this every few seconds
      const line = `${new Date().toISOString()} ${req.method} ${url} ${res.statusCode} ${Date.now() - started}ms`;
      if (!quiet) console.log(line);
      if (!fileOk) return;
      fs.appendFile(file, line + "\n", (err) => {
        if (err) {
          fileOk = false; // stop trying after the first failure
          console.warn("Could not write the log file:", err.message);
        }
      });
    });
    next();
  };
}
