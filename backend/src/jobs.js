// Runs every minute: releases no-shows and completes finished classes.
const { query } = require("./db");
const { getSettings } = require("./settings");
const { notify } = require("./notify");
const cache = require("./cache");

async function runJobs() {
  const { graceMinutes } = await getSettings();

  // 1. Not checked in within the grace time (counted from the start, or from booking if booked late).
  const late = await query(
    `SELECT reservation_id, professor_id FROM reservations
      WHERE status = 'reserved' AND checked_in_at IS NULL AND schedule_id IS NULL
        AND GREATEST(TIMESTAMP(reservation_date, time_in), created_at) + INTERVAL ? MINUTE <= NOW()`,
    [graceMinutes]
  );
  for (const row of late) {
    const result = await query(
      "UPDATE reservations SET status = 'expired', released_at = NOW() WHERE reservation_id = ? AND status = 'reserved'",
      [row.reservation_id]
    );
    if (result.affectedRows) {
      await notify(row.professor_id, "Reservation Expired", `Your reservation expired because you did not check in within ${graceMinutes} minutes. The room is free again.`, { reservationId: row.reservation_id, email: false });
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
