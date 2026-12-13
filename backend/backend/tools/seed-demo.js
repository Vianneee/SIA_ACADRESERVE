// Fills the database with demo accounts and a few classes, so the defense starts with something to see.
//   npm run seed-demo
// Accounts (all use the password  demo12345 ):
//   admin@acad.edu            Administrator
//   prof.cruz@uep.edu.ph      Professor, College of Science (CS)
//   prof.reyes@uep.edu.ph     Professor, College of Engineering (CE)
//   prof.santos@uep.edu.ph    Professor, College of Medicine (CM)
const bcrypt = require("bcryptjs");
const { query, pool } = require("../src/db");

const PASSWORD = "demo12345";

async function one(sql, params) {
  return (await query(sql, params))[0];
}

async function user(email, name, role, college) {
  const hash = await bcrypt.hash(PASSWORD, 10);
  const r = await one("SELECT role_id FROM roles WHERE role_name = ?", [role]);
  const c = college ? await one("SELECT college_id FROM colleges WHERE college_code = ?", [college]) : null;
  await query(
    `INSERT INTO users (role_id, college_id, full_name, email, password_hash, is_verified) VALUES (?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), is_verified = 1, college_id = VALUES(college_id), role_id = VALUES(role_id)`,
    [r.role_id, c ? c.college_id : null, name, email, hash]
  );
  return (await one("SELECT user_id FROM users WHERE email = ?", [email])).user_id;
}

(async () => {
  const admin = await user("admin@acad.edu", "Admin", "Administrator", null);
  const cruz = await user("prof.cruz@uep.edu.ph", "Prof. Cruz", "Professor", "CS");
  const reyes = await user("prof.reyes@uep.edu.ph", "Prof. Reyes", "Professor", "CE");
  const santos = await user("prof.santos@uep.edu.ph", "Prof. Santos", "Professor", "CM");

  // a semester that covers today
  const today = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  const start = new Date(today); start.setDate(start.getDate() - 30);
  const end = new Date(today); end.setDate(end.getDate() + 120);
  let sem = await one("SELECT semester_id FROM semesters WHERE school_year = 'DEMO'");
  if (!sem) {
    const r = await query("INSERT INTO semesters (school_year, term, start_date, end_date) VALUES ('DEMO', 'Demo Semester', ?, ?)", [iso(start), iso(end)]);
    sem = { semester_id: r.insertId };
  } else {
    await query("UPDATE semesters SET start_date = ?, end_date = ? WHERE semester_id = ?", [iso(start), iso(end), sem.semester_id]);
  }
  await query("DELETE FROM class_schedules WHERE semester_id = ?", [sem.semester_id]);

  async function section(courseCode, year, name) {
    const c = await one("SELECT course_id FROM courses WHERE course_code = ?", [courseCode]);
    await query("INSERT IGNORE INTO sections (course_id, year_level, section_name) VALUES (?, ?, ?)", [c.course_id, year, name]);
    return (await one("SELECT section_id FROM sections WHERE course_id = ? AND year_level = ? AND section_name = ?", [c.course_id, year, name])).section_id;
  }
  async function subject(code, name) {
    await query("INSERT IGNORE INTO subjects (subject_code, subject_name) VALUES (?, ?)", [code, name]);
    return (await one("SELECT subject_id FROM subjects WHERE subject_code = ?", [code])).subject_id;
  }
  async function klass(prof, subj, sec, roomLabel, days, from, to) {
    const room = await one("SELECT room_id FROM rooms WHERE room_label = ?", [roomLabel]);
    for (const day of days) {
      await query(
        `INSERT INTO class_schedules (semester_id, subject_id, section_id, professor_id, room_id, entered_by, day_of_week, time_start, time_end, entry_method)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual')`,
        [sem.semester_id, subj, sec, prof, room.room_id, admin, day, from, to]
      );
    }
  }

  const MW = ["Monday", "Wednesday"], TTH = ["Tuesday", "Thursday"];
  await klass(cruz, await subject("IT301", "Mobile Development"), await section("BSIT", 3, "A"), "206", MW, "08:00:00", "09:30:00");
  await klass(cruz, await subject("IT302", "Systems Integration"), await section("BSIT", 3, "A"), "306", TTH, "13:00:00", "14:30:00");
  await klass(reyes, await subject("EE210", "Electric Circuits"), await section("BSEE", 2, "B"), "101", MW, "10:00:00", "11:30:00");
  await klass(santos, await subject("MED101", "Anatomy"), await section("BSN", 1, "A"), "CM 213", TTH, "07:00:00", "10:00:00");
  await klass(cruz, await subject("IT101", "Programming 1"), await section("BSIT", 1, "A"), "108", ["Friday"], "09:00:00", "12:00:00");

  console.log("Demo data ready. Log in with admin@acad.edu or prof.cruz@uep.edu.ph, password: " + PASSWORD);
  await pool.end();
})().catch((err) => { console.error(err.message); process.exit(1); });
