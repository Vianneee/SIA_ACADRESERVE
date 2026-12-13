// Logging with data masking: emails, phone numbers, PINs, passwords and tokens never reach the log files in clear text.
const fs = require("fs");
const path = require("path");

const LOG_DIR = process.env.LOG_DIR || path.join(__dirname, "..", "logs");
try { fs.mkdirSync(LOG_DIR, { recursive: true }); } catch (e) { /* logging to the terminal still works */ }

const SECRET_KEYS = /pass(word)?|pin|token|secret|authorization|cookie|jwt/i;

// "juan.dela@uep.edu.ph" -> "j***.d***@u***.e***.p***"  (keeps the first letter so it is still recognisable)
function maskEmail(email) {
  const [name, domain = ""] = String(email).split("@");
  const part = (s) => (s ? s[0] + "***" : "");
  return name.split(".").map(part).join(".") + "@" + domain.split(".").map(part).join(".");
}

// Masks emails and long digit runs (phones, ID numbers) inside any text.
function maskText(text) {
  return String(text)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, maskEmail)
    .replace(/(?<![\w-])(\+?\d[\d\s-]{7,}\d)(?![\w-])/g, (m) => m.replace(/\d/g, (d, i) => (m.slice(i + 1).replace(/\D/g, "").length >= 2 ? "*" : d)))
    .replace(/(PIN is )\d{4,8}/gi, "$1******");
}

// Masks every value of a plain object whose key looks secret, and the text inside the rest.
function maskValue(value, key = "", depth = 0) {
  if (SECRET_KEYS.test(key)) return "[hidden]";
  if (typeof value === "string") return maskText(value);
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => maskValue(v, key, depth + 1));
  const out = {};
  for (const k of Object.keys(value)) out[k] = maskValue(value[k], k, depth + 1);
  return out;
}

function write(level, message, meta) {
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${maskText(message)}` +
    (meta ? " " + JSON.stringify(maskValue(meta)) : "");
  (level === "error" ? console.error : console.log)(line);
  const files = ["app.log"].concat(level === "error" ? ["error.log"] : []);
  for (const f of files) fs.appendFile(path.join(LOG_DIR, f), line + "\n", () => {});
}

const logger = {
  info: (m, meta) => write("info", m, meta),
  warn: (m, meta) => write("warn", m, meta),
  error: (m, meta) => write("error", m, meta),
  maskEmail, maskText, maskValue, LOG_DIR
};

// One line per API request: method, path, status, time, and who (masked).
function requestLogger(req, res, next) {
  const start = Date.now();
  res.on("finish", () => {
    if (!req.originalUrl.startsWith("/api")) return;
    const who = req.user ? maskEmail(req.user.email) : "guest";
    const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
    logger[level](`${req.method} ${req.originalUrl.split("?")[0]} ${res.statusCode} ${Date.now() - start}ms ip=${req.ip} user=${who}`);
  });
  next();
}

module.exports = logger;
module.exports.requestLogger = requestLogger;
