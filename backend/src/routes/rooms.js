// Rooms, live status, whole-day schedule, door QR codes. Status and day schedule are public (no login).
const express = require("express");
const QRCode = require("qrcode");
const config = require("../config");
const { query, dbNow, transaction } = require("../db");
const { notify } = require("../notify");
const { requireRole } = require("../auth");
const cache = require("../cache");
const { bad, dayName, isDate, toMinutes, wrap, HttpError } = require("../util");

const router = express.Router();

const ROOM_SQL = `
  SELECT r.room_id, r.room_number, r.room_label, r.floor_no, r.capacity, r.room_type, r.is_active,
         r.restricted, r.equipment, r.college_id, c.college_code
    FROM rooms r LEFT JOIN colleges c ON c.college_id = r.college_id`;

router.get("/", cache.cached(60, () => "rooms", async () => ({
  rooms: await query(ROOM_SQL + " WHERE r.is_active = 1 ORDER BY r.floor_no, r.room_id")
})));

// Every room with its college, restriction and open/closed switch. The website draws the seat map from this,
// so a change made by the admin shows up for everybody within seconds.
router.get("/config", cache.cached(15, () => "rooms-config", async () => ({
  rooms: await query(
    `SELECT r.room_id, r.room_label, r.floor_no, r.restricted, r.is_active, c.college_code
       FROM rooms r LEFT JOIN colleges c ON c.college_id = r.college_id ORDER BY r.floor_no, r.room_id`
  )
})));

// All rooms with their status at a moment (default: now).
router.get("/status", cache.cached(10, (req) => `status:${req.query.date || ""}:${req.query.time || ""}`, async (req) => {
  const now = await dbNow();
  const date = req.query.date || now.date;
  const time = req.query.time || now.t || now.time;
  if (!isDate(date) || toMinutes(time) === null) throw bad("Use ?date=YYYY-MM-DD&time=HH:MM");

  const rooms = await query(ROOM_SQL + " WHERE r.is_active = 1 ORDER BY r.floor_no, r.room_id");
  const classes = await query(
    `SELECT cs.room_id, cs.time_start, cs.time_end, s.subject_code
       FROM class_schedules cs
       JOIN semesters sem ON sem.semester_id = cs.semester_id
       JOIN subjects s ON s.subject_id = cs.subject_id
      WHERE cs.day_of_week = ? AND ? BETWEEN sem.start_date AND sem.end_date
        AND cs.time_start <= ? AND cs.time_end > ?
        AND NOT EXISTS (SELECT 1 FROM class_cancellations cc WHERE cc.schedule_id = cs.schedule_id AND cc.cancel_date = ?)`,
    [dayName(date), date, time, time, date]
  );
  const bookings = await query(
    `SELECT room_id, status, time_in, time_out FROM reservations
      WHERE reservation_date = ? AND status IN ('reserved','in_use') AND time_in <= ? AND time_out > ?`,
    [date, time, time]
  );

  const result = rooms.map((room) => {
    const klass = classes.find((c) => c.room_id === room.room_id);
    const booking = bookings.find((b) => b.room_id === room.room_id);
    let status = "vacant";
    let until = null;
    if (klass) { status = "occupied"; until = klass.time_end; }
    else if (booking) { status = booking.status === "in_use" ? "in_use" : "reserved"; until = booking.time_out; }
    return { ...room, status, until };
  });
  return { date, time, rooms: result };
}));

