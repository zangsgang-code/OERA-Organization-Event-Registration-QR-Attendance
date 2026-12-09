/* ==========================================================================
   utils/httpError.js — An Error that carries an HTTP status code
   --------------------------------------------------------------------------
   Throw it anywhere (controller, service, middleware). The error-handling
   middleware (middleware/errorHandler.js) turns it into clean JSON:
       { "error": "Event not found." }                       404
       { "error": "Please fix…", "fields": { "title": "…" } } 400
   ========================================================================== */

export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.fields = fields; // optional { fieldName: "message" } for forms
  }
}
