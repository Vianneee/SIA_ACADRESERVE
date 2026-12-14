// Semester class schedule: admin upload / manual entry, cancelling a class, "I am here" for a scheduled class.
const express = require("express");
const { query, transaction, dbNow } = require("../db");
const { requireRole, requireLogin } = require("../auth");
const { notify } = require("../notify");
const { HttpError, bad, dayName, isDate, toMinutes, toTime, wrap, DAYS } = require("../util");

const router = express.Router();

const CODES = { M: "Monday", T: "Tuesday", W: "Wednesday", Th: "Thursday", F: "Friday", S: "Saturday" };

// "MW" -> Monday, Wednesday   "TTh" -> Tuesday, Thursday   "Monday" also works
function parseDays(text) {
  const raw = String(text || "").trim();
  const whole = DAYS.find((d) => d.toLowerCase() === raw.toLowerCase());
  if (whole) return [whole];
  const days = [];
  for (let i = 0; i < raw.length; i += 1) {
    const two = raw.slice(i, i + 2);
    if (two === "Th" || two === "TH") { days.push("Thursday"); i += 1; }
    else if (CODES[raw[i].toUpperCase()]) days.push(CODES[raw[i].toUpperCase()]);
    else return [];
  }
  return days;
}

// Find (or create) the semester the dates belong to.
async function findSemester(conn, body) {
  if (body.semester_id) return body.semester_id;
  const sem = body.semester;
  if (!sem || !isDate(sem.start_date) || !isDate(sem.end_date) || sem.end_date < sem.start_date) {
    throw bad("Set the semester start and end dates.");
  }
  const [[found]] = await conn.query("SELECT semester_id FROM semesters WHERE start_date = ? AND end_date = ? LIMIT 1", [sem.start_date, sem.end_date]);
  if (found) return found.semester_id;
  const year = Number(sem.start_date.slice(0, 4));
  const month = Number(sem.start_date.slice(5, 7));
  const schoolYear = month >= 6 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
  const [ins] = await conn.query(
    "INSERT INTO semesters (school_year, term, start_date, end_date) VALUES (?, ?, ?, ?)",
    [schoolYear, String(sem.term || "Semester").slice(0, 20), sem.start_date, sem.end_date]
  );
  return ins.insertId;
}

const nameOf = (email) => {
  const words = email.split("@")[0].split(/[._-]+/).filter(Boolean);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") || email;
};