// Whole-day schedule of one room (classes + reservations), used by the QR room page.
router.get("/:id/day", wrap(async (req, res) => {
  const [room] = await query(ROOM_SQL + " WHERE r.room_id = ?", [req.params.id]);
  if (!room) throw new HttpError(404, "Room not found.");
  const now = await dbNow();
  const date = req.query.date || now.date;
  if (!isDate(date)) throw bad("Use ?date=YYYY-MM-DD");

  const classes = await query(
    `SELECT cs.schedule_id, cs.time_start, cs.time_end, s.subject_code, s.subject_name,
            u.full_name AS professor, 'class' AS kind
       FROM class_schedules cs
       JOIN semesters sem ON sem.semester_id = cs.semester_id
       JOIN subjects s ON s.subject_id = cs.subject_id
       JOIN users u ON u.user_id = cs.professor_id
      WHERE cs.room_id = ? AND cs.day_of_week = ? AND ? BETWEEN sem.start_date AND sem.end_date
        AND NOT EXISTS (SELECT 1 FROM class_cancellations cc WHERE cc.schedule_id = cs.schedule_id AND cc.cancel_date = ?)
      ORDER BY cs.time_start`,
    [room.room_id, dayName(date), date, date]
  );
  const bookings = await query(
    `SELECT r.reservation_id, r.time_in AS time_start, r.time_out AS time_end, r.status,
            s.subject_code, s.subject_name, u.full_name AS professor, 'reservation' AS kind
       FROM reservations r
       JOIN subjects s ON s.subject_id = r.subject_id
       JOIN users u ON u.user_id = r.professor_id
      WHERE r.room_id = ? AND r.reservation_date = ? AND r.status IN ('reserved','in_use','completed')
      ORDER BY r.time_in`,
    [room.room_id, date]
  );
  res.json({ room, date, classes, reservations: bookings });
}));

// QR image that opens this room's page (what gets printed and posted on the door).
router.get("/:id/qr.svg", wrap(async (req, res) => {
  const [room] = await query("SELECT room_id, qr_link FROM rooms WHERE room_id = ?", [req.params.id]);
  if (!room) throw new HttpError(404, "Room not found.");
  const svg = await QRCode.toString(config.publicUrl + "/" + room.qr_link, { type: "svg", margin: 1 });
  res.type("image/svg+xml").send(svg);
}));

// ---- admin: open or close a room, change its college or restriction ----
// Closing a room cancels the reservations professors still have in it (they are told by email); weekly classes
// from the schedule file stay, because the admin manages those.
router.put("/:id", requireRole("Administrator"), wrap(async (req, res) => {
  const body = req.body || {};
  const [room] = await query("SELECT room_id, room_label, college_id, restricted, is_active FROM rooms WHERE room_id = ?", [req.params.id]);
  if (!room) throw new HttpError(404, "Room not found.");

  let collegeId = room.college_id;
  if (body.college_code !== undefined) {
    if (body.college_code === "" || body.college_code === null) collegeId = null;
    else {
      const [college] = await query("SELECT college_id FROM colleges WHERE college_code = ?", [String(body.college_code)]);
      if (!college) throw bad("Unknown college.");
      collegeId = college.college_id;
    }
  }
  const restricted = body.restricted === undefined ? room.restricted : (body.restricted ? 1 : 0);
  const active = body.is_active === undefined ? room.is_active : (body.is_active ? 1 : 0);
  if (restricted && !collegeId) throw bad("Choose a college for a restricted room.");

  const cancelled = await transaction(async (conn) => {
    await conn.query("UPDATE rooms SET college_id = ?, restricted = ?, is_active = ? WHERE room_id = ?", [collegeId, restricted, active, room.room_id]);
    if (!(room.is_active && !active)) return [];
    const [open] = await conn.query(
      `SELECT reservation_id, professor_id, reservation_date, time_in, time_out FROM reservations
        WHERE room_id = ? AND schedule_id IS NULL AND status = 'reserved' AND TIMESTAMP(reservation_date, time_out) > NOW()
        FOR UPDATE`,
      [room.room_id]
    );
    for (const r of open) {
      await conn.query("UPDATE reservations SET status = 'cancelled', released_at = NOW() WHERE reservation_id = ?", [r.reservation_id]);
    }
    return open;
  });

  for (const r of cancelled) {
    await notify(r.professor_id, "Reservation Cancelled",
      `Room ${room.room_label} was closed by the admin, so your reservation on ${r.reservation_date}, ${String(r.time_in).slice(0, 5)} to ${String(r.time_out).slice(0, 5)} was cancelled. Please book another room.`,
      { reservationId: r.reservation_id, email: true }).catch(() => {});
  }
  res.json({ ok: true, cancelled: cancelled.length });
}));

module.exports = router;
