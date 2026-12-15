// Professors reserve rooms in 30-minute slots, check in ("I am here"), end early, cancel.
const express = require("express");
const { query, transaction, dbNow } = require("../db");
const { requireRole, requireLogin } = require("../auth");
const { getSettings } = require("../settings");
const { notify } = require("../notify");
const { HttpError, bad, dayName, isDate, toMinutes, toTime, wrap } = require("../util");

const router = express.Router();

// Restricted rooms (Engineering and Medicine labs and lecture rooms) can only be reserved by professors of the
// room's own college. A restricted room with no college is locked for everyone.
async function checkRestrictions(conn, room, user) {
  if (room.restricted) {
    if (!room.college_id) throw bad(`Room ${room.room_label} is locked and can't be reserved.`);
    if (user.college_id !== room.college_id) throw bad(`Room ${room.room_label} is only for faculty of its own college.`);
  }
}

// The website sends names ("205", "Calculus II · MATH 201", "BSIT"); find them, or create the subject and course.
async function resolveNames(conn, body, user) {
  const [[room]] = await conn.query(
    "SELECT room_id FROM rooms WHERE room_label = ? OR room_id = ? LIMIT 1",
    [String(body.room || ""), Number(body.room_id) || 0]
  );
  if (!room && !body.room_id) throw bad("Unknown room.");

  let subjectId = body.subject_id;
  if (!subjectId) {
    // The form sends the subject name and code as separate fields; older clients send "Name · CODE" in one.
    const explicit = body.subject_name && body.subject_code;
    const [namePart, codePart] = explicit
      ? [String(body.subject_name).trim(), String(body.subject_code).trim()]
      : String(body.subject || "").split("·").map((t) => t.trim());
    const name = namePart || "";
    const code = (codePart || name).slice(0, 15).toUpperCase();
    if (!name) throw bad("Enter the subject.");
    if (explicit && !code) throw bad("Enter the subject code.");
    // a subject is identified by its code (subject_code is UNIQUE), so a known code reuses that subject
    const [[found]] = explicit
      ? await conn.query("SELECT subject_id FROM subjects WHERE subject_code = ? LIMIT 1", [code])
      : await conn.query("SELECT subject_id FROM subjects WHERE subject_code = ? OR subject_name = ? LIMIT 1", [code, name]);
    if (found) subjectId = found.subject_id;
    else subjectId = (await conn.query("INSERT INTO subjects (subject_code, subject_name) VALUES (?, ?)", [code, name.slice(0, 100)]))[0].insertId;
  }

  let courseId = body.course_id;
  if (!courseId) {
    const text = String(body.course || "").trim();
    if (!text) throw bad("Enter the course.");
    const [[found]] = await conn.query("SELECT course_id FROM courses WHERE course_code = ? OR course_name = ? LIMIT 1", [text, text]);
    if (found) courseId = found.course_id;
    else {
      const [[college]] = user.college_id ? [[{ college_id: user.college_id }]] : await conn.query("SELECT college_id FROM colleges ORDER BY college_id LIMIT 1");
      const code = text.replace(/[^A-Za-z0-9]/g, "").slice(0, 10) || "COURSE";
      courseId = (await conn.query("INSERT IGNORE INTO courses (college_id, course_code, course_name) VALUES (?, ?, ?)", [college.college_id, code, text.slice(0, 100)]))[0].insertId;
      if (!courseId) courseId = (await conn.query("SELECT course_id FROM courses WHERE course_code = ?", [code]))[0][0].course_id;
    }
  }
  return { room_id: room ? room.room_id : body.room_id, subject_id: subjectId, course_id: courseId };
}

