// Runs every minute: releases no-shows and completes finished classes.
const { query } = require("./db");
const { getSettings } = require("./settings");
const { notify } = require("./notify");
const cache = require("./cache");

async function runJobs() {
  const { graceMinutes, lateMinutes } = await getSettings();

  // 1. Not checked in in time. Check-in opens graceMinutes before the start and the professor may be
  //    lateMinutes late; a booking made inside that window gets graceMinutes from the moment it was booked.
  const late = await query(
    `SELECT reservation_id, professor_id FROM reservations
      WHERE status = 'reserved' AND checked_in_at IS NULL AND schedule_id IS NULL
        AND GREATEST(TIMESTAMP(reservation_date, time_in) + INTERVAL ? MINUTE, created_at + INTERVAL ? MINUTE) <= NOW()`,
    [lateMinutes, graceMinutes]
  );
  for (const row of late) {
    const result = await query(
      "UPDATE reservations SET status = 'expired', released_at = NOW() WHERE reservation_id = ? AND status = 'reserved'",
      [row.reservation_id]
    );
    if (result.affectedRows) {
      await notify(row.professor_id, "Reservation Expired", `Your reservation expired because you did not check in in time (up to ${lateMinutes} minutes after your start time). The room is free again.`, { reservationId: row.reservation_id, email: false });
    }
  }

  if (late.length) await cache.flush();      // the seat map must show the freed rooms

  // 2. In use and past the end time.
  await query("UPDATE reservations SET status = 'completed' WHERE status = 'in_use' AND TIMESTAMP(reservation_date, time_out) <= NOW()");
}

function startJobs() {
  const tick = () => runJobs().catch((err) => require("./logger").error("Job error: " + err.message));
  tick();
  return setInterval(tick, 60 * 1000);
}

module.exports = { startJobs, runJobs };
