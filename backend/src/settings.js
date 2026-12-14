const { query } = require("./db");

const DEFAULTS = {
  max_active_bookings: "4",
  max_hours: "3",
  check_in_grace_minutes: "15",   // check-in opens this long before the start
  check_in_late_minutes: "5",     // and the professor may be this late; after that the room is released
  slot_minutes: "30",
  day_start: "07:00",
  day_end: "19:00"
};

async function getSettings() {
  const rows = await query("SELECT setting_key, setting_value FROM settings");
  const all = { ...DEFAULTS };
  rows.forEach((r) => { all[r.setting_key] = r.setting_value; });
  return {
    maxActiveBookings: Number(all.max_active_bookings),
    maxHours: Number(all.max_hours),
    graceMinutes: Number(all.check_in_grace_minutes),
    lateMinutes: Number(all.check_in_late_minutes),
    slotMinutes: Number(all.slot_minutes),
    dayStart: all.day_start,
    dayEnd: all.day_end
  };
}

module.exports = { getSettings, DEFAULTS };
