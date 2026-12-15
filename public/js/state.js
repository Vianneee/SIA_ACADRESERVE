const MINUTE = 60 * 1000;

// Bookable time slots. Class lengths differ (1 hour, 1.5 hours, 3 hours...), so
// time is booked in small slots and the professor picks a start and an end.
const SLOT_MINUTES = 30;
const DAY_START_HOUR = 7;   // 7:00 AM
const DAY_END_HOUR = 19;    // 7:00 PM
const CHECK_IN_GRACE_MINUTES = 15;   // check-in opens this long before the start
const CHECK_IN_LATE_MINUTES = 5;     // a professor may be this late; then the room is released
const STORAGE_KEY = "acadReserveSlots";

let slots = [];
let viewAt = null;
let seatFloor = 1;
let guestMode = false;   // true while a student looks at the rooms without signing in
let selectedRoom = null;
let shownSlotId = null;
let profile = { name: "Prof. Reyes", initials: "MR", college: "" };

function loadSlots() {
  try {
    slots = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch (error) {
    slots = [];
  }
  slots = slots.filter((slot) => slot.end > Date.now());
}

function saveSlots() {
  if (typeof API !== "undefined" && API.live) {
    return;
  }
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
  if (isMine(slot)) {
    return "yours";
  }
  if (slot) {
    return "reserved";
  }
  if (!canUseRoom(room)) {
    return "course";
  }
  return viewAt === null && ownTodaySlot(room) ? "yours" : "available";
}

// Professors type only the section letter ("A"); older entries may say "SECTION C".
function sectionLetter(value) {
  return String(value || "").replace(/^section\s*/i, "").trim().toUpperCase().slice(0, 10);
}

// "A" shows as "Section A"; anything longer (like "IT-3") is shown as it is
function sectionLabel(value) {
  const text = String(value || "").trim();
  return /^[A-Za-z0-9]{1,3}$/.test(text) ? "Section " + text.toUpperCase() : text.replace(/^section\s*/i, "Section ");
}

// "BSIT · 1st Year · Section A" (leaves out empty parts)
function classLine(item) {
  return [item.course, item.year, item.section && item.section !== "-" ? sectionLabel(item.section) : item.section].filter((part) => part && part !== "-").join(" · ");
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
  // check-in opens 15 minutes before the start and closes 5 minutes after it; a late booking gets 15 minutes from the booking
  return Math.max(slot.start + CHECK_IN_LATE_MINUTES * MINUTE, (slot.createdAt || 0) + CHECK_IN_GRACE_MINUTES * MINUTE);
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
/* Restricted rooms: held by a college (labs, lecture rooms, offices). Only professors of that college can reserve them.
   `details` is the real name of the room, shown when someone hovers over or picks it. */
const COURSE_ROOMS = {
  101: { course: "CE", details: "Physics Laboratory" },
  102: { course: "CE", details: "Computer Laboratory" },
  103: { course: "CE", details: "Electronics and Control System Laboratory" },
  104: { course: "CE", details: "Geotechnical and Soil Mechanics Laboratory" },

  210: { course: "CM", details: "Clinical Skills Laboratory" },
  213: { course: "CM", details: "1st Year Lecture Room" },
  214: { course: "CM", details: "2nd Year Lecture Room" },
  215: { course: "CM", details: "3rd Year Lecture Room" },
  216: { course: "CM", details: "Microbio, Parasitology & Pathology Laboratory" },
  217: { course: "CM", details: "Anatomy Laboratory" },
  218: { course: "CM", details: "Physio Laboratory" },
  219: { course: "CM", details: "Bio Chem Laboratory" }
};

/* The college a room belongs to. For open rooms it is only a label; anyone can book them. */
const ROOM_COLLEGE = {};
[[2210, 2210, "CNAHS"], [2211, 2214, "CAC"], [105, 108, "CVM"], [109, 116, "CS"], [117, 118, "CBA"],
 [201, 205, "CAFNR"], [206, 206, "CBA"], [207, 209, "CNAHS"],
 [301, 303, "CAC"], [304, 304, "CS"], [306, 310, "CAFNR"], [311, 311, "CCJ"], [316, 318, "CAC"], [319, 324, "COED"]]
  .forEach(([from, to, college]) => {
    for (let room = from; room <= to; room += 1) ROOM_COLLEGE[room] = college;
  });
Object.keys(COURSE_ROOMS).forEach((room) => { ROOM_COLLEGE[room] = COURSE_ROOMS[room].course; });

// The real names of the labs and lecture rooms stay even when the admin lifts a restriction or closes the room.
const ROOM_DETAILS = {};
Object.keys(COURSE_ROOMS).forEach((room) => { ROOM_DETAILS[room] = COURSE_ROOMS[room].details; });
// Room numbers such as "CAC 211" are printed on the door, so the label keeps its original college.
const LABEL_COLLEGE = { ...ROOM_COLLEGE };
const ROOM_CONFIG = {};   // what the server says about each room: { room_id, is_active, restricted, college_code }

// Can the signed-in professor reserve this room? Open rooms: yes. Restricted rooms: only that college's professors.
function canUseRoom(room) {
  if (!isCourseRoom(room)) return true;
  const info = COURSE_ROOMS[room];
  return !info.locked && profile.college === info.course;
}

function roomAllows(room) {
  if (canUseRoom(room)) return { ok: true };
  const info = COURSE_ROOMS[room];
  if (info.closed) return { ok: false, message: `Room ${roomLabel(room)} is closed by the admin right now.` };
  if (info.locked) return { ok: false, message: `Room ${roomLabel(room)} is locked and can't be reserved.` };
  return {
    ok: false,
    message: profile.college
      ? `Room ${roomLabel(room)} is only for ${info.course} faculty. You are registered under ${profile.college}.`
      : `Room ${roomLabel(room)} is only for ${info.course} faculty. Your account has no college yet.`
  };
}

function roomCollege(room) {
  return ROOM_COLLEGE[room] && ROOM_COLLEGE[room] !== "Locked" ? ROOM_COLLEGE[room] : "";
}

function getFloor(room) {
  return room >= 1000 ? Math.floor(room / 1000) : Math.floor(room / 100);
}

/* The name people see. Ids 2210-2214 are CNAHS 210 and CAC 211-214; College of Medicine 210-214
   share those numbers, so they are shown as "CM 210" ... "CM 214". */
function roomLabel(room) {
  if (room >= 1000) return `${LABEL_COLLEGE[room]} ${room - 2000}`;
  if (room >= 210 && room <= 214) return `CM ${room}`;
  return String(room);
}

// Room name inside the seat map: just the number, so it is easy to read. The college is shown
// when someone hovers over or picks a room. Only rooms whose number repeats on floor 2
// (CNAHS 210, CAC 211-214 and College of Medicine 210-214) keep a small college tag.
function roomSvgText(room, x, y) {
  const college = ROOM_COLLEGE[room] || (isCourseRoom(room) ? COURSE_ROOMS[room].course : "");
  const number = room >= 1000 ? room - 2000 : room;
  const repeats = room >= 1000 || (room >= 210 && room <= 214);
  if (!college || !repeats) return `<text x="${x}" y="${y}">${number}</text>`;
  return `<text x="${x}" y="${y}"><tspan x="${x}" dy="-5">${number}</tspan><tspan x="${x}" dy="12" class="room__tag">${college}</tspan></text>`;
}

// What shows when hovering over a room: "Room 104 · CE · Geotechnical and Soil Mechanics Laboratory".
function roomCollege(room) {
  return ROOM_COLLEGE[room] || (isCourseRoom(room) ? COURSE_ROOMS[room].course : "");
}

function roomTitle(room) {
  const college = roomCollege(room);
  return ["Room " + roomLabel(room), college, roomName(room)].filter(Boolean).join(" · ");
}

// The real name of a room (a laboratory, an office...), or "" when it only has a number.
function roomName(room) {
  return ROOM_DETAILS[room] || "";
}

function isCourseRoom(room) {
  return Boolean(COURSE_ROOMS[room]);
}

/* ---------- booking rules (the admin can change them) ---------- */
const RULES_KEY = "acadReserveRules";
const DEFAULT_RULES = { maxActiveBookings: 4, maxHours: 3 };
let bookingRules = { ...DEFAULT_RULES };

function loadRules() {
  try {
    bookingRules = { ...DEFAULT_RULES, ...JSON.parse(localStorage.getItem(RULES_KEY) || "{}") };
  } catch (error) {
    bookingRules = { ...DEFAULT_RULES };
  }
}

function saveRules() {
  try {
    localStorage.setItem(RULES_KEY, JSON.stringify(bookingRules));
  } catch (error) {
    /* storage not available */
  }
}

loadRules();

/* ---------- room status: Vacant, Reserved, In use, Occupied ----------
   Occupied = a class from the schedule the admin uploaded
   In use   = a professor's own reservation that has checked in ("On class")
   Reserved = a professor's own reservation that has not checked in yet
   Vacant   = free right now
   A restricted room has the same four statuses; only its own college's classes can book it. */
function roomStatus(room, at = viewTime()) {
  const slot = slotAt(room, at);
  if (!slot && !canUseRoom(room)) {
    return { key: "course", label: COURSE_ROOMS[room].locked ? "Locked" : "Restricted room" };
  }
  if (slot && slot.source === "admin") {
    return { key: "occupied", label: "Occupied" };
  }
  if (slot && slot.checkedIn) {
    return { key: "inuse", label: "In use" };
  }
  if (slot || (viewAt === null && ownTodaySlot(room))) {
    return { key: "reserved", label: "Reserved" };
  }
  return { key: "vacant", label: "Vacant" };
}

function isReserved(room, at = viewTime()) {
  return !canUseRoom(room) || Boolean(slotAt(room, at)) || (viewAt === null && Boolean(ownTodaySlot(room)));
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

/* The courses in the reserve form's dropdown, grouped by college. Add or remove names here to change
   the list. A course that comes from the admin's schedule file but is not listed is added automatically. */
const COURSE_OPTIONS = [
  ["College of Agriculture, Fisheries and Natural Resources", [
    "BS Agribusiness", "BS Agricultural Education", "BS Agriculture", "BS Fisheries", "BS Forestry"]],
  ["College of Arts and Communication", [
    "BA English Language Studies", "AB Literature", "AB Political Science", "AB Public Administration",
    "AB Sociology", "BS Community Development", "BS Development Communication"]],
  ["College of Business Administration", [
    "BS Accountancy", "BS Entrepreneurship", "BS Hospitality Management", "BSBA Economics",
    "BSBA Cooperatives", "BSBA Human Resource Management", "BSBA Marketing"]],
  ["College of Criminal Justice", ["BS Criminology"]],
  ["College of Education", [
    "BS Elementary Education", "BS Physical Education", "BS Technology and Livelihood Education",
    "BSEd English", "BSEd Filipino", "BSEd Mathematics", "BSEd Science", "BSEd Social Studies", "BSEd Values Education"]],
  ["College of Engineering", [
    "BS Agricultural and Biosystems Engineering", "BS Civil Engineering", "BS Electrical Engineering",
    "BS Mechanical Engineering", "BS Engineering Technology (Automotive)", "BS Engineering Technology (Electrical)"]],
  ["College of Law", ["Juris Doctor"]],
  ["College of Medicine", ["Doctor of Medicine"]],
  ["College of Nursing and Allied Health Sciences", ["BS Nursing", "BS Radiologic Technology"]],
  ["College of Science", [
    "BS Biology", "BS Chemistry", "BS Environmental Studies", "BS Information Technology",
    "BS Marine Biology", "BS Mathematics"]],
  ["College of Veterinary Medicine", ["Doctor of Veterinary Medicine", "BS Meat Technology"]]
];