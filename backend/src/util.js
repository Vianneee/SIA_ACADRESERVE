// Small helpers shared by the routes.

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const bad = (message) => new HttpError(400, message);

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function dayName(dateText) {
  return DAYS[new Date(dateText + "T00:00:00Z").getUTCDay()];
}

function isDate(text) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(text)) && !Number.isNaN(Date.parse(text));
}

// "7:30" or "07:30:00" -> minutes since midnight, or null if it is not a time.
function toMinutes(text) {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(text || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h > 23 || min > 59 ? null : h * 60 + min;
}

function toTime(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0") + ":00";
}

// Wrap an async route so errors reach the error handler.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { HttpError, bad, dayName, isDate, toMinutes, toTime, wrap, DAYS };
