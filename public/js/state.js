const MINUTE = 60 * 1000;
const CHECK_IN_GRACE_MINUTES = 15;
const STORAGE_KEY = "acadReserveSlots";

let slots = [];
let viewAt = null;
let seatFloor = 2;
let selectedRoom = null;
let shownSlotId = null;
let profile = { name: "Prof. Reyes", initials: "MR" };

function loadSlots() {
  try {
    slots = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch (error) {
    slots = [];
  }
  slots = slots.filter((slot) => slot.end > Date.now());
}

function saveSlots() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
  } catch (error) {
    /* storage not available: reservations just last until the page closes */
  }
}

function dateKey(timestamp) {
  const d = new Date(timestamp);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function slotAt(room, at) {
  return slots.find((slot) => slot.room === room && slot.start <= at && at < slot.end) || null;
}

function currentSlot(room) {
  return slotAt(room, Date.now());
}

function viewTime() {
  return viewAt === null ? Date.now() : viewAt;
}

// My reservation in this room today (still to come, or going on now)
function roomState(room, selected, at) {
  const slot = slotAt(room, at);

  if (room === selected) {
    return "selected";
  }
  if (isCourseRoom(room)) {
    return "course";
  }
  if (isMine(slot)) {
    return "yours";
  }
  if (slot) {
    return "reserved";
  }
  return viewAt === null && ownTodaySlot(room) ? "yours" : "available";
}

// "BSIT · 1st Year · A" (leaves out empty parts)
function classLine(item) {
  return [item.course, item.year, item.section].filter((part) => part && part !== "-").join(" · ");
}

function ownTodaySlot(room) {
  const now = Date.now();
  const key = dateKey(now);
  return slots.find((slot) => slot.room === room && isMine(slot) && slot.end > now && dateKey(slot.start) === key) || null;
}

function todaySlots() {
  const key = dateKey(Date.now());
  return ownSlots().filter((slot) => dateKey(slot.start) === key);
}

function slotsOn(room, key) {
  return slots
    .filter((slot) => slot.room === room && dateKey(slot.start) === key)
    .sort((a, b) => a.start - b.start);
}

function findConflict(room, start, end) {
  return slots.find((slot) => slot.room === room && start < slot.end && end > slot.start) || null;
}

function isMine(slot) {
  return Boolean(slot) && slot.owner === userEmail.toLowerCase();
}

function ownSlots() {
  const now = Date.now();
  return slots.filter((slot) => isMine(slot) && slot.end > now).sort((a, b) => a.start - b.start);
}

function graceDeadline(slot) {
  return Math.max(slot.start, slot.createdAt) + CHECK_IN_GRACE_MINUTES * MINUTE;
}

function slotPhase(slot, now = Date.now()) {
  if (slot.checkedIn) {
    return "inclass";
  }
  return now < slot.start - CHECK_IN_GRACE_MINUTES * MINUTE ? "upcoming" : "checkin";
}

function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}

function dayLabel(timestamp) {
  const key = dateKey(timestamp);
  if (key === dateKey(Date.now())) {
    return "Today";
  }
  if (key === dateKey(Date.now() + 24 * 60 * MINUTE)) {
    return "Tomorrow";
  }
  return new Date(timestamp).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

loadSlots();

const DEFAULT_ROOM_DETAILS = "Capacity 40 · Projector · Air-conditioned";
const COURSE_ROOMS = {
  101: { course: "BSIT" },  102: { course: "BSIT" },
  103: { course: "BSCS" },  104: { course: "BSCS" },

  210: { course: "BSN" },   211: { course: "BSN" },   212: { course: "BSN" },
  213: { course: "BSED" },  214: { course: "BSED" },
  215: { course: "BSA" },   216: { course: "BSA" },
  217: { course: "BSBA" },  218: { course: "BSBA" },
  219: { course: "BSCpE" },

  312: { course: "BSCh" }
};

function getFloor(room) {
  return Math.floor(room / 100);
}

function isCourseRoom(room) {
  return Boolean(COURSE_ROOMS[room]);
}

function isReserved(room, at = viewTime()) {
  return isCourseRoom(room) || Boolean(slotAt(room, at)) || (viewAt === null && Boolean(ownTodaySlot(room)));
}

function reservedCount(floor) {
  return FLOOR_ROOMS[floor].filter((room) => isReserved(room)).length;
}

function formatClock(timestamp) {
  const date = new Date(timestamp);
  const hours = date.getHours();
  return {
    text: String(hours % 12 || 12).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0"),
    period: hours >= 12 ? "PM" : "AM"
  };
}

function formatRange(start, end) {
  const a = formatClock(start);
  const b = formatClock(end);
  return a.period === b.period
    ? `${a.text} – ${b.text} ${b.period}`
    : `${a.text} ${a.period} – ${b.text} ${b.period}`;
}

function formatTimeLeft(end) {
  const minutes = Math.max(1, Math.ceil((end - Date.now()) / MINUTE));
  if (minutes >= 1440) {
    return `${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h`;
  }
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}
