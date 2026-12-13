// Lookups for the forms, notifications, and the admin panels (rules, semesters, users, reports).
const express = require("express");
const { query } = require("../db");
const { requireRole, requireLogin } = require("../auth");
const { getSettings, DEFAULTS } = require("../settings");
const { bad, isDate, wrap } = require("../util");

const router = express.Router();

// Lists that fill the dropdowns (public).
router.get("/lookups", wrap(async (req, res) => {
  res.json({
    colleges: await query("SELECT college_id, college_code, college_name FROM colleges ORDER BY college_code"),
    courses: await query("SELECT course_id, college_id, course_code, course_name FROM courses ORDER BY course_code"),
    subjects: await query("SELECT subject_id, subject_code, subject_name FROM subjects ORDER BY subject_code"),
    semesters: await query("SELECT semester_id, school_year, term, start_date, end_date FROM semesters ORDER BY start_date DESC"),
    settings: await getSettings()
  });
}));

// ---- alerts ----
router.get("/notifications", requireLogin, wrap(async (req, res) => {
  res.json({
    notifications: await query(
      "SELECT notification_id, notif_type, message, created_at, is_read FROM notifications WHERE user_id = ? AND notif_type <> 'PIN' ORDER BY notification_id DESC LIMIT 50",
      [req.user.user_id]
    )
  });
}));

router.post("/notifications/read", requireLogin, wrap(async (req, res) => {
  await query("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [req.user.user_id]);
  res.json({ ok: true });
}));

// ---- booking rules (the admin can change them) ----
router.put("/settings", requireRole("Administrator"), wrap(async (req, res) => {
  const map = { maxActiveBookings: "max_active_bookings", maxHours: "max_hours" };
  for (const [field, key] of Object.entries(map)) {
    if (req.body[field] === undefined) continue;
    const value = Number(req.body[field]);
    const okay = field === "maxHours" ? value >= 0.5 && value <= 12 : Number.isInteger(value) && value >= 1 && value <= 20;
    if (!okay) throw bad("Use 1 to 20 reservations, and 0.5 to 12 hours.");
    await query("INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [key, String(value)]);
  }
  res.json({ settings: await getSettings() });
}));

router.post("/settings/reset", requireRole("Administrator"), wrap(async (req, res) => {
  for (const key of ["max_active_bookings", "max_hours"]) {
    await query("INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [key, DEFAULTS[key]]);
  }
  res.json({ settings: await getSettings() });
}));

// ---- semesters ----
router.post("/semesters", requireRole("Administrator"), wrap(async (req, res) => {
  const { school_year: year, term, start_date: start, end_date: end } = req.body;
  if (!year || !term || !isDate(start) || !isDate(end) || end <= start) throw bad("Fill in the school year, term and valid dates.");
  const result = await query("INSERT INTO semesters (school_year, term, start_date, end_date) VALUES (?, ?, ?, ?)", [year, term, start, end]);
  res.status(201).json({ semester_id: result.insertId });
}));

// ---- accounts and reports ----
router.get("/users", requireRole("Administrator"), wrap(async (req, res) => {
  res.json({
    users: await query(
      `SELECT u.user_id, u.full_name, u.email, r.role_name AS role, u.is_active, u.is_verified, u.created_at
         FROM users u JOIN roles r ON r.role_id = u.role_id ORDER BY u.created_at DESC LIMIT 500`
    )
  });
}));

router.put("/users/:id", requireRole("Administrator"), wrap(async (req, res) => {
  await query("UPDATE users SET is_active = ? WHERE user_id = ?", [req.body.is_active ? 1 : 0, req.params.id]);
  res.json({ ok: true });
}));

router.get("/reports/usage", requireRole("Administrator"), wrap(async (req, res) => {
  res.json({
    by_room: await query(
      `SELECT rm.room_label, COUNT(*) AS reservations, SUM(r.status = 'completed') AS completed,
              SUM(r.status = 'expired') AS expired, SUM(r.status = 'cancelled') AS cancelled
         FROM reservations r JOIN rooms rm ON rm.room_id = r.room_id
        GROUP BY rm.room_id, rm.room_label ORDER BY reservations DESC`
    ),
    cancelled_classes: await query(
      `SELECT cc.cancel_date, s.subject_code, rm.room_label, cc.reason
         FROM class_cancellations cc
         JOIN class_schedules cs ON cs.schedule_id = cc.schedule_id
         JOIN subjects s ON s.subject_id = cs.subject_id
         JOIN rooms rm ON rm.room_id = cs.room_id
        ORDER BY cc.cancel_date DESC LIMIT 200`
    )
  });
}));

module.exports = router;
