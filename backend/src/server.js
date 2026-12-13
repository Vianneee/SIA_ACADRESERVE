const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const config = require("./config");
const { loadUser } = require("./auth");
const { startJobs } = require("./jobs");

const app = express();
app.use(express.json({ limit: "2mb" }));     // schedule uploads send the file's rows as JSON
app.use(cookieParser());
app.use(loadUser);

app.use("/api/auth", require("./routes/auth"));
app.use("/api/rooms", require("./routes/rooms"));
app.use("/api/reservations", require("./routes/reservations"));
app.use("/api/schedule", require("./routes/schedule"));
app.use("/api/slots", require("./routes/slots"));
app.use("/api", require("./routes/admin"));

app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

// The website itself (the public folder).
app.use(express.static(path.join(__dirname, "..", "..", "public")));

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? "Something went wrong on the server." : err.message });
});

app.listen(config.port, () => {
  console.log(`ACAD Reserve running at http://localhost:${config.port}`);
  startJobs();
});