// Turns the names in an uploaded row into database ids. A professor who has not registered yet gets a
// placeholder account; it becomes theirs when they register with the same email.
async function lookup(conn, row, semesterId) {
  const get = async (sql, params) => (await conn.query(sql, params))[0][0];

  const room = await get("SELECT room_id, restricted, college_id, room_label FROM rooms WHERE room_label = ? OR room_number = ? ORDER BY room_label = ? DESC LIMIT 1", [row.room, row.room, row.room]);
  if (!room) throw bad(`Unknown room "${row.room}".`);
  if (room.restricted && !room.college_id) throw bad(`Room ${room.room_label} is locked and can't be scheduled.`);

  const email = String(row.professor_email || "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw bad("Invalid professor email.");
  let professor = await get("SELECT u.user_id, r.role_name FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.email = ?", [email]);
  if (!professor) {
    const role = await get("SELECT role_id FROM roles WHERE role_name = 'Professor'");
    const [ins] = await conn.query("INSERT INTO users (role_id, full_name, email, is_verified) VALUES (?, ?, ?, 0)", [role.role_id, String(row.professor_name || nameOf(email)).slice(0, 100), email]);
    professor = { user_id: ins.insertId, role_name: "Professor" };
  } else if (professor.role_name !== "Professor") {
    throw bad(`${email} is not a professor account.`);
  }

  const courseText = String(row.course || "").trim();
  if (!courseText || courseText === "-") throw bad("Missing course.");
  let course = await get("SELECT course_id FROM courses WHERE course_code = ? OR course_name = ? LIMIT 1", [courseText, courseText]);
  if (!course) {
    // a course the system does not know yet goes under the college named in the row (code or name), else the first one
    const college = (row.college && await get("SELECT college_id FROM colleges WHERE college_code = ? OR college_name = ? LIMIT 1", [String(row.college).trim(), String(row.college).trim()]))
      || await get("SELECT college_id FROM colleges ORDER BY college_id LIMIT 1");
    const code = courseText.replace(/[^A-Za-z0-9]/g, "").slice(0, 10) || "COURSE";
    await conn.query("INSERT IGNORE INTO courses (college_id, course_code, course_name) VALUES (?, ?, ?)", [college.college_id, code, courseText.slice(0, 100)]);
    course = await get("SELECT course_id FROM courses WHERE course_code = ?", [code]);
  }

  const subjectText = String(row.subject || row.subject_name || "").trim();
  if (!subjectText) throw bad("Missing subject.");
  const [namePart, codePart] = subjectText.split("·").map((t) => t.trim());
  const subjectCode = (row.subject_code || codePart || namePart).replace(/[^A-Za-z0-9 ]/g, "").slice(0, 15).toUpperCase();
  let subject = await get("SELECT subject_id FROM subjects WHERE subject_code = ? OR subject_name = ? LIMIT 1", [subjectCode, namePart]);
  if (!subject) {
    const [ins] = await conn.query("INSERT INTO subjects (subject_code, subject_name) VALUES (?, ?)", [subjectCode, namePart.slice(0, 100)]);
    subject = { subject_id: ins.insertId };
  }

  const year = parseInt(String(row.year), 10);
  const sectionName = String(row.section || "").trim().toUpperCase();
  if (!(year >= 1 && year <= 4) || !sectionName || sectionName === "-") throw bad("Missing year level or section.");
  let section = await get("SELECT section_id FROM sections WHERE course_id = ? AND year_level = ? AND section_name = ?", [course.course_id, year, sectionName]);
  if (!section) {
    const [ins] = await conn.query("INSERT INTO sections (course_id, year_level, section_name) VALUES (?, ?, ?)", [course.course_id, year, sectionName]);
    section = { section_id: ins.insertId };
  }
  return { roomId: room.room_id, roomLabel: room.room_label, professorId: professor.user_id, subjectId: subject.subject_id, sectionId: section.section_id, semesterId };
}

// Adds one class on one day. Throws if another class has the room then. A hand-made reservation that
// overlaps it is cancelled (the admin's class comes first) and its professor is told. Returns how many.
async function insertClass(conn, ids, adminId, day, start, end, method) {
  const [clash] = await conn.query(
    `SELECT 1 FROM class_schedules WHERE semester_id = ? AND room_id = ? AND day_of_week = ?
        AND time_start < ? AND time_end > ? LIMIT 1`,
    [ids.semesterId, ids.roomId, day, toTime(end), toTime(start)]
  );
  if (clash.length) throw bad(`Room ${ids.roomLabel} is already taken on ${day} at that time.`);
  await conn.query(
    `INSERT INTO class_schedules (semester_id, subject_id, section_id, professor_id, room_id, entered_by, day_of_week, time_start, time_end, entry_method)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [ids.semesterId, ids.subjectId, ids.sectionId, ids.professorId, ids.roomId, adminId, day, toTime(start), toTime(end), method]
  );

  const [victims] = await conn.query(
    `SELECT r.reservation_id, r.professor_id, r.reservation_date FROM reservations r
       JOIN semesters sem ON sem.semester_id = ?
      WHERE r.room_id = ? AND r.schedule_id IS NULL AND r.status = 'reserved'
        AND r.reservation_date >= CURDATE() AND r.reservation_date BETWEEN sem.start_date AND sem.end_date
        AND DAYNAME(r.reservation_date) = ? AND r.time_in < ? AND r.time_out > ?`,
    [ids.semesterId, ids.roomId, day, toTime(end), toTime(start)]
  );
  for (const v of victims) {
    await conn.query("UPDATE reservations SET status = 'cancelled', released_at = NOW() WHERE reservation_id = ?", [v.reservation_id]);
    await conn.query(
      `INSERT INTO notifications (user_id, reservation_id, notif_type, message, channel, delivery_status)
       VALUES (?, ?, 'Reservation Cancelled', ?, 'Email', 'Queued')`,
      [v.professor_id, v.reservation_id, `Your reservation of Room ${ids.roomLabel} on ${v.reservation_date} was cancelled because the admin scheduled a class then.`]
    );
  }
  return victims.length;
}

function readRow(row) {
  const days = parseDays(row.days);
  const start = toMinutes(row.time_start);
  const end = toMinutes(row.time_end);
  if (!days.length) throw bad(`Days "${row.days}" are not valid. Use MW, TTh, MWF or a day name.`);
  if (start === null || end === null || end <= start) throw bad("Check the start and end time.");
  return { days, start, end };
}

// The browser reads the CSV/Excel file and sends its rows here as JSON (one row per day).
router.post("/upload", requireRole("Administrator"), wrap(async (req, res) => {
  const { file_name: fileName, rows } = req.body;
  if (!Array.isArray(rows) || !rows.length) throw bad("The file has no rows.");

  const problems = [];
  const overridden = [];
  let imported = 0;
  let semesterId = null;
  await transaction(async (conn) => {
    semesterId = await findSemester(conn, req.body);
    for (let i = 0; i < rows.length; i += 1) {
      try {
        const { days, start, end } = readRow(rows[i]);
        const ids = await lookup(conn, rows[i], semesterId);
        for (const day of days) {
          overridden.push(...Array(await insertClass(conn, ids, req.user.user_id, day, start, end, "file")).fill(ids.roomLabel));
          imported += 1;
        }
      } catch (err) {
        if (!(err instanceof HttpError)) throw err;
        problems.push({ row: rows[i].row || i + 1, problem: err.message });
      }
    }
  });
  res.json({ imported, problems, overridden });
}));

router.post("/", requireRole("Administrator"), wrap(async (req, res) => {
  const { days, start, end } = readRow(req.body);
  const overridden = [];
  await transaction(async (conn) => {
    const ids = await lookup(conn, req.body, await findSemester(conn, req.body));
    for (const day of days) {
      overridden.push(...Array(await insertClass(conn, ids, req.user.user_id, day, start, end, "manual")).fill(ids.roomLabel));
    }
  });
  res.status(201).json({ ok: true, overridden });
}));

const LIST_SQL = `
  SELECT cs.schedule_id, cs.day_of_week, cs.time_start, cs.time_end, rm.room_label, s.subject_name, s.subject_code,
         u.full_name AS professor, u.email AS professor_email, col.college_code,
         c.course_code, sec.year_level, sec.section_name, cs.entry_method,
         sem.school_year, sem.term, sem.start_date, sem.end_date
    FROM class_schedules cs
    JOIN semesters sem ON sem.semester_id = cs.semester_id
    JOIN rooms rm ON rm.room_id = cs.room_id
    JOIN subjects s ON s.subject_id = cs.subject_id
    JOIN users u ON u.user_id = cs.professor_id
    LEFT JOIN colleges col ON col.college_id = u.college_id
    JOIN sections sec ON sec.section_id = cs.section_id
    JOIN courses c ON c.course_id = sec.course_id`;

router.get("/", requireLogin, wrap(async (req, res) => {
  const admin = req.user.role === "Administrator";
  const rows = await query(
    LIST_SQL + (admin ? "" : " WHERE cs.professor_id = ?") + " ORDER BY FIELD(cs.day_of_week,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'), cs.time_start",
    admin ? [] : [req.user.user_id]
  );
  res.json({ classes: rows });
}));

router.delete("/:id", requireRole("Administrator"), wrap(async (req, res) => {
  const [klass] = await query("SELECT professor_id, room_id FROM class_schedules WHERE schedule_id = ?", [req.params.id]);
  if (!klass) throw new HttpError(404, "Class not found.");
  await query("DELETE FROM class_schedules WHERE schedule_id = ?", [req.params.id]);
  await notify(klass.professor_id, "Class Cancelled", "The admin removed one of your classes from the schedule.", { email: false });
  res.json({ ok: true });
}));

// Cancel one date of a class: the room becomes Vacant and the section's students are alerted.
router.post("/:id/cancel", requireLogin, wrap(async (req, res) => {
  const [klass] = await query(
    `SELECT cs.*, s.subject_code FROM class_schedules cs JOIN subjects s ON s.subject_id = cs.subject_id WHERE cs.schedule_id = ?`,
    [req.params.id]
  );
  if (!klass) throw new HttpError(404, "Class not found.");
  if (klass.professor_id !== req.user.user_id && req.user.role !== "Administrator") throw new HttpError(403, "That is not your class.");
  const date = req.body.date || (await dbNow()).date;
  if (!isDate(date) || dayName(date) !== klass.day_of_week) throw bad(`That date is not a ${klass.day_of_week}.`);

  const [exists] = await query("SELECT 1 FROM class_cancellations WHERE schedule_id = ? AND cancel_date = ?", [klass.schedule_id, date]);
  if (exists) throw bad("This class is already cancelled for that date.");
  const ins = await query(
    "INSERT INTO class_cancellations (schedule_id, cancelled_by, cancel_date, reason) VALUES (?, ?, ?, ?)",
    [klass.schedule_id, req.user.user_id, date, String(req.body.reason || "").slice(0, 200) || null]
  );
  const students = await query("SELECT user_id FROM users WHERE section_id = ? AND is_active = 1", [klass.section_id]);
  for (const student of students) {
    await notify(student.user_id, "Class Cancelled", `${klass.subject_code} on ${date} is cancelled.`, { cancellationId: ins.insertId, email: false });
  }
  res.json({ ok: true, students_alerted: students.length });
}));

// "I am here" for a scheduled class: keeps a reservation record for today, in use.
router.post("/:id/check-in", requireRole("Professor"), wrap(async (req, res) => {
  const [klass] = await query("SELECT * FROM class_schedules WHERE schedule_id = ? AND professor_id = ?", [req.params.id, req.user.user_id]);
  if (!klass) throw new HttpError(404, "Class not found.");
  const now = await dbNow();
  if (dayName(now.date) !== klass.day_of_week) throw bad("This class is not today.");
  const minutes = toMinutes(now.time);
  if (minutes < toMinutes(klass.time_start) || minutes >= toMinutes(klass.time_end)) throw bad("This class is not running now.");
  await query(
    `INSERT INTO reservations (room_id, professor_id, subject_id, section_id, schedule_id, reservation_date, time_in, time_out, status, checked_in_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'in_use', NOW())
     ON DUPLICATE KEY UPDATE checked_in_at = COALESCE(checked_in_at, NOW())`,
    [klass.room_id, klass.professor_id, klass.subject_id, klass.section_id, klass.schedule_id, now.date, klass.time_start, klass.time_end]
  );
  res.json({ ok: true });
}));

module.exports = router;
