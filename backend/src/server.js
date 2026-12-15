const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const config = require("./config");
const { loadUser } = require("./auth");
const { startJobs } = require("./jobs");
const logger = require("./logger");
const cache = require("./cache");
const queue = require("./queue");
const rateLimit = require("./rateLimit");
const { handleJob, markFailed } = require("./notify");

const app = express();
app.set("trust proxy", true);               // behind the cloudflared tunnel, req.ip is the real visitor
cache.connect();                            // Redis / Memurai (falls back to memory)
queue.init(handleJob, markFailed);          // RabbitMQ (falls back to memory)

app.use(logger.requestLogger);
// Health check: used by the host and by an uptime pinger so the free site does not fall asleep.
app.get("/api/health", (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

app.use("/api", rateLimit({ max: config.rateLimitMax }));
app.use("/api/auth/login", rateLimit({ max: 20, message: "Too many login attempts. Please wait a minute." }));
app.use(express.json({ limit: "2mb" }));     // schedule uploads send the file's rows as JSON
app.use(cookieParser());
app.use(loadUser);
app.use("/api", cache.flushOnWrite);

app.use("/api/auth", require("./routes/auth"));
app.use("/api/rooms", require("./routes/rooms"));
app.use("/api/reservations", require("./routes/reservations"));
app.use("/api/schedule", require("./routes/schedule"));
app.use("/api/slots", require("./routes/slots"));
app.use("/api/system", require("./routes/system"));
app.use("/api", require("./routes/admin"));

app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

// The website itself (the public folder).
// The faculty (professor and admin) login lives at its own address, which is not linked from any public page.
app.get("/prof-login", (req, res) => {
  res.set("X-Robots-Tag", "noindex, nofollow");
  res.sendFile(path.join(__dirname, "..", "..", "public", "index.html"));
});
app.use(express.static(path.join(__dirname, "..", "..", "public")));

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) logger.error(err.stack || err.message);
  res.status(status).json({ error: status === 500 ? "Something went wrong on the server." : err.message });
});

app.listen(config.port, () => {
  logger.info(`ACAD Reserve running at http://localhost:${config.port}`);
  startJobs();
});

process.on("unhandledRejection", (err) => logger.error("Unhandled rejection: " + (err && err.stack || err)));
process.on("uncaughtException", (err) => logger.error("Uncaught exception: " + (err && err.stack || err)));