router.post("/", requireRole("Professor"), wrap(async (req, res) => {
  const { section_name, date, time_in, time_out } = req.body;
  const year_level = parseInt(String(req.body.year_level), 10);
  const settings = await getSettings();

  // ---- check the form itself ----
  if (!isDate(date)) throw bad("Pick a date.");
  const inMin = toMinutes(time_in);
  const outMin = toMinutes(time_out);
  if (inMin === null || outMin === null) throw bad("Pick a start and end time.");
  if (outMin <= inMin) throw bad("The end time must be after the start time.");
  if (inMin % settings.slotMinutes || outMin % settings.slotMinutes) throw bad(`Times must be in ${settings.slotMinutes}-minute steps.`);
  if (inMin < toMinutes(settings.dayStart) || outMin > toMinutes(settings.dayEnd)) {
    throw bad(`Rooms can be reserved from ${settings.dayStart} to ${settings.dayEnd} only.`);
  }
  if ((outMin - inMin) > settings.maxHours * 60) throw bad(`A reservation can be at most ${settings.maxHours} hours.`);
  const year = year_level;
  if (!(year >= 1 && year <= 4) || !String(section_name || "").trim()) throw bad("Enter the year level and section.");

  const now = await dbNow();
  if (date < now.date || (date === now.date && outMin <= toMinutes(now.time))) throw bad("That time has already passed.");

  const result = await transaction(async (conn) => {
    // Lock first, read after: this is the very first statement, so a second booking for the same room waits
    // here until the first one is saved, then sees it. (Reading before locking would use an older snapshot
    // and miss the other booking, which is how two devices could double-book.)
    await conn.query("SELECT user_id FROM users WHERE user_id = ? FOR UPDATE", [req.user.user_id]);
    await conn.query("SELECT room_id FROM rooms WHERE room_label = ? OR room_id = ? FOR UPDATE", [String(req.body.room || ""), Number(req.body.room_id) || 0]);
    const ids = await resolveNames(conn, req.body, req.user);
    const room_id = ids.room_id, subject_id = ids.subject_id, course_id = ids.course_id;
    const [[room]] = await conn.query("SELECT * FROM rooms WHERE room_id = ? FOR UPDATE", [room_id]);
    if (!room) throw new HttpError(404, "Room not found.");
    if (!room.is_active) throw bad(`Room ${room.room_label} is not available right now. The admin has closed it.`);
    const [[course]] = await conn.query("SELECT * FROM courses WHERE course_id = ?", [course_id]);
    const [[subject]] = await conn.query("SELECT subject_id FROM subjects WHERE subject_id = ?", [subject_id]);
    if (!course || !subject) throw bad("Choose a subject and a course.");

    await checkRestrictions(conn, room, req.user);

    // At most N active hand-made reservations at once.
    const [[{ active }]] = await conn.query(
      `SELECT COUNT(*) AS active FROM reservations
        WHERE professor_id = ? AND schedule_id IS NULL AND status IN ('reserved','in_use')
          AND TIMESTAMP(reservation_date, time_out) > NOW() FOR UPDATE`,
      [req.user.user_id]
    );
    if (active >= settings.maxActiveBookings) {
      throw bad(`You already have ${settings.maxActiveBookings} active reservations. Finish or cancel one first.`);
    }

    // A professor can't be in two rooms at once: no overlap with their own reservations or classes.
    const [ownClash] = await conn.query(
      `SELECT rm.room_label, r.time_in, r.time_out FROM reservations r JOIN rooms rm ON rm.room_id = r.room_id
        WHERE r.professor_id = ? AND r.reservation_date = ? AND r.status IN ('reserved','in_use')
          AND r.time_in < ? AND r.time_out > ? LIMIT 1 FOR UPDATE`,
      [req.user.user_id, date, toTime(outMin), toTime(inMin)]
    );
    if (ownClash.length) throw bad(`You already have Room ${ownClash[0].room_label} reserved during that time. Cancel it first, or choose another time.`);

    const [ownClass] = await conn.query(
      `SELECT rm.room_label FROM class_schedules cs
         JOIN semesters sem ON sem.semester_id = cs.semester_id JOIN rooms rm ON rm.room_id = cs.room_id
        WHERE cs.professor_id = ? AND cs.day_of_week = ? AND ? BETWEEN sem.start_date AND sem.end_date
          AND cs.time_start < ? AND cs.time_end > ?
          AND NOT EXISTS (SELECT 1 FROM class_cancellations cc WHERE cc.schedule_id = cs.schedule_id AND cc.cancel_date = ?)
        LIMIT 1`,
      [req.user.user_id, dayName(date), date, toTime(outMin), toTime(inMin), date]
    );
    if (ownClass.length) throw bad(`You already have a class in Room ${ownClass[0].room_label} during that time.`);

    // Conflicts with other reservations and with scheduled classes.
    const [clash] = await conn.query(
      `SELECT 1 FROM reservations
        WHERE room_id = ? AND reservation_date = ? AND status IN ('reserved','in_use')
          AND time_in < ? AND time_out > ? LIMIT 1 FOR UPDATE`,
      [room.room_id, date, toTime(outMin), toTime(inMin)]
    );
    if (clash.length) throw bad("Someone already reserved part of that time.");

    const [classClash] = await conn.query(
      `SELECT cs.time_start, cs.time_end FROM class_schedules cs
         JOIN semesters sem ON sem.semester_id = cs.semester_id
        WHERE cs.room_id = ? AND cs.day_of_week = ? AND ? BETWEEN sem.start_date AND sem.end_date
          AND cs.time_start < ? AND cs.time_end > ?
          AND NOT EXISTS (SELECT 1 FROM class_cancellations cc WHERE cc.schedule_id = cs.schedule_id AND cc.cancel_date = ?)
        LIMIT 1`,
      [room.room_id, dayName(date), date, toTime(outMin), toTime(inMin), date]
    );
    if (classClash.length) throw bad("A scheduled class uses the room during that time.");

    // Loophole rule: no booking that starts exactly when your own class in this room ends.
    const [followOn] = await conn.query(
      `SELECT 1 FROM class_schedules cs
        WHERE cs.room_id = ? AND cs.professor_id = ? AND cs.day_of_week = ? AND cs.time_end = ? LIMIT 1`,
      [room.room_id, req.user.user_id, dayName(date), toTime(inMin)]
    );
    if (followOn.length) throw bad("You can't book right after your own class in this room. Ask the admin to schedule it instead.");

    // Find or create the section (course + year + name).
    const name = String(section_name).trim().toUpperCase();
    const [[found]] = await conn.query(
      "SELECT section_id FROM sections WHERE course_id = ? AND year_level = ? AND section_name = ?",
      [course.course_id, year, name]
    );
    let sectionId = found && found.section_id;
    if (!sectionId) {
      const [ins] = await conn.query("INSERT INTO sections (course_id, year_level, section_name) VALUES (?, ?, ?)", [course.course_id, year, name]);
      sectionId = ins.insertId;
    }

    const [ins] = await conn.query(
      `INSERT INTO reservations (room_id, professor_id, subject_id, section_id, reservation_date, time_in, time_out)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [room.room_id, req.user.user_id, subject.subject_id, sectionId, date, toTime(inMin), toTime(outMin)]
    );
    return { reservation_id: ins.insertId, room_label: room.room_label };
  });

  await notify(req.user.user_id, "Booking Confirmed",
    `Room ${result.room_label} is reserved on ${date}, ${time_in} to ${time_out}. Scan the room QR and tap "I am here" from ${settings.graceMinutes} minutes before the start until ${settings.lateMinutes} minutes after it.`,
    { reservationId: result.reservation_id, email: true });
  res.status(201).json(result);
}));

const MINE_SQL = `
  SELECT r.reservation_id, r.room_id, rm.room_label, rm.floor_no, r.reservation_date, r.time_in, r.time_out,
         r.status, r.checked_in_at, r.schedule_id, s.subject_code, s.subject_name,
         CONCAT(c.course_code, ' ', sec.year_level, '-', sec.section_name) AS section
    FROM reservations r
    JOIN rooms rm ON rm.room_id = r.room_id
    JOIN subjects s ON s.subject_id = r.subject_id
    JOIN sections sec ON sec.section_id = r.section_id
    JOIN courses c ON c.course_id = sec.course_id`;

// Admin: every reservation ever made (and the day copies of scheduled classes that were checked in),
// newest first, with filters and pages. ?q= professor, email, subject or room  &status=  &type=manual|class  &from= &to=
router.get("/history", requireRole("Administrator"), wrap(async (req, res) => {
  const where = ["1 = 1"];
  const params = [];
  const q = String(req.query.q || "").trim();
  if (q) {
    where.push("(u.full_name LIKE ? OR u.email LIKE ? OR s.subject_code LIKE ? OR s.subject_name LIKE ? OR rm.room_label LIKE ?)");
    params.push(...Array(5).fill("%" + q + "%"));
  }
  const status = String(req.query.status || "");
  if (["reserved", "in_use", "completed", "expired", "cancelled"].includes(status)) {
    where.push("r.status = ?");
    params.push(status);
  }
  if (req.query.type === "manual") where.push("r.schedule_id IS NULL");
  if (req.query.type === "class") where.push("r.schedule_id IS NOT NULL");
  if (isDate(req.query.from)) { where.push("r.reservation_date >= ?"); params.push(req.query.from); }
  if (isDate(req.query.to)) { where.push("r.reservation_date <= ?"); params.push(req.query.to); }

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 1000);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  const from = `FROM reservations r
      JOIN rooms rm ON rm.room_id = r.room_id
      JOIN users u ON u.user_id = r.professor_id
      JOIN subjects s ON s.subject_id = r.subject_id
      JOIN sections sec ON sec.section_id = r.section_id
      JOIN courses c ON c.course_id = sec.course_id
     WHERE ${where.join(" AND ")}`;
  const [{ total }] = await query(`SELECT COUNT(*) AS total ${from}`, params);
  const rows = await query(
    `SELECT r.reservation_id, r.reservation_date, r.time_in, r.time_out, r.status, r.created_at, r.checked_in_at, r.released_at,
            (r.schedule_id IS NOT NULL) AS is_class, rm.room_label, rm.floor_no, u.full_name, u.email,
            s.subject_code, s.subject_name, CONCAT(c.course_code, ' ', sec.year_level, '-', sec.section_name) AS section
       ${from}
      ORDER BY r.reservation_date DESC, r.time_in DESC, r.reservation_id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  res.json({ total, rows });
}));

router.get("/mine", requireRole("Professor"), wrap(async (req, res) => {
  const rows = await query(
    MINE_SQL + ` WHERE r.professor_id = ? AND r.reservation_date >= CURDATE() - INTERVAL 7 DAY
      ORDER BY r.reservation_date, r.time_in`,
    [req.user.user_id]
  );
  res.json({ reservations: rows });
}));

async function ownReservation(req) {
  const [row] = await query("SELECT * FROM reservations WHERE reservation_id = ?", [req.params.id]);
  if (!row) throw new HttpError(404, "Reservation not found.");
  if (row.professor_id !== req.user.user_id && req.user.role !== "Administrator") throw new HttpError(403, "That is not your reservation.");
  return row;
}

// "I am here": only the booking professor, from graceMinutes before the start until lateMinutes after it
// (a booking made inside that window can check in until graceMinutes after it was booked).
router.post("/:id/check-in", requireRole("Professor"), wrap(async (req, res) => {
  const row = await ownReservation(req);
  const settings = await getSettings();
  if (row.status !== "reserved") throw bad("This reservation can't be checked in.");
  const [ok] = await query(
    `SELECT 1 AS ok FROM DUAL WHERE NOW() >= TIMESTAMP(?, ?) - INTERVAL ? MINUTE
        AND NOW() < GREATEST(TIMESTAMP(?, ?) + INTERVAL ? MINUTE, ? + INTERVAL ? MINUTE)`,
    [row.reservation_date, row.time_in, settings.graceMinutes, row.reservation_date, row.time_in, settings.lateMinutes, row.created_at, settings.graceMinutes]
  );
  if (!ok) throw bad(`Check-in opens ${settings.graceMinutes} minutes before the start time and closes ${settings.lateMinutes} minutes after it.`);
  await query("UPDATE reservations SET status = 'in_use', checked_in_at = NOW() WHERE reservation_id = ?", [row.reservation_id]);
  res.json({ ok: true });
}));

// Cancel before the class, or end it early once it is running. The end time is never extended.
router.post("/:id/cancel", requireLogin, wrap(async (req, res) => {
  const row = await ownReservation(req);
  if (!["reserved", "in_use"].includes(row.status)) throw bad("This reservation is already finished.");
  const status = row.status === "in_use" ? "completed" : "cancelled";
  await query("UPDATE reservations SET status = ?, released_at = NOW() WHERE reservation_id = ?", [status, row.reservation_id]);
  res.json({ ok: true, status });
}));

module.exports = router;
