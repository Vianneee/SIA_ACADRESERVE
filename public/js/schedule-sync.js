/* ==========================================================
   KEEP THE SEMESTER SCHEDULE AND THE RESERVATIONS IN SYNC
   Every weekly class must have a reservation on each of its days.
   If a day was skipped (the room was taken at that moment), it is
   filled in as soon as the room becomes free. Days the professor
   cancelled, or that were released for no check-in, are never re-created.
   ========================================================== */
const RELEASED_KEY = "acadReserveReleased";
let released = [];

function loadReleased() {
  try {
    released = JSON.parse(localStorage.getItem(RELEASED_KEY) || "[]");
  } catch (error) {
    released = [];
  }
}

function rememberReleased(slot) {
  if (slot.scheduleId && !released.includes(slot.id)) {
    released.push(slot.id);
    try {
      localStorage.setItem(RELEASED_KEY, JSON.stringify(released));
    } catch (error) {
      /* storage not available */
    }
  }
}

function slotFromEntry(entry, key, start, end) {
  return {
    id: entry.id + "-" + key,
    room: entry.room,
    owner: entry.email,
    professor: entry.professor,
    subject: entry.subject,
    course: entry.course,
    year: entry.year,
    section: entry.section,
    start,
    end,
    createdAt: start,
    checkedIn: false,
    source: "admin",
    scheduleId: entry.id,
  };
}

function syncScheduleSlots() {
  if (API.live) {
    return 0;
  }
  const today = new Date(dateKey(Date.now()) + "T00:00:00");
  let added = 0;

  schedule.forEach((entry) => {
    const last = new Date(entry.semEnd + "T23:59:00");
    const first = new Date(
      Math.max(new Date(entry.semStart + "T00:00:00"), today),
    );

    for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== entry.day) {
        continue;
      }

      const key = dateKey(d.getTime());
      const id = entry.id + "-" + key;
      const start = timeOn(key, entry.timeIn);
      const end = timeOn(key, entry.timeOut);

      if (released.includes(id) || slots.some((slot) => slot.id === id)) {
        continue;
      }
      if (end <= Date.now()) {
        continue;
      }

      let clash = findConflict(entry.room, start, end);
      while (clash && takeOverFromManual(clash, entry.email)) {
        clash = findConflict(entry.room, start, end);
      }
      if (clash) {
        continue;
      }

      slots.push(slotFromEntry(entry, key, start, end));
      added++;
    }
  });

  if (added) {
    saveSlots();
  }
  return added;
}

loadReleased();
syncScheduleSlots();
