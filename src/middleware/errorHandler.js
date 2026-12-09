/* ==========================================================================
   middleware/errorHandler.js — One place that turns errors into responses
   --------------------------------------------------------------------------
   Express 5 forwards errors thrown in (async) handlers here automatically.
   Every API error has the same JSON shape:
       { "error": "Message for people", "fields": { "field": "message" } }
   ========================================================================== */

import path from "node:path";
import { HttpError } from "../utils/httpError.js";

// Unknown /api/... URL -> JSON 404
export const apiNotFound = (req, res, next) => next(new HttpError(404, "Not found."));

// Unknown page -> the friendly 404 page
export const pageNotFound = (req, res) =>
  res.status(404).sendFile(path.join(import.meta.dirname, "..", "..", "views", "404.html"));

// Error-handling middleware: Express knows it by its FOUR parameters
export function errorHandler(err, req, res, next) {
  if (err.type === "entity.parse.failed") err = new HttpError(400, "Invalid JSON.");
  if (err.type === "entity.too.large") err = new HttpError(413, "The request is too large.");
  const status = err.status || err.statusCode || 500;
  // Our own HttpErrors carry a message meant for people (also 503 "try later").
  // Anything else is an unexpected crash: log the details, show a plain message.
  const planned = err instanceof HttpError || status < 500;
  if (!planned) console.error(err);
  res.status(status).json({
    error: planned ? err.message : "Something went wrong on the server.",
    fields: err.fields,
  });
}
