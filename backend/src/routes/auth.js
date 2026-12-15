// Register (email -> PIN -> password), login, password reset.
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const config = require("../config");
const { query } = require("../db");
const { issueSession, clearSession, requireLogin } = require("../auth");
const { sendMail } = require("../mailer");
const { HttpError, bad, wrap } = require("../util");

const router = express.Router();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const failures = new Map();   // email -> { count, lockedUntil }  (5 wrong passwords = 30 second lock)

function cleanEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  if (!EMAIL.test(email)) throw bad("Enter a valid email address.");
  return email;
}

async function sendPin(user, purpose) {
  const pin = String(Math.floor(100000 + Math.random() * 900000));
  await query(
    "UPDATE users SET pin_hash = ?, pin_purpose = ?, pin_expires_at = NOW() + INTERVAL ? MINUTE WHERE user_id = ?",
    [await bcrypt.hash(pin, 8), purpose, config.pinMinutes, user.user_id]
  );
  const status = await sendMail(
    user.email,
    "Your ACAD Reserve PIN",
    `Your PIN is ${pin}. It works once and expires in ${config.pinMinutes} minutes.`
  );
  await query(
    `INSERT INTO notifications (user_id, notif_type, message, channel, delivery_status)
     VALUES (?, 'PIN', 'A verification PIN was sent to your email.', 'Email', ?)`,
    [user.user_id, status]
  );
}

// A PIN is checked once; success gives a short "set password" token.
async function checkPin(user, purpose, pin) {
  const [row] = await query(
    `SELECT pin_hash FROM users
      WHERE user_id = ? AND pin_purpose = ? AND pin_hash IS NOT NULL AND pin_expires_at > NOW()`,
    [user.user_id, purpose]
  );
  if (!row || !(await bcrypt.compare(String(pin || ""), row.pin_hash))) {
    throw bad("That PIN is wrong or has expired.");
  }
  await query("UPDATE users SET pin_hash = NULL, pin_purpose = NULL, pin_expires_at = NULL WHERE user_id = ?", [user.user_id]);
  return jwt.sign({ id: user.user_id, purpose }, config.jwtSecret, { expiresIn: "10m" });
}

router.post("/register", wrap(async (req, res) => {
  const email = cleanEmail(req.body.email);
  const fullName = String(req.body.full_name || "").trim() || email.split("@")[0];
  const roleName = req.body.role === "Student" ? "Student" : "Professor";

  const [existing] = await query("SELECT user_id, password_hash FROM users WHERE email = ?", [email]);
  if (existing && existing.password_hash) throw bad("This email already has an account. Log in instead.");

  let userId = existing && existing.user_id;
  if (!userId) {
    const [role] = await query("SELECT role_id FROM roles WHERE role_name = ?", [roleName]);
    const result = await query(
      "INSERT INTO users (role_id, full_name, email, is_verified) VALUES (?, ?, ?, 0)",
      [role.role_id, fullName, email]
    );
    userId = result.insertId;
  }
  await sendPin({ user_id: userId, email }, "registration");
  res.json({ ok: true, message: "PIN sent. Check your email." });
}));

router.post("/verify-pin", wrap(async (req, res) => {
  const email = cleanEmail(req.body.email);
  const purpose = req.body.purpose === "password_reset" ? "password_reset" : "registration";
  const [user] = await query("SELECT user_id FROM users WHERE email = ?", [email]);
  if (!user) throw bad("That PIN is wrong or has expired.");
  const setupToken = await checkPin(user, purpose, req.body.pin);
  res.json({ ok: true, setupToken });
}));

router.post("/set-password", wrap(async (req, res) => {
  let claims;
  try {
    claims = jwt.verify(String(req.body.setupToken || ""), config.jwtSecret);
  } catch (err) {
    throw bad("Your PIN check expired. Start again.");
  }
  const password = String(req.body.password || "");
  if (password.length < 8) throw bad("Use at least 8 characters.");
  await query("UPDATE users SET password_hash = ?, is_verified = 1 WHERE user_id = ?", [await bcrypt.hash(password, 10), claims.id]);
  if (req.body.college_code) {
    const [college] = await query("SELECT college_id FROM colleges WHERE college_code = ?", [String(req.body.college_code)]);
    if (!college) throw bad("Unknown college.");
    await query("UPDATE users SET college_id = ? WHERE user_id = ?", [college.college_id, claims.id]);
  }
  const [user] = await query("SELECT user_id FROM users WHERE user_id = ?", [claims.id]);
  issueSession(res, user);
  res.json({ ok: true });
}));

router.post("/login", wrap(async (req, res) => {
  const email = cleanEmail(req.body.email);
  const lock = failures.get(email);
  if (lock && lock.lockedUntil > Date.now()) {
    const seconds = Math.ceil((lock.lockedUntil - Date.now()) / 1000);
    throw new HttpError(429, `Too many tries. Wait ${seconds} seconds.`);
  }
  const [user] = await query("SELECT user_id, password_hash, is_active FROM users WHERE email = ?", [email]);
  const ok = user && user.is_active && user.password_hash && (await bcrypt.compare(String(req.body.password || ""), user.password_hash));
  if (!ok) {
    const entry = failures.get(email) || { count: 0, lockedUntil: 0 };
    entry.count += 1;
    if (entry.count >= config.lockAttempts) {
      entry.count = 0;
      entry.lockedUntil = Date.now() + config.lockSeconds * 1000;
    }
    failures.set(email, entry);
    throw new HttpError(401, "Wrong email or password.");
  }
  failures.delete(email);
  issueSession(res, user);
  res.json({ ok: true });
}));

router.post("/forgot", wrap(async (req, res) => {
  const email = cleanEmail(req.body.email);
  const [user] = await query("SELECT user_id, email FROM users WHERE email = ? AND password_hash IS NOT NULL", [email]);
  if (!user) throw new HttpError(404, "No account found for this email. Please register first.");
  await sendPin(user, "password_reset");
  res.json({ ok: true, message: "A PIN was sent to your email." });
}));

router.post("/logout", (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

router.get("/me", requireLogin, (req, res) => res.json({ user: req.user }));

module.exports = router;
