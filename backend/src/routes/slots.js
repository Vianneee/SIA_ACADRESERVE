// One list of everything on the calendar (classes from the admin's schedule + professors' reservations)
// for the next few days. The website draws the seat map from this. Public; "mine" is filled in when logged in.
const express = require("express");
const { query, dbNow } = require("../db");
const { getSettings } = require("../settings");
const cache = require("../cache");
const { toMinutes } = require("../util");
const { dayName, wrap } = require("../util");

const router = express.Router();
const YEAR = ["", "1st Year", "2nd Year", "3rd Year", "4th Year"];

function addDays(dateText, n) {
  const d = new Date(dateText + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const hhmm = (t) => String(t).slice(0, 5);

// The calendar is the same for everybody, so it is cached; only "mine" is filled in per visitor.
async function loadSlots(days) {
  const { date: today, time: nowTime } = await dbNow();
  const { lateMinutes } = await getSettings();
  const last = addDays(today, days);
  const out = [];

  // Hand-made reservations still going or coming
  const bookings = await query(
    `SELECT r.reservation_id, r.reservation_date, r.time_in, r.time_out, r.status, r.created_at, r.professor_id,
            rm.room_label, u.full_name, s.subject_code, s.subject_name, c.course_code, sec.year_level, sec.section_name
       FROM reservations r
       JOIN rooms rm ON rm.room_id = r.room_id
       JOIN users u ON u.user_id = r.professor_id
       JOIN subjects s ON s.subject_id = r.subject_id
       JOIN sections sec ON sec.section_id = r.section_id
       JOIN courses c ON c.course_id = sec.course_id
      WHERE r.schedule_id IS NULL AND r.status IN ('reserved','in_use')
        AND r.reservation_date BETWEEN ? AND ?`,
    [today, last]
  );
  bookings.forEach((r) => out.push({
    id: "r" + r.reservation_id, reservationId: r.reservation_id, room: r.room_label, source: "manual",
    date: r.reservation_date, start: hhmm(r.time_in), end: hhmm(r.time_out),
    professor: r.full_name, subject: `${r.subject_name} · ${r.subject_code}`, course: r.course_code,
    year: YEAR[r.year_level], section: r.section_name,
    checkedIn: r.status === "in_use", createdAt: r.created_at, pid: r.professor_id
  }));

  // Weekly classes from the schedule, expanded into dates
  const classes = await query(
    `SELECT cs.schedule_id, cs.day_of_week, cs.time_start, cs.time_end, cs.professor_id, sem.start_date, sem.end_date,
            rm.room_label, u.full_name, s.subject_code, s.subject_name, c.course_code, sec.year_level, sec.section_name
       FROM class_schedules cs
       JOIN semesters sem ON sem.semester_id = cs.semester_id
       JOIN rooms rm ON rm.room_id = cs.room_id
       JOIN users u ON u.user_id = cs.professor_id
       JOIN subjects s ON s.subject_id = cs.subject_id
       JOIN sections sec ON sec.section_id = cs.section_id
       JOIN courses c ON c.course_id = sec.course_id
      WHERE sem.end_date >= ? AND sem.start_date <= ?`,
    [today, last]
  );
  const cancelled = new Set((await query(
    "SELECT schedule_id, cancel_date FROM class_cancellations WHERE cancel_date BETWEEN ? AND ?", [today, last]
  )).map((c) => c.schedule_id + "|" + c.cancel_date));
  const checkedIn = new Set((await query(
    `SELECT schedule_id, reservation_date FROM reservations
      WHERE schedule_id IS NOT NULL AND reservation_date BETWEEN ? AND ? AND status IN ('in_use','completed')`,
    [today, last]
  )).map((c) => c.schedule_id + "|" + c.reservation_date));

  for (let i = 0; i <= days; i += 1) {
    const date = addDays(today, i);
    const name = dayName(date);
    classes.filter((k) => k.day_of_week === name && date >= k.start_date && date <= k.end_date).forEach((k) => {
      const key = k.schedule_id + "|" + date;
      if (cancelled.has(key)) return;
      // A scheduled class nobody checked in to within the grace time gives the room back, like a reservation.
      if (date === today && !checkedIn.has(key) && toMinutes(nowTime) > toMinutes(hhmm(k.time_start)) + lateMinutes
          && toMinutes(nowTime) < toMinutes(hhmm(k.time_end))) return;
      out.push({
        id: `c${k.schedule_id}-${date}`, scheduleId: k.schedule_id, room: k.room_label, source: "admin",
        date, start: hhmm(k.time_start), end: hhmm(k.time_end),
        professor: k.full_name, subject: `${k.subject_name} · ${k.subject_code}`, course: k.course_code,
        year: YEAR[k.year_level], section: k.section_name,
        checkedIn: checkedIn.has(key), createdAt: null, pid: k.professor_id
      });
    });
  }
  return { today, slots: out };
}

router.get("/", wrap(async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 14, 1), 60);
  const key = "slots:" + days;
  let data = await cache.get(key);
  res.setHeader("X-Cache", data ? "HIT" : "MISS");
  if (!data) { data = await loadSlots(days); await cache.set(key, data, 15); }
  const me = req.user ? req.user.user_id : 0;
  // Visitors who are not logged in (students) see what is taken and when, but not which professor has it.
  res.json({
    today: data.today,
    slots: data.slots.map(({ pid, ...slot }) => ({ ...slot, professor: req.user ? slot.professor : "", mine: pid === me }))
  });
}));

module.exports = router;
