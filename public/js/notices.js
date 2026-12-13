/* ==========================================================
   THE ADMIN'S SCHEDULE COMES FIRST
   A reservation a professor made by hand can never take a time the admin
   schedule has planned. If the admin posts a class after someone already
   reserved that time by hand, the hand reservation is cancelled and that
   professor is told when they sign in.
   ========================================================== */
const NOTICE_KEY = "acadReserveNotices";
let notices = [];

try {
  notices = JSON.parse(localStorage.getItem(NOTICE_KEY) || "[]");
} catch (error) {
  notices = [];
}

function saveNotices() {
  try {
    localStorage.setItem(NOTICE_KEY, JSON.stringify(notices));
  } catch (error) {
    /* storage not available */
  }
}

function addNotice(email, text) {
  notices.push({ email, text, time: Date.now() });
  saveNotices();
}

function showNoticesFor(email) {
  if (API.live) {
    liveShowNotices();
    return;
  }
  const mine = notices.filter((notice) => notice.email === email);
  if (!mine.length) {
    return;
  }
  notices = notices.filter((notice) => notice.email !== email);
  saveNotices();
  showToast(mine.map((notice) => notice.text).join(" "), 9000);
}

// Frees a hand-made reservation that is in the way of an admin class
function takeOverFromManual(clash, newOwner) {
  if (clash.source !== "manual" || clash.start <= Date.now()) {
    return false;
  }
  slots = slots.filter((slot) => slot.id !== clash.id);
  if (clash.owner !== newOwner) {
    addNotice(
      clash.owner,
      `Your reservation in Room ${roomLabel(clash.room)} (${dayLabel(clash.start)}, ${formatRange(clash.start, clash.end)}) was cancelled because the admin posted a class for that time.`,
    );
  }
  return true;
}

// Is this time planned by the admin schedule, even if its reservation is missing?
function plannedClass(room, start, end) {
  const key = dateKey(start);
  const day = new Date(start).getDay();

  return (
    schedule.find((entry) => {
      if (
        entry.room !== room ||
        entry.day !== day ||
        key < entry.semStart ||
        key > entry.semEnd
      ) {
        return false;
      }
      if (released.includes(entry.id + "-" + key)) {
        return false;
      }
      return (
        start < timeOn(key, entry.timeOut) && end > timeOn(key, entry.timeIn)
      );
    }) || null
  );
}
