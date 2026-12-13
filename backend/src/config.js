require("dotenv").config();

module.exports = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET || "dev-only-secret",
  tzOffset: process.env.TZ_OFFSET || "+08:00",
  publicUrl: (process.env.PUBLIC_URL || "http://localhost:3000").replace(/\/$/, ""),
  db: {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "acad_reserve",
    // Cloud databases (TiDB Cloud, Aiven...) require an encrypted connection: set DB_SSL=true
    ...(process.env.DB_SSL === "true" ? { ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true } } : {})
  },
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.MAIL_FROM || "ACAD Reserve <no-reply@example.com>"
  },
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX) || 200,
  pinMinutes: 10,
  lockAttempts: 5,
  lockSeconds: 30
};
