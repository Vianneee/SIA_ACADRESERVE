const ARTBOARD_WIDTH = 1440;
const ARTBOARD_HEIGHT = 900;
let artboardScale = 1;

const PHONE_WIDTH = 820;
const ADMIN_EMAILS = ["admin@acad.edu"];

function isMobile() {
  return window.innerWidth <= PHONE_WIDTH;
}

const FLOOR_ROOMS = {
  1: [101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 118],
  2: [201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219],
  3: [301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312,
      313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323, 324]
};

const TOTAL_ROOMS = Object.values(FLOOR_ROOMS).reduce((sum, rooms) => sum + rooms.length, 0);
const TOTAL_FLOORS = Object.keys(FLOOR_ROOMS).length;

function fitArtboard() {
  const stage = document.getElementById("stage");

  if (isMobile()) {
    artboardScale = 1;
    stage.style.transform = "";
    return;
  }

  const scale = Math.min(
    window.innerWidth / ARTBOARD_WIDTH,
    window.innerHeight / ARTBOARD_HEIGHT
  );
  artboardScale = scale;
  const offsetX = (window.innerWidth - ARTBOARD_WIDTH * scale) / 2;
  const offsetY = (window.innerHeight - ARTBOARD_HEIGHT * scale) / 2;

  stage.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
}

window.addEventListener("resize", fitArtboard);
fitArtboard();

const ROOMS_PER_RING = 29;
const SEGMENT_GAP = 0.03;

function ringSegmentPath(cx, cy, outerR, innerR, index, count = ROOMS_PER_RING) {
  const step = (2 * Math.PI) / count;
  const start = -Math.PI / 2 + index * step + SEGMENT_GAP / 2;
  const end = -Math.PI / 2 + (index + 1) * step - SEGMENT_GAP / 2;

  const point = (radius, angle) => [
    (cx + radius * Math.cos(angle)).toFixed(1),
    (cy + radius * Math.sin(angle)).toFixed(1)
  ];

  const [x1, y1] = point(outerR, start);
  const [x2, y2] = point(outerR, end);
  const [x3, y3] = point(innerR, end);
  const [x4, y4] = point(innerR, start);

  return `M${x1} ${y1} A${outerR} ${outerR} 0 0 1 ${x2} ${y2} ` +
         `L${x3} ${y3} A${innerR} ${innerR} 0 0 0 ${x4} ${y4} Z`;
}

const WELCOME_RINGS = [
  { outer: 340, inner: 272, colors: ["#2F6FE0", "#3B7BEA"], opacity: 1,    yellow: [4, 17, 24] },
  { outer: 256, inner: 188, colors: ["#6E9AF0", "#8DB1F5"], opacity: 1,    yellow: [9, 21] },
  { outer: 172, inner: 104, colors: ["#FFFFFF"],            opacity: 0.92, yellow: [2, 14, 26] }
];

function drawWelcomeRings() {
  const size = 720;
  const center = size / 2;
  let svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">`;

  WELCOME_RINGS.forEach((ring) => {
    for (let i = 0; i < ROOMS_PER_RING; i++) {
      const isYellow = ring.yellow.includes(i);
      const color = isYellow ? "#FFC93C" : ring.colors[i % ring.colors.length];
      const opacity = isYellow ? 1 : ring.opacity;
      const path = ringSegmentPath(center, center, ring.outer, ring.inner, i);
      svg += `<path d="${path}" fill="${color}" fill-opacity="${opacity}"/>`;
    }
  });

  svg += `<circle cx="${center}" cy="${center}" r="84" fill="#0A2250"/>`;
  svg += `<text x="${center}" y="${center + 4}" text-anchor="middle"
            font-family="Inter, sans-serif" font-size="30" font-weight="800"
            letter-spacing="1.8" fill="#FFC93C">ACAD</text>`;
  svg += `<text x="${center}" y="${center + 24}" text-anchor="middle"
            font-family="Inter, sans-serif" font-size="10" font-weight="600"
            letter-spacing="3" fill="#9FB8E6">BUILDING</text>`;
  svg += `</svg>`;

  document.getElementById("welcome-rings").innerHTML = svg;
}

drawWelcomeRings();

const LOGIN_LEFT_HTML = `
  <div class="login__glow"></div>
  <div class="login__rings">__RINGS__</div>
  <div class="logo">
    <span class="logo__icon"></span>
    <span class="logo__text">ACAD Reserve</span>
  </div>
  <h2 class="login__title">Your next class,<br>already on the manifest.</h2>
  <p class="login__sub">Faculty access only</p>
`;

const LOGIN_STUB_HTML = `
  <div class="stub__brand"><strong>ACAD</strong><span>FLOORS 1 – 3</span></div>
  <div class="stub__block stub__block--gate"><small>GATE</small><strong>FACULTY</strong></div>
  <div class="stub__block stub__block--rooms"><small>TOTAL ROOMS</small><strong>__TOTAL__</strong></div>
  <div class="stub__barcode">__BARS__</div>
`;

const LOGIN_RINGS = [
  { outer: 420, inner: 340, colors: ["#2F6FE0", "#3B7BEA"], opacity: 1,   yellow: [3, 15] },
  { outer: 320, inner: 240, colors: ["#6E9AF0", "#8DB1F5"], opacity: 1,   yellow: [8, 22] },
  { outer: 220, inner: 140, colors: ["#FFFFFF"],            opacity: 0.9, yellow: [] }
];

function buildLoginRingsSvg() {
  const size = 880;
  const center = size / 2;
  let svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">`;

  LOGIN_RINGS.forEach((ring) => {
    for (let i = 0; i < ROOMS_PER_RING; i++) {
      const isYellow = ring.yellow.includes(i);
      const color = isYellow ? "#FFC93C" : ring.colors[i % ring.colors.length];
      const opacity = isYellow ? 1 : ring.opacity;
      const path = ringSegmentPath(center, center, ring.outer, ring.inner, i);
      svg += `<path d="${path}" fill="${color}" fill-opacity="${opacity}"/>`;
    }
  });

  svg += `<circle cx="${center}" cy="${center}" r="110" fill="#0A2250"/></svg>`;
  return svg;
}

function buildBarcodeHtml(widths = [3, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 2, 1]) {
  let x = 0;
  let html = "";

  widths.forEach((width) => {
    html += `<span class="stub__bar" style="left:${Math.round(x)}px; width:${width}px"></span>`;
    x += width + 2.5;
  });
  return html;
}

function fillSharedLoginParts() {
  document.querySelectorAll('[data-include="login-left"]').forEach((el) => {
    el.innerHTML = LOGIN_LEFT_HTML.replace("__RINGS__", buildLoginRingsSvg());
  });
  document.querySelectorAll('[data-include="login-stub"]').forEach((el) => {
    el.innerHTML = LOGIN_STUB_HTML.replace("__BARS__", buildBarcodeHtml()).replace("__TOTAL__", TOTAL_ROOMS);
  });
}

fillSharedLoginParts();

function goTo(screenName) {
  window.scrollTo(0, 0);
  document.querySelectorAll(".screen").forEach((screen) => {
    screen.classList.toggle("active", screen.id === `screen-${screenName}`);
  });

  if (screenName === "map") {
    renderSeatMap();
  }
  if (screenName === "reserve") {
    renderReserve();
  }
  if (screenName === "admin") {
    renderAdmin();
  }
  if (screenName === "room") {
    renderRoomPage();
  }
  if (screenName === "schedule") {
    renderSchedule();
  }
  if (screenName === "done") {
    renderConfirmed();
  }
  if (screenName === "login") {
    resetSession();
    stopResendTimer();
    setTimeout(() => document.getElementById("email-input").focus(), 300);
  }
  if (screenName === "pin") {
    setTimeout(() => document.querySelector(".pin-box").focus(), 300);
  }
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-goto]");
  if (trigger) {
    event.preventDefault();
    goTo(trigger.dataset.goto);
  }
});

let userEmail = "";
let currentPin = "";
let resendTimer = null;

function makePin() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function startResendTimer() {
  const button = document.getElementById("resend-pin");
  let secondsLeft = 42;

  stopResendTimer();
  button.disabled = true;
  button.textContent = "Resend PIN in 00:42";

  resendTimer = setInterval(() => {
    secondsLeft -= 1;
    if (secondsLeft > 0) {
      button.textContent = `Resend PIN in 00:${String(secondsLeft).padStart(2, "0")}`;
    } else {
      stopResendTimer();
      button.disabled = false;
      button.textContent = "Resend PIN";
    }
  }, 1000);
}

function stopResendTimer() {
  clearInterval(resendTimer);
}

function clearPinBoxes() {
  document.querySelectorAll(".pin-box").forEach((box) => {
    box.value = "";
    box.classList.remove("filled");
  });
  document.getElementById("pin-error").textContent = "";
}

function sendPin() {
  const input = document.getElementById("email-input");
  const error = document.getElementById("email-error");
  const email = input.value.trim();

  if (!/^\S+@\S+\.\S+$/.test(email)) {
    error.textContent = "Please enter a valid email, like prof.name@university.edu.";
    return;
  }

  error.textContent = "";
  userEmail = email;
  setProfileFromEmail(email);
  currentPin = makePin();

  document.getElementById("pin-email").textContent = userEmail;
  document.getElementById("demo-pin").textContent = currentPin;
  clearPinBoxes();
  startResendTimer();
  goTo("pin");
}

function verifyPin() {
  const entered = [...document.querySelectorAll(".pin-box")].map((box) => box.value).join("");
  const error = document.getElementById("pin-error");

  if (entered !== currentPin) {
    error.textContent = "That PIN doesn't match. Please check the code and try again.";
    return;
  }

  error.textContent = "";
  goTo(isAdmin(userEmail) ? "admin" : scannedRoom ? "room" : "map");
  showNoticesFor(userEmail.toLowerCase());
}

function resendPin() {
  currentPin = makePin();
  document.getElementById("demo-pin").textContent = currentPin;
  clearPinBoxes();
  startResendTimer();
  document.querySelector(".pin-box").focus();
}

document.getElementById("send-pin").addEventListener("click", sendPin);
document.getElementById("verify-pin").addEventListener("click", verifyPin);
document.getElementById("resend-pin").addEventListener("click", resendPin);

document.getElementById("email-input").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    sendPin();
  }
});

const pinBoxes = [...document.querySelectorAll(".pin-box")];

pinBoxes.forEach((box, index) => {
  box.addEventListener("input", () => {
    box.value = box.value.replace(/\D/g, "");
    box.classList.toggle("filled", box.value !== "");
    if (box.value && pinBoxes[index + 1]) {
      pinBoxes[index + 1].focus();
    }
  });

  box.addEventListener("keydown", (event) => {
    if (event.key === "Backspace" && !box.value && pinBoxes[index - 1]) {
      pinBoxes[index - 1].focus();
    }
    if (event.key === "Enter") {
      verifyPin();
    }
  });

  box.addEventListener("paste", (event) => {
    event.preventDefault();
    const digits = (event.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
    pinBoxes.forEach((b, i) => {
      b.value = digits[i] || "";
      b.classList.toggle("filled", b.value !== "");
    });
  });
});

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

function isAdmin(email) {
  return ADMIN_EMAILS.includes(email.toLowerCase());
}

function setProfileFromEmail(email) {
  if (isAdmin(email)) {
    profile = { name: "Admin", initials: "AD" };
    return;
  }

  const words = email.split("@")[0]
    .split(/[._-]+/)
    .filter((word) => word && !/^prof(essor)?$/i.test(word));
  const cap = (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

  if (words.length === 0) {
    return;
  }
  profile = {
    name: "Prof. " + cap(words[words.length - 1]),
    initials: words.slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("")
  };
}

function resetSession() {
  selectedRoom = null;
  seatFloor = 2;
  viewAt = null;
  hidePopup();
}

function renderSeatMap() {
  updateProfile();
  document.getElementById("map-crumb").textContent =
    `ACAD Building  ›  Floor ${seatFloor}  ›  Select a room`;
  document.getElementById("map-title").textContent = `Floor ${seatFloor} · Seat map`;
  document.getElementById("courtyard-floor").textContent = `FLOOR ${seatFloor}`;
  document.getElementById("courtyard-count").textContent = `${FLOOR_ROOMS[seatFloor].length} classrooms`;

  renderFloorTabs();
  renderViewControls();
  renderRooms();
  renderSelectionPanel();
  renderFloorStatus();
  renderReminder();
}

function renderFloorTabs() {
  let html = "";
  [3, 2, 1].forEach((floor) => {
    const total = FLOOR_ROOMS[floor].length;
    const available = total - reservedCount(floor);
    const active = floor === seatFloor ? " floor-tab--active" : "";
    html += `
      <button class="floor-tab${active}" data-floor="${floor}">
        <span class="floor-tab__number">${floor}</span>
        <span>
          <span class="floor-tab__name">Floor ${floor}</span>
          <span class="floor-tab__count">${available} of ${total} available</span>
        </span>
      </button>`;
  });
  document.getElementById("floor-tabs").innerHTML = html;
}

function buildFloorSvg(floor, selected, at, activeRoom, crop) {
  const centerX = 400;
  const centerY = 410;
  const rooms = FLOOR_ROOMS[floor];
  const step = (2 * Math.PI) / rooms.length;
  const box = crop || isMobile() ? "70 80 660 660" : "0 0 800 770";
  let svg = `<svg width="800" height="770" viewBox="${box}">`;

  svg += `<circle cx="${centerX}" cy="${centerY}" r="196" fill="#F1F6FF" stroke="#DDE8FA"/>`;

  rooms.forEach((room, i) => {
    const state = roomState(room, selected, at);
    const active = room === activeRoom ? " room--active" : "";
    const angle = -Math.PI / 2 + (i + 0.5) * step;
    const labelX = (centerX + 260 * Math.cos(angle)).toFixed(1);
    const labelY = (centerY + 260 * Math.sin(angle)).toFixed(1);
    const path = ringSegmentPath(centerX, centerY, 312, 208, i, rooms.length);

    svg += `
      <g class="room room--${state}${active}" data-room="${room}" tabindex="0"
         role="button" aria-label="Room ${room}, ${state}">
        <path d="${path}"/>
        <text x="${labelX}" y="${labelY}">${room}</text>
      </g>`;
  });

  svg += `
    <text x="400" y="404" class="svg-title">ACAD</text>
    <text x="400" y="428" class="svg-floor">FLOOR ${floor}</text>
    <text x="400" y="452" class="svg-count">${rooms.length} classrooms</text>`;
  return svg + `</svg>`;
}

function renderRooms() {
  document.getElementById("map-svg").innerHTML = buildFloorSvg(seatFloor, selectedRoom, viewTime(), popupRoom, false);
}

function renderViewControls() {
  const d = new Date(viewTime());
  document.getElementById("view-date").value = dateKey(d.getTime());
  document.getElementById("view-time").value =
    String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  document.getElementById("view-now").classList.toggle("view-at__now--live", viewAt === null);
}

function applyView() {
  const date = document.getElementById("view-date").value;
  const time = document.getElementById("view-time").value;
  if (date && time) {
    viewAt = timeOn(date, time);
    hidePopup();
    renderSeatMap();
  }
}

document.getElementById("view-date").addEventListener("change", applyView);
document.getElementById("view-time").addEventListener("change", applyView);
document.getElementById("view-now").addEventListener("click", () => {
  viewAt = null;
  hidePopup();
  renderSeatMap();
});

function renderSelectionPanel() {
  const panel = document.getElementById("selection-panel");

  if (selectedRoom === null || getFloor(selectedRoom) !== seatFloor) {
    panel.hidden = true;
    panel.innerHTML = "";
    return;
  }

  const booked = slotsOn(selectedRoom, dateKey(viewTime()));
  const bookedLine = booked.length
    ? `<p class="selection__booked">Also booked: ${booked.slice(0, 2).map((s) => formatRange(s.start, s.end)).join(", ")}${booked.length > 2 ? ` +${booked.length - 2} more` : ""}</p>`
    : "";

  panel.hidden = false;
  panel.innerHTML = `
    <small>YOUR SELECTION</small>
    <h3>Room ${selectedRoom}</h3>
    <p>Floor ${seatFloor} · Available</p>
    ${bookedLine}
    <button class="btn" id="reserve-room">Reserve this room</button>`;
}

function renderFloorStatus() {
  const total = FLOOR_ROOMS[seatFloor].length;
  const reserved = reservedCount(seatFloor);
  document.getElementById("floor-status").innerHTML = `
    <p class="status__title">FLOOR ${seatFloor} TODAY</p>
    <div class="status__row"><strong>${total - reserved}</strong><span>available</span></div>
    <div class="status__row status__row--reserved"><strong>${reserved}</strong><span>reserved</span></div>
    <div class="status__bar"><i style="width:${(reserved / total) * 206}px"></i></div>`;
}

let shownPhase = "";

function reminderChipText(slot) {
  const now = Date.now();
  const phase = slotPhase(slot, now);

  if (phase === "inclass") {
    return `On class · releases in ${formatTimeLeft(slot.end)}`;
  }
  if (now < slot.start) {
    return phase === "upcoming"
      ? `Starts in ${formatTimeLeft(slot.start)}`
      : `Starts in ${formatCountdown(slot.start - now)}`;
  }
  return `Check in within ${formatCountdown(graceDeadline(slot) - now)}`;
}

function renderReminder() {
  const box = document.getElementById("reminder");
  const mine = todaySlots();
  const nowTs = Date.now();
  const nextOnly = mine.length ? null : ownSlots()[0] || null;
  let slot = nextOnly || mine.find((s) => s.id === shownSlotId) || mine.find((s) => s.start <= nowTs) || mine[0];

  if (!slot) {
    shownSlotId = null;
    box.hidden = true;
    return;
  }

  shownSlotId = slot.id;
  shownPhase = slotPhase(slot);

  const position = mine.indexOf(slot);
  const heading = nextOnly ? "NEXT CLASS" : mine.length > 1 ? `RESERVATION ${position + 1} OF ${mine.length}` : "RECENT RESERVATION";
  const pager = mine.length > 1
    ? `<span class="reminder__nav">
         <button data-reminder="-1" aria-label="Previous reservation">‹</button>
         <button data-reminder="1" aria-label="Next reservation">›</button>
       </span>`
    : "";
  const buttons = shownPhase === "inclass"
    ? `<button class="reminder__cancel" data-cancel-slot="${slot.id}">Cancel reservation</button>`
    : `<button class="reminder__checkin" data-checkin="${slot.id}" ${shownPhase === "upcoming" ? "disabled" : ""}>On class</button>
       <button class="reminder__cancel" data-cancel-slot="${slot.id}">Cancel</button>`;
  const note = shownPhase === "upcoming"
    ? `<span class="reminder__note">15-minute timer starts at ${clockText(slot.start)}</span>`
    : "";

  box.hidden = false;
  box.innerHTML = `
    <p class="reminder__label"><i></i>${heading}${pager}</p>
    <h3>Room ${slot.room}</h3>
    <p class="reminder__when">Floor ${getFloor(slot.room)} · ${dayLabel(slot.start)}, ${formatRange(slot.start, slot.end)}</p>
    <hr>
    <strong>${slot.subject}</strong>
    <span class="reminder__course">${classLine(slot)}</span>
    <span class="reminder__chip" id="reminder-time">${reminderChipText(slot)}</span>
    ${note}
    <div class="reminder__buttons">${buttons}</div>`;
}

function updateReminderLive() {
  const slot = slots.find((s) => s.id === shownSlotId);
  if (!slot) {
    return;
  }
  if (slotPhase(slot) !== shownPhase) {
    renderReminder();
  } else {
    document.getElementById("reminder-time").textContent = reminderChipText(slot);
  }
}

let popupRoom = null;

function showPopup(room, event, card = document.getElementById("map-card"), popup = document.getElementById("room-popup")) {
  const box = card.getBoundingClientRect();

  popupRoom = room;

  if (isCourseRoom(room)) {
    popup.innerHTML = `
      <small>ROOM ${room} · RESERVED FOR A COURSE</small>
      <strong>${COURSE_ROOMS[room].course}</strong>
      <span>Floor ${getFloor(room)} · Classroom</span>
      <span class="popup__course">${COURSE_ROOMS[room].details || DEFAULT_ROOM_DETAILS}</span>
      <em class="popup__note">View only · this room can't be reserved</em>`;
  } else {
    const slot = slotAt(room, viewTime()) || ownTodaySlot(room);
    const mine = isMine(slot);
    const going = slot.start <= viewTime() && viewTime() < slot.end;
    const today = slotsOn(room, dateKey(viewTime()))
      .map((s) => `<span class="popup__slot${s === slot ? " popup__slot--now" : ""}">${formatRange(s.start, s.end)} · ${s.professor}</span>`)
      .join("");
    const actions = mine
      ? `${slotPhase(slot) === "checkin" ? `<button class="popup__button popup__button--yellow" data-checkin="${slot.id}">On class</button>` : ""}
         <button class="popup__button" data-cancel-slot="${slot.id}">Cancel reservation</button>`
      : "";

    popup.innerHTML = `
      <small>ROOM ${room} · ${mine ? "YOUR RESERVATION" : going ? "RESERVED NOW" : "RESERVED"}</small>
      <strong>${slot.professor}</strong>
      <span>${slot.subject}</span>
      <span class="popup__course">${classLine(slot)}</span>
      <span class="popup__time">${formatRange(slot.start, slot.end)}</span>
      <em class="popup__note">${dateKey(viewTime()) === dateKey(Date.now()) ? "Booked today" : "Booked on " + dayLabel(viewTime())}</em>
      ${today}
      ${actions}
      <button class="popup__button popup__button--yellow" data-reserve-room="${room}">Reserve a different time</button>`;
  }
  popup.hidden = false;

  const scale = box.width / card.offsetWidth;
  const popupWidth = popup.offsetWidth;
  let x = (event.clientX - box.left) / scale - popupWidth / 2;
  let y = (event.clientY - box.top) / scale + 16;
  x = Math.max(8, Math.min(x, card.offsetWidth - popupWidth - 8));
  if (y + popup.offsetHeight > card.offsetHeight - 12) {
    y = Math.max(12, y - popup.offsetHeight - 32);
  }
  popup.style.left = x + "px";
  popup.style.top = y + "px";
}

function hidePopup() {
  popupRoom = null;
  document.querySelectorAll(".popup").forEach((popup) => {
    popup.hidden = true;
  });
}

function handleRoomClick(room, event) {
  if (isReserved(room)) {
    selectedRoom = null;
    renderSeatMap();
    showPopup(room, event);
    renderRooms();
    return;
  }

  hidePopup();
  selectedRoom = selectedRoom === room ? null : room;
  renderSeatMap();
}

document.addEventListener("click", (event) => {
  if (!document.getElementById("screen-map").classList.contains("active")) {
    return;
  }

  const roomEl = event.target.closest("[data-room]");
  const floorEl = event.target.closest("[data-floor]");

  if (roomEl) {
    handleRoomClick(Number(roomEl.dataset.room), event);
  } else if (floorEl) {
    seatFloor = Number(floorEl.dataset.floor);
    selectedRoom = null;
    hidePopup();
    renderSeatMap();
  } else if (event.target.closest("#reserve-room")) {
    goTo("reserve");
  } else if (popupRoom !== null && !event.target.closest("#room-popup")) {
    hidePopup();
    renderRooms();
  }
});

document.addEventListener("keydown", (event) => {
  const roomEl = event.target.closest && event.target.closest("[data-room]");
  if (roomEl && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    roomEl.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 720, clientY: 400 }));
  }
});

let liveKey = "";
let lastMinute = -1;

setInterval(() => {
  const now = Date.now();
  let changed = false;

  slots = slots.filter((slot) => {
    if (slot.end <= now) {
      changed = true;
      return false;
    }
    if (!slot.checkedIn && now > graceDeadline(slot)) {
      changed = true;
      rememberReleased(slot);
      if (isMine(slot)) {
        showToast(`Room ${slot.room} was released: no check-in within ${CHECK_IN_GRACE_MINUTES} minutes of the start time.`);
      }
      return false;
    }
    return true;
  });

  if (changed) {
    saveSlots();
  }

  const key = slots.filter((slot) => slot.start <= now && now < slot.end).map((slot) => slot.id).join(",");
  const classStartedOrEnded = key !== liveKey;
  liveKey = key;

  if (activeScreen() === "room") {
    renderRoomPage();
    return;
  }

  if (activeScreen() === "schedule") {
    if (changed) {
      renderSchedule();
    } else {
      updateScheduleLive();
    }
    return;
  }

  if (!document.getElementById("screen-map").classList.contains("active")) {
    return;
  }

  if (changed || (classStartedOrEnded && viewAt === null)) {
    hidePopup();
    renderSeatMap();
  } else {
    updateReminderLive();
  }

  const minute = new Date().getMinutes();
  if (minute !== lastMinute) {
    lastMinute = minute;
    const typing = document.activeElement && document.activeElement.tagName === "INPUT" && document.activeElement.closest(".view-at");
    if (viewAt === null && !typing) {
      renderViewControls();
    }
  }
}, 1000);

function topbarHtml(crumbId) {
  return `
    <header class="topbar">
      <div class="logo logo--dark">
        <span class="logo__icon"></span>
        <span class="logo__text">ACAD Reserve</span>
      </div>
      <p id="${crumbId}" class="topbar__crumb"></p>
      <div class="topbar__actions">
        <div class="profile">
          <span class="profile__avatar"></span>
          <span class="profile__name"></span>
        </div>
        <button class="logout" data-goto="login">Log out <span>→</span></button>
      </div>
    </header>`;
}

document.querySelectorAll('[data-include="topbar"]').forEach((el) => {
  el.innerHTML = topbarHtml(el.dataset.crumbId);
});

function updateProfile() {
  document.querySelectorAll(".profile__name").forEach((el) => (el.textContent = profile.name));
  document.querySelectorAll(".profile__avatar").forEach((el) => (el.textContent = profile.initials));
}

function buildMiniMapSvg(floor, chosenRoom) {
  const centerX = 260;
  const centerY = 400;
  const rooms = FLOOR_ROOMS[floor];
  const step = (2 * Math.PI) / rooms.length;
  let svg = `<svg width="520" height="760" viewBox="0 0 520 760">`;

  rooms.forEach((room, i) => {
    const state = roomState(room, chosenRoom, viewTime());

    const angle = -Math.PI / 2 + (i + 0.5) * step;
    const labelX = (centerX + 178.5 * Math.cos(angle)).toFixed(1);
    const labelY = (centerY + 178.5 * Math.sin(angle)).toFixed(1);
    const path = ringSegmentPath(centerX, centerY, 215, 142, i, rooms.length);

    svg += `
      <g class="room room--${state}" data-room="${room}" tabindex="0" role="button" aria-label="Room ${room}, ${state}">
        <path d="${path}"/>
        <text x="${labelX}" y="${labelY}">${room}</text>
      </g>`;
  });

  svg += `</svg>`;
  return svg;
}

function renderReserve() {
  if (selectedRoom === null) {
    goTo("map");
    return;
  }

  const room = selectedRoom;
  const floor = getFloor(room);
  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long", year: "numeric", month: "long", day: "numeric"
  });

  updateProfile();
  document.getElementById("reserve-crumb").textContent =
    `ACAD Building  ›  Floor ${floor}  ›  Room ${room}`;
  document.getElementById("mini-title").textContent = `Floor ${floor}`;
  document.getElementById("mini-room").textContent = room;
  document.getElementById("mini-map").innerHTML = buildMiniMapSvg(floor, room);
  document.getElementById("form-title").textContent = `Reserve Room ${room}`;
  document.getElementById("form-sub").textContent = `Floor ${floor} · ACAD Building · ${today}`;
  document.getElementById("notice-room").textContent = `Room ${room}`;

  ["f-professor", "f-subject", "f-course", "f-section", "f-time-in", "f-time-out"].forEach((id) => {
    document.getElementById(id).value = "";
  });
  document.getElementById("f-year").value = "";
  document.getElementById("f-date").value = dateKey(viewTime());
  document.getElementById("f-date").min = dateKey(Date.now());
  document.getElementById("reserve-error").textContent = "";
  if (viewAt !== null) {
    const d = new Date(viewAt);
    document.getElementById("f-time-in").value =
      String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  showBookedTimes();
}

function timeOn(dateText, timeText) {
  return new Date(dateText + "T" + timeText + ":00").getTime();
}

function showBookedTimes() {
  const line = document.getElementById("booked-times");
  const dateText = document.getElementById("f-date").value;
  const booked = selectedRoom && dateText
    ? slotsOn(selectedRoom, dateText).map((s) => formatRange(s.start, s.end))
    : [];

  line.hidden = booked.length === 0;
  line.textContent = booked.length
    ? `Already booked on this day: ${booked.join("  ·  ")}. Choose a different time.`
    : "";
}

function saveReservation() {
  const room = selectedRoom;
  const error = document.getElementById("reserve-error");
  const read = (id) => document.getElementById(id).value.trim();

  const professor = read("f-professor");
  const subject = read("f-subject");
  const course = read("f-course");
  const year = read("f-year");
  const section = read("f-section");
  const date = read("f-date");
  const timeIn = read("f-time-in");
  const timeOut = read("f-time-out");

  if (!professor || !subject || !course || !year || !section || !date || !timeIn || !timeOut) {
    error.textContent = "Please fill in every field before saving.";
    return;
  }

  const start = timeOn(date, timeIn);
  const end = timeOn(date, timeOut);

  if (end <= start) {
    error.textContent = "Time out must be later than time in.";
    return;
  }
  if (end <= Date.now()) {
    error.textContent = "That time has already passed. Please choose a later time.";
    return;
  }
  if (isCourseRoom(room)) {
    error.textContent = "This room is reserved for a course and can't be booked.";
    return;
  }

  const clash = findConflict(room, start, end);
  if (clash) {
    error.textContent =
      `Room ${room} is already booked ${formatRange(clash.start, clash.end)}. ` +
      `Choose a different time, for example from ${clockText(clash.end)} onward.`;
    return;
  }

  const planned = plannedClass(room, start, end);
  if (planned) {
    error.textContent =
      `Room ${room} is planned for ${planned.professor} (${planned.subject}) every ${DAY_NAMES[planned.day]}, ` +
      `${formatRange(timeOn(date, planned.timeIn), timeOn(date, planned.timeOut))}. Choose a different time.`;
    return;
  }

  const slot = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    room, owner: userEmail.toLowerCase(),
    professor, subject, course, year, section,
    start, end,
    createdAt: Date.now(),
    checkedIn: false,
    source: "manual"
  };

  slots.push(slot);
  saveSlots();
  shownSlotId = slot.id;
  selectedRoom = null;
  goTo("done");
}

document.getElementById("f-date").addEventListener("change", showBookedTimes);

document.getElementById("save-reservation").addEventListener("click", saveReservation);

document.querySelectorAll("[data-clear-selection]").forEach((el) => {
  el.addEventListener("click", () => {
    selectedRoom = null;
  });
});

function clockText(timestamp) {
  const clock = formatClock(timestamp);
  return `${clock.text} ${clock.period}`;
}

function renderConfirmed() {
  const r = slots.find((s) => s.id === shownSlotId);

  if (!r) {
    goTo("map");
    return;
  }

  const room = r.room;
  const floor = getFloor(room);
  updateProfile();

  document.getElementById("done-crumb").textContent =
    `ACAD Building  ›  Floor ${floor}  ›  Room ${room}  ›  Confirmed`;
  document.getElementById("ticket-title").textContent = `Room ${room} is yours`;
  document.getElementById("ticket-release").textContent = clockText(r.end);
  document.getElementById("ticket-release-text").textContent =
    `Tap "On class" within ${CHECK_IN_GRACE_MINUTES} minutes of your start time, or Room ${room} is released. It reopens automatically at your time out.`;
  document.getElementById("ticket-barcode").innerHTML =
    buildBarcodeHtml([3, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 2, 1, 3, 2]);

  document.getElementById("t-professor").textContent = r.professor;
  document.getElementById("t-subject").textContent = r.subject;
  document.getElementById("t-course").textContent = r.course;
  document.getElementById("t-year").textContent = r.year;
  document.getElementById("t-section").textContent = r.section;
  document.getElementById("t-in").textContent = clockText(r.start);
  document.getElementById("t-out").textContent = clockText(r.end);
  document.getElementById("t-room").textContent = `${room} · Floor ${floor}`;

  seatFloor = floor;
}

let modalAction = null;
let toastTimer = null;

function openConfirm(title, text, yesLabel, action) {
  modalAction = action;
  document.getElementById("cancel-title").textContent = title;
  document.getElementById("cancel-text").textContent = text;
  document.getElementById("cancel-confirm").textContent = yesLabel;
  document.getElementById("cancel-modal").hidden = false;
  document.getElementById("cancel-keep").focus();
}

function activeScreen() {
  const active = document.querySelector(".screen.active");
  return active ? active.id.replace("screen-", "") : "";
}

function cancelSlot(slot) {
  slots = slots.filter((s) => s.id !== slot.id);
  rememberReleased(slot);
  syncScheduleSlots();
  saveSlots();
  pickRecentReservation();
  hidePopup();
  selectedRoom = null;

  if (activeScreen() === "schedule") {
    renderSchedule();
  } else {
    seatFloor = getFloor(slot.room);
    goTo("map");
  }
  showToast(`Room ${slot.room} reservation cancelled. The room is available again.`);
}

function openCancelModal(slotId) {
  const slot = slots.find((s) => s.id === slotId);

  if (!slot || !isMine(slot)) {
    return;
  }

  openConfirm(
    `Cancel Room ${slot.room}?`,
    `Your reservation (${dayLabel(slot.start)}, ${formatRange(slot.start, slot.end)}) will be removed and ` +
      `other professors will be able to reserve Room ${slot.room} for that time.`,
    "Yes, cancel it",
    () => cancelSlot(slot)
  );
}

function closeCancelModal() {
  modalAction = null;
  document.getElementById("cancel-modal").hidden = true;
}

function showToast(message, ms = 3500) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), ms);
}

function pickRecentReservation() {
  const mine = todaySlots();
  shownSlotId = mine.length ? mine[0].id : null;
}

function confirmCancel() {
  const action = modalAction;
  closeCancelModal();
  if (action) {
    action();
  }
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-cancel-slot]");
  if (trigger) {
    openCancelModal(trigger.dataset.cancelSlot);
  }
});

document.getElementById("ticket-cancel").addEventListener("click", () => {
  openCancelModal(shownSlotId);
});
document.getElementById("cancel-keep").addEventListener("click", closeCancelModal);
document.getElementById("cancel-confirm").addEventListener("click", confirmCancel);

document.getElementById("cancel-modal").addEventListener("click", (event) => {
  if (event.target.id === "cancel-modal") {
    closeCancelModal();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeCancelModal();
  }
});

function checkIn(slotId) {
  const slot = slots.find((s) => s.id === slotId);
  if (!slot || !isMine(slot)) {
    return;
  }

  slot.checkedIn = true;
  saveSlots();
  hidePopup();

  if (activeScreen() === "schedule") {
    renderSchedule();
  } else {
    renderSeatMap();
  }
  showToast(`On class. Room ${slot.room} is yours until ${clockText(slot.end)}.`);
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-reminder]");
  if (!button) {
    return;
  }

  const mine = todaySlots();
  const current = mine.findIndex((s) => s.id === shownSlotId);
  shownSlotId = mine[(current + Number(button.dataset.reminder) + mine.length) % mine.length].id;
  renderReminder();
});

document.addEventListener("click", (event) => {
  const checkInButton = event.target.closest("[data-checkin]");
  if (checkInButton) {
    checkIn(checkInButton.dataset.checkin);
  }

  const reserveButton = event.target.closest("[data-reserve-room]");
  if (reserveButton) {
    selectedRoom = Number(reserveButton.dataset.reserveRoom);
    hidePopup();
    if (activeScreen() === "reserve") {
      refreshReserveRoom();
    } else {
      goTo("reserve");
    }
  }
});

document.getElementById("stat-floors").textContent = TOTAL_FLOORS;
document.getElementById("stat-rooms").textContent = TOTAL_ROOMS;
document.getElementById("chip-floors").textContent = `${TOTAL_FLOORS} floors · ${TOTAL_ROOMS} classrooms`;

/* ==========================================================
   SEMESTER SCHEDULE (admin uploads it, rooms are reserved automatically)
   ========================================================== */
const SCHEDULE_KEY = "acadReserveSchedule";
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
let schedule = [];

function loadSchedule() {
  try {
    schedule = JSON.parse(localStorage.getItem(SCHEDULE_KEY) || "[]");
  } catch (error) {
    schedule = [];
  }
}

function saveSchedule() {
  try {
    localStorage.setItem(SCHEDULE_KEY, JSON.stringify(schedule));
  } catch (error) {
    /* storage not available */
  }
}

loadSchedule();

function allRooms() {
  return Object.values(FLOOR_ROOMS).flat();
}

function displayName(email) {
  const words = email.split("@")[0].split(/[._-]+/).filter((word) => word && !/^prof(essor)?$/i.test(word));
  return "Prof. " + (words.length ? words[words.length - 1].charAt(0).toUpperCase() + words[words.length - 1].slice(1) : email);
}

function parseDay(text) {
  const index = DAY_NAMES.findIndex((name) => name.toLowerCase().startsWith(String(text).trim().toLowerCase().slice(0, 3)));
  return String(text).trim().length >= 3 ? index : -1;
}

// "8:00", "08:00 AM", "1:30pm" -> "HH:MM"
function parseTime(text) {
  const match = String(text).trim().toLowerCase().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/);
  if (!match) {
    return null;
  }
  let hours = Number(match[1]);
  if (match[3] === "pm" && hours < 12) {
    hours += 12;
  }
  if (match[3] === "am" && hours === 12) {
    hours = 0;
  }
  return hours > 23 || Number(match[2]) > 59 ? null : String(hours).padStart(2, "0") + ":" + match[2];
}

// Reads a CSV file (handles "quoted, text" too)
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i++;
      }
      row.push(cell.trim());
      if (row.some((value) => value !== "")) {
        rows.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((value) => value !== "")) {
    rows.push(row);
  }
  return rows;
}

// Checks one class and, if it is fine, reserves the room for every week of the semester.
// Returns { error } or { entry, created, skipped: [messages] }
function addScheduleEntry(data, semStart, semEnd) {
  const room = Number(data.room);
  const day = typeof data.day === "number" ? data.day : parseDay(data.day);
  const timeIn = parseTime(data.timeIn);
  const timeOut = parseTime(data.timeOut);
  const email = String(data.email || "").trim().toLowerCase();

  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return { error: "invalid professor email" };
  }
  if (!data.subject) {
    return { error: "missing subject" };
  }
  if (!allRooms().includes(room)) {
    return { error: `Room ${data.room} doesn't exist` };
  }
  if (isCourseRoom(room)) {
    return { error: `Room ${room} is reserved for a course` };
  }
  if (day < 0) {
    return { error: `unknown day "${data.day}"` };
  }
  if (!timeIn || !timeOut || timeOut <= timeIn) {
    return { error: "check the time in / time out" };
  }

  const entry = {
    id: "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    email, room, day, timeIn, timeOut, semStart, semEnd,
    semester: data.semester || "",
    college: data.college || "",
    professor: data.name || displayName(email),
    subject: data.subject,
    course: data.course || "-",
    year: data.year || "-",
    section: data.section || "-"
  };

  let created = 0;
  const skipped = [];
  const overridden = [];
  const last = new Date(semEnd + "T23:59:00");

  for (let d = new Date(Math.max(new Date(semStart + "T00:00:00"), new Date(dateKey(Date.now()) + "T00:00:00"))); d <= last; d.setDate(d.getDate() + 1)) {
    if (d.getDay() !== day) {
      continue;
    }

    const key = dateKey(d.getTime());
    const start = timeOn(key, timeIn);
    const end = timeOn(key, timeOut);

    if (end <= Date.now()) {
      continue;
    }

    let clash = findConflict(room, start, end);
    while (clash && takeOverFromManual(clash, email)) {
      overridden.push(`Room ${room}, ${dayLabel(start)} ${formatRange(clash.start, clash.end)} (${clash.professor})`);
      clash = findConflict(room, start, end);
    }
    if (clash) {
      skipped.push(`Room ${room}, ${dayLabel(start)} ${formatRange(start, end)} is already booked`);
      continue;
    }

    slots.push(slotFromEntry(entry, key, start, end));
    created++;
  }

  schedule.push(entry);
  saveSchedule();
  saveSlots();
  return { entry, created, skipped, overridden };
}

// Removes a weekly class and frees the room for every remaining week
function removeScheduleEntry(entryId) {
  schedule = schedule.filter((entry) => entry.id !== entryId);
  slots = slots.filter((slot) => slot.scheduleId !== entryId);
  syncScheduleSlots();
  pickRecentReservation();
  saveSchedule();
  saveSlots();
}

function weeklyText(entry) {
  const start = new Date(entry.semStart + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const end = new Date(entry.semEnd + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `<span class="item__badge">${DAY_NAMES[entry.day].slice(0, 3).toUpperCase()}</span>` +
    (entry.semester ? `${entry.semester.replace(" Semester", " Sem")} · ` : "") +
    `${formatRange(timeOn("2000-01-01", entry.timeIn), timeOn("2000-01-01", entry.timeOut))} · Room ${entry.room} · ${start} – ${end}`;
}

/* ---------- admin screen ---------- */
let adminFloor = 2;
let adminRoom = null;

function semesterDefaults(label) {
  const today = new Date();
  const startYear = today.getMonth() >= 5 ? today.getFullYear() : today.getFullYear() - 1;

  if (label === "1st Semester") {
    return [`${startYear}-08-01`, `${startYear}-12-20`];
  }
  if (label === "2nd Semester") {
    return [`${startYear + 1}-01-12`, `${startYear + 1}-05-30`];
  }
  return [`${startYear + 1}-06-05`, `${startYear + 1}-07-25`];
}

function applySemesterDefaults() {
  const [start, end] = semesterDefaults(document.getElementById("p-semester").value);
  document.getElementById("sem-start").value = start;
  document.getElementById("sem-end").value = end;
}

function renderProfessorList() {
  const seen = {};
  schedule.forEach((entry) => (seen[entry.email] = entry.professor));
  document.getElementById("prof-emails").innerHTML = Object.keys(seen)
    .map((email) => `<option value="${email}">${seen[email]}</option>`)
    .join("");
}

function renderAdmin() {
  updateProfile();
  document.getElementById("admin-crumb").textContent = "ACAD Building  ›  Admin  ›  Semester schedules";

  if (!document.getElementById("sem-start").value) {
    const month = new Date().getMonth();
    document.getElementById("p-semester").value = month >= 5 ? "1st Semester" : "2nd Semester";
    applySemesterDefaults();
  }
  renderProfessorList();
  renderAdminList();
  renderAdminMap();
}

function renderAdminList() {
  const query = document.getElementById("admin-search").value.trim().toLowerCase();
  const list = document.getElementById("schedule-list");
  const items = schedule.filter((entry) =>
    !query || entry.email.includes(query) || entry.subject.toLowerCase().includes(query) ||
    (entry.college || "").toLowerCase().includes(query));

  list.innerHTML = items.length
    ? items.map((entry) => `
        <div class="item">
          <div class="item__main">
            <strong>${entry.subject}</strong>
            <span>${entry.professor} · ${entry.email}</span>
            <span>${weeklyText(entry)}</span>
            <span>${entry.college ? entry.college + " · " : ""}${classLine(entry)}</span>
          </div>
          <button class="item__delete" data-delete-entry="${entry.id}">Remove</button>
        </div>`).join("")
    : `<p class="empty">${schedule.length ? "No match." : "No schedule uploaded yet."}</p>`;
}

function showUploadResult(created, entries, problems, skipped, overridden = []) {
  const box = document.getElementById("upload-result");
  const issues = [...problems, ...skipped];

  box.hidden = false;
  box.className = "result" + (issues.length ? " result--warn" : "");
  box.innerHTML = `<strong>${entries} class${entries === 1 ? "" : "es"} added · ${created} reservations made</strong>` +
    (issues.length
      ? `Skipped ${issues.length}:<ul>${issues.slice(0, 6).map((text) => `<li>${text}</li>`).join("")}</ul>` +
        (issues.length > 6 ? `and ${issues.length - 6} more.` : "")
      : "Every room is now reserved for the professors' schedules.") +
    (overridden.length
      ? `<br><br>${overridden.length} reservation${overridden.length === 1 ? "" : "s"} made by hand ${overridden.length === 1 ? "was" : "were"} cancelled because the admin's class comes first:<ul>${overridden.slice(0, 4).map((text) => `<li>${text}</li>`).join("")}</ul>`
      : "");
}

function semesterDates() {
  const semStart = document.getElementById("sem-start").value;
  const semEnd = document.getElementById("sem-end").value;
  return semStart && semEnd && semEnd >= semStart ? [semStart, semEnd] : null;
}

function chosenProfessor() {
  const email = document.getElementById("p-email").value.trim().toLowerCase();
  const name = document.getElementById("p-name").value.trim();
  return /^\S+@\S+\.\S+$/.test(email) ? { email, name: name || displayName(email) } : null;
}

function showAdminMessage(text) {
  const box = document.getElementById("upload-result");
  box.hidden = false;
  box.className = "result result--warn";
  box.textContent = text;
}

const PHOTO_TYPES = ["image/png", "image/jpeg"];

async function readScheduleRows(file) {
  if (/\.(xlsx|xls)$/i.test(file.name)) {
    if (typeof XLSX === "undefined") {
      throw new Error("Excel reader missing");
    }
    const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheet = book.Sheets[book.SheetNames[0]];
    return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" })
      .map((row) => row.map((cell) => String(cell).trim()))
      .filter((row) => row.some((cell) => cell !== ""));
  }
  return parseCsv(await file.text());
}

function previewFile() {
  const file = document.getElementById("schedule-file").files[0];
  const box = document.getElementById("photo-preview");

  if (file && PHOTO_TYPES.includes(file.type)) {
    const url = URL.createObjectURL(file);
    box.hidden = false;
    box.innerHTML = `<a href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="Schedule photo"></a>
      <p>A photo can't be read automatically. Keep it open and type each class in "Add one class" below, or upload the Excel / CSV version to reserve everything at once.</p>`;
  } else {
    box.hidden = true;
    box.innerHTML = "";
  }
}

async function uploadSchedule() {
  const dates = semesterDates();
  const professor = chosenProfessor();
  const college = document.getElementById("p-college").value.trim();
  const file = document.getElementById("schedule-file").files[0];

  if (!college) {
    showAdminMessage("Please type or choose the college (step 1).");
    return;
  }
  if (!dates) {
    showAdminMessage("Please set the semester start and end dates (step 1).");
    return;
  }
  if (!file) {
    showAdminMessage("Please choose an Excel, CSV, PNG or JPEG file.");
    return;
  }
  if (/\.svg$/i.test(file.name) || file.type === "image/svg+xml") {
    showAdminMessage("SVG files aren't supported. Please use an Excel (.xlsx), CSV, PNG or JPEG file.");
    return;
  }
  if (file.type.startsWith("image/")) {
    showAdminMessage("This is a photo, so it is shown for reference only. Add each class by hand below, or upload the Excel / CSV version to reserve the rooms automatically.");
    return;
  }

  let rows;
  try {
    rows = await readScheduleRows(file);
  } catch (error) {
    showAdminMessage("Couldn't read this file. Make sure xlsx.mini.min.js is in the same folder, or use a CSV file.");
    return;
  }

  const header = rows.shift().map((name) => name.toLowerCase().replace(/[\s-]+/g, "_"));
  const col = (row, name) => row[header.indexOf(name)] || "";

  if (!professor && !header.includes("professor_email")) {
    showAdminMessage("The file has no professor_email column. Add the column, or type one professor's email in the last box.");
    return;
  }

  let created = 0;
  let entries = 0;
  const problems = [];
  const skipped = [];
  const overridden = [];
  const semester = document.getElementById("p-semester").value;

  rows.forEach((row, index) => {
    const result = addScheduleEntry({
      email: col(row, "professor_email") || (professor && professor.email),
      name: col(row, "professor_name") || (professor && professor.name),
      subject: col(row, "subject"), course: col(row, "course"),
      year: col(row, "year"), section: col(row, "section"),
      room: col(row, "room"), day: col(row, "day"),
      timeIn: col(row, "time_in"), timeOut: col(row, "time_out"),
      college: col(row, "college") || college,
      semester
    }, dates[0], dates[1]);

    if (result.error) {
      problems.push(`Row ${index + 2}: ${result.error}`);
    } else {
      entries++;
      created += result.created;
      skipped.push(...result.skipped);
      overridden.push(...result.overridden);
    }
  });

  showUploadResult(created, entries, problems, skipped, overridden);
  document.getElementById("schedule-file").value = "";
  previewFile();
  renderProfessorList();
  renderAdminList();
  renderAdminMap();
}

document.getElementById("schedule-file").addEventListener("change", previewFile);

function showRoomHint() {
  const hint = document.getElementById("a-room-hint");
  const text = document.getElementById("a-room").value.trim();
  const room = Number(text);

  let message = "";
  if (text && !allRooms().includes(room)) {
    message = `Room ${text} doesn't exist in the ACAD building.`;
  } else if (text && isCourseRoom(room)) {
    message = `Room ${room} is reserved for ${COURSE_ROOMS[room].course}. It can't be reserved, so this class will not be added.`;
  }

  hint.hidden = !message;
  hint.textContent = message;
}

function addOneClass() {
  const dates = semesterDates();
  const professor = chosenProfessor();
  const error = document.getElementById("add-error");
  const read = (id) => document.getElementById(id).value.trim();

  if (!read("p-college")) {
    error.textContent = "Please type or choose the college in step 1 first.";
    return;
  }
  if (!professor) {
    error.textContent = "Please type the professor's email in the box above first.";
    return;
  }
  if (!dates) {
    error.textContent = "Please set the semester start and end dates in step 1.";
    return;
  }

  const result = addScheduleEntry({
    email: professor.email, name: professor.name, subject: read("a-subject"),
    course: read("a-course"), year: read("a-year"), section: read("a-section"),
    room: read("a-room"), day: Number(read("a-day")),
    timeIn: read("a-in"), timeOut: read("a-out"),
    college: read("p-college"),
    semester: document.getElementById("p-semester").value
  }, dates[0], dates[1]);

  if (result.error) {
    error.textContent = "Can't add this class: " + result.error + ".";
    return;
  }

  error.textContent = "";
  ["a-subject", "a-course", "a-section", "a-room", "a-in", "a-out"].forEach((id) => {
    document.getElementById(id).value = "";
  });
  showRoomHint();
  showUploadResult(result.created, 1, [], result.skipped, result.overridden);
  renderProfessorList();
  renderAdminList();
  renderAdminMap();
}

function downloadSampleCsv() {
  const csv = [
    "professor_email,professor_name,subject,course,year,section,room,day,time_in,time_out",
    "arcerowecker@gmail.com,Prof. Arcerowecker,Calculus II,BSIT,1st Year,A,205,Monday,08:00,09:30",
    "arcerowecker@gmail.com,Prof. Arcerowecker,Programming 1,BSIT,1st Year,A,108,Wednesday,10:00,11:30",
    "prof.cruz@university.edu,Prof. Cruz,Technical Writing,BSCpE,2nd Year,B,305,Tuesday,13:00,14:30"
  ].join("\n");
  const link = document.createElement("a");

  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "sample-schedule.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

document.getElementById("upload-schedule").addEventListener("click", uploadSchedule);
document.getElementById("add-class").addEventListener("click", addOneClass);
document.getElementById("download-sample").addEventListener("click", downloadSampleCsv);
document.getElementById("admin-search").addEventListener("input", renderAdminList);

/* ---------- My schedule (professor) ---------- */
function renderSchedule() {
  updateProfile();
  document.getElementById("schedule-crumb").textContent = "ACAD Building  ›  My schedule";

  const email = userEmail.toLowerCase();
  const weekly = schedule
    .filter((entry) => entry.email === email)
    .sort((a, b) => a.day - b.day || a.timeIn.localeCompare(b.timeIn));
  const onetime = ownSlots().filter((slot) => slot.source !== "admin");

  document.getElementById("schedule-sub").textContent =
    `${profile.name} · ${email} · ${weekly.length} weekly class${weekly.length === 1 ? "" : "es"}`;

  const today = todaySlots();
  document.getElementById("my-today").innerHTML = today.length
    ? today.map((slot) => {
        const phase = slotPhase(slot);
        return `
        <div class="item">
          <div class="item__main">
            <strong>${slot.subject}</strong>
            <span>Room ${slot.room} · ${formatRange(slot.start, slot.end)} · ${classLine(slot)}</span>
            <span class="item__timer" data-timer="${slot.id}" data-phase="${phase}">${reminderChipText(slot)}</span>
            ${phase === "upcoming" ? `<span>The 15-minute timer starts at ${clockText(slot.start)}.</span>` : ""}
          </div>
          <div class="item__actions">
            ${phase === "inclass" ? "" : `<button class="item__oncls" data-checkin="${slot.id}" ${phase === "upcoming" ? "disabled" : ""}>On class</button>`}
            <button class="item__delete" data-cancel-slot="${slot.id}">Cancel</button>
          </div>
        </div>`;
      }).join("")
    : `<p class="empty">No classes today.</p>`;

  document.getElementById("my-weekly").innerHTML = weekly.length
    ? weekly.map((entry) => `
        <div class="item">
          <div class="item__main">
            <strong>${entry.subject}</strong>
            <span>${weeklyText(entry)}</span>
            <span>${classLine(entry)}</span>
          </div>
          <button class="item__delete" data-delete-entry="${entry.id}">Delete</button>
        </div>`).join("")
    : `<p class="empty">The admin hasn't uploaded a schedule for you yet.</p>`;

  document.getElementById("my-onetime").innerHTML = onetime.length
    ? onetime.map((slot) => `
        <div class="item">
          <div class="item__main">
            <strong>${slot.subject}</strong>
            <span>${dayLabel(slot.start)}, ${formatRange(slot.start, slot.end)} · Room ${slot.room}</span>
            <span>${classLine(slot)}</span>
          </div>
          <button class="item__delete" data-cancel-slot="${slot.id}">Cancel</button>
        </div>`).join("")
    : `<p class="empty">No one-time reservations. Reserve a room on the seat map any time.</p>`;
}

// Delete / Remove buttons (admin list and My schedule)
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete-entry]");
  if (!button) {
    return;
  }

  const entry = schedule.find((item) => item.id === button.dataset.deleteEntry);
  if (!entry) {
    return;
  }

  openConfirm(
    `Delete ${entry.subject}?`,
    `Room ${entry.room} will be released for every ${DAY_NAMES[entry.day]} of the semester, ` +
      `so other professors can reserve it. You can still reserve rooms yourself.`,
    "Yes, delete it",
    () => {
      removeScheduleEntry(entry.id);
      if (activeScreen() === "admin") {
        renderAdminList();
      } else {
        renderSchedule();
      }
      showToast(`${entry.subject} removed. Room ${entry.room} is released.`);
    }
  );
});

// Turning the phone sideways (or resizing) redraws the map for the new size
let wasMobile = isMobile();
window.addEventListener("resize", () => {
  if (wasMobile !== isMobile()) {
    wasMobile = isMobile();
    if (activeScreen() === "map") {
      renderSeatMap();
    }
  }
});

/* ---------- admin room map ---------- */
function renderAdminMap() {
  document.querySelectorAll("[data-admin-floor]").forEach((button) => {
    button.classList.toggle("tab--on", Number(button.dataset.adminFloor) === adminFloor);
  });
  document.getElementById("admin-map").innerHTML =
    buildFloorSvg(adminFloor, adminRoom, Date.now(), null, true);
}

function showAdminRoomInfo(room) {
  const box = document.getElementById("admin-room-info");

  if (isCourseRoom(room)) {
    box.className = "result result--warn";
    box.innerHTML = `<strong>Room ${room} · reserved for ${COURSE_ROOMS[room].course}</strong>` +
      `This room can't be reserved, so it can't be used in a schedule.`;
    return;
  }

  const upcoming = slots
    .filter((slot) => slot.room === room && slot.end > Date.now())
    .sort((a, b) => a.start - b.start)
    .slice(0, 6);

  box.className = "result";
  box.innerHTML = `<strong>Room ${room} · Floor ${getFloor(room)}</strong>` +
    (upcoming.length
      ? "Next bookings:<ul>" + upcoming.map((slot) =>
          `<li>${dayLabel(slot.start)} ${formatRange(slot.start, slot.end)} · ${slot.professor}</li>`).join("") + "</ul>"
      : "No bookings yet. The room number was filled in for you.");
}

document.getElementById("a-room").addEventListener("input", showRoomHint);
document.getElementById("p-semester").addEventListener("change", applySemesterDefaults);
document.getElementById("p-email").addEventListener("change", () => {
  const known = schedule.find((entry) => entry.email === document.getElementById("p-email").value.trim().toLowerCase());
  if (known && !document.getElementById("p-name").value.trim()) {
    document.getElementById("p-name").value = known.professor;
  }
});

document.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-admin-tab]");
  const floor = event.target.closest("[data-admin-floor]");
  const room = event.target.closest("#admin-map [data-room]");

  if (tab) {
    const name = tab.dataset.adminTab;
    document.querySelectorAll("[data-admin-tab]").forEach((button) => {
      button.classList.toggle("tab--on", button === tab);
    });
    ["schedules", "map", "qr"].forEach((pane) => {
      document.getElementById("admin-tab-" + pane).hidden = pane !== name;
    });
    if (name === "map") {
      renderAdminMap();
    }
    if (name === "qr") {
      renderQrCodes();
    }
  } else if (floor) {
    adminFloor = Number(floor.dataset.adminFloor);
    adminRoom = null;
    renderAdminMap();
  } else if (room) {
    const number = Number(room.dataset.room);
    adminRoom = isCourseRoom(number) ? null : number;
    if (adminRoom) {
      document.getElementById("a-room").value = number;
    }
    showRoomHint();
    renderAdminMap();
    showAdminRoomInfo(number);
  }
});

function updateScheduleLive() {
  let rebuild = false;

  document.querySelectorAll("[data-timer]").forEach((element) => {
    const slot = slots.find((s) => s.id === element.dataset.timer);
    if (!slot || slotPhase(slot) !== element.dataset.phase) {
      rebuild = true;
    } else {
      element.textContent = reminderChipText(slot);
    }
  });

  if (rebuild) {
    renderSchedule();
  }
}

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
    room: entry.room, owner: entry.email,
    professor: entry.professor, subject: entry.subject,
    course: entry.course, year: entry.year, section: entry.section,
    start, end,
    createdAt: start,
    checkedIn: false,
    source: "admin",
    scheduleId: entry.id
  };
}

function syncScheduleSlots() {
  const today = new Date(dateKey(Date.now()) + "T00:00:00");
  let added = 0;

  schedule.forEach((entry) => {
    const last = new Date(entry.semEnd + "T23:59:00");
    const first = new Date(Math.max(new Date(entry.semStart + "T00:00:00"), today));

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

/* ==========================================================
   ROOM QR CODES
   Every room has its own QR code. Scanning it opens
   index.html?room=205, which shows that room's page.
   ========================================================== */
const QR_BASE_KEY = "acadReserveQrBase";
const scannedFromLink = Number(new URLSearchParams(window.location.search).get("room"));
let scannedRoom = allRooms().includes(scannedFromLink) ? scannedFromLink : null;

function defaultSiteAddress() {
  return window.location.origin === "null" ? window.location.href.split("?")[0] : window.location.origin + window.location.pathname;
}

function qrBase() {
  const typed = document.getElementById("qr-base").value.trim();
  return typed || defaultSiteAddress();
}

function roomLink(room) {
  const base = qrBase();
  return base + (base.includes("?") ? "&" : "?") + "room=" + room;
}

function qrSvg(room) {
  const code = qrcode(0, "M");
  code.addData(roomLink(room));
  code.make();
  return code.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

function renderQrCodes() {
  const input = document.getElementById("qr-base");
  const warning = document.getElementById("qr-warning");

  if (!input.value) {
    input.value = localStorage.getItem(QR_BASE_KEY) || "";
    input.placeholder = defaultSiteAddress();
  }
  const base = qrBase();
  const local = /^(file:|http:\/\/(localhost|127\.|192\.168\.|10\.))/.test(base);

  warning.hidden = !local;
  warning.textContent = "This address only works on this computer or your own Wi-Fi. " +
    "To scan with any phone, publish the system online and paste its address above.";

  document.getElementById("qr-grid").innerHTML = allRooms().map((room) => `
    <div class="qr-card">
      ${qrSvg(room)}
      <strong>Room ${room}</strong>
      <span>Floor ${getFloor(room)}${isCourseRoom(room) ? " · " + COURSE_ROOMS[room].course : ""}</span>
    </div>`).join("");
}

document.getElementById("qr-base").addEventListener("input", () => {
  localStorage.setItem(QR_BASE_KEY, document.getElementById("qr-base").value.trim());
  renderQrCodes();
});

// Opens a clean page with every QR code, ready to print and stick on the doors
document.getElementById("print-qr").addEventListener("click", () => {
  const cards = allRooms().map((room) => `
    <div class="card">${qrSvg(room)}<b>Room ${room}</b><span>Floor ${getFloor(room)} · Scan to see if it is free</span></div>`).join("");
  const page = window.open("", "_blank");

  if (!page) {
    showToast("Please allow pop-ups for this page, then press Print again.");
    return;
  }
  page.document.write(`<!DOCTYPE html><html><head><title>ACAD Reserve · Room QR codes</title>
    <style>
      body { font-family: Arial, sans-serif; margin: 16px; color: #0A2250; }
      h1 { font-size: 20px; margin: 0 0 12px; }
      .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
      .card { border: 1px solid #999; border-radius: 10px; padding: 10px; text-align: center; break-inside: avoid; }
      .card svg { width: 100%; height: auto; display: block; }
      .card b { display: block; margin-top: 6px; font-size: 20px; }
      .card span { font-size: 11px; color: #444; }
    </style></head><body><h1>ACAD Reserve · Room QR codes</h1><div class="grid">${cards}</div>
    <script>window.onload = () => window.print();<\/script></body></html>`);
  page.document.close();
});

/* ---------- the page that opens when a room's QR code is scanned ---------- */



// One tap: this class takes this room (moved from the planned room if needed)





/* ==========================================================
   ROOM SCHEDULE BOARD (opens when a room's QR code is scanned)
   Anyone can look: students and professors. No sign-in needed.
   ========================================================== */
let roomDays = 7;

// Status text for one booking: on class, still waiting, or starting soon
function boardStatus(slot) {
  const now = Date.now();

  if (slot.start <= now && now < slot.end) {
    return slot.checkedIn
      ? { text: "On class", kind: "on" }
      : { text: `Waiting for the professor · ${formatCountdown(graceDeadline(slot) - now)} left`, kind: "wait" };
  }
  if (now < slot.start && slot.start - now <= CHECK_IN_GRACE_MINUTES * MINUTE) {
    return { text: `Starts in ${formatCountdown(slot.start - now)}`, kind: "soon" };
  }
  if (now < slot.start && dateKey(slot.start) === dateKey(now)) {
    return { text: `Starts in ${formatTimeLeft(slot.start)}`, kind: "later" };
  }
  return null;
}

function renderRoomPage() {
  if (scannedRoom === null) {
    goTo(userEmail ? "map" : "welcome");
    return;
  }

  const room = scannedRoom;
  const now = Date.now();
  const signedIn = Boolean(userEmail);
  const status = document.getElementById("room-status");
  const current = currentSlot(room);

  document.getElementById("room-crumb").textContent = `ACAD Building  ›  Floor ${getFloor(room)}  ›  Room ${room}`;
  document.getElementById("room-title").textContent = `Room ${room}`;
  document.getElementById("room-floor").textContent = `Floor ${getFloor(room)} · Updates live`;
  document.getElementById("room-signin").hidden = signedIn;
  document.getElementById("room-seatmap").hidden = !signedIn;

  const upcoming = slots
    .filter((slot) => slot.room === room && slot.end > now)
    .sort((a, b) => a.start - b.start);

  if (isCourseRoom(room)) {
    status.className = "roompage__status roompage__status--course";
    status.innerHTML = `<strong>Reserved for ${COURSE_ROOMS[room].course}</strong>This room belongs to a course and can't be reserved.`;
  } else if (current) {
    const going = boardStatus(current);
    status.className = "roompage__status " + (going.kind === "on" ? "roompage__status--busy" : "roompage__status--yours");
    status.innerHTML = `<strong>${going.text}</strong>${current.professor} · ${current.subject}<br>` +
      `${classLine(current)} · ${formatRange(current.start, current.end)}`;
  } else {
    const next = upcoming[0];
    status.className = "roompage__status";
    status.innerHTML = `<strong>Available now</strong>` +
      (next ? `Next class ${dayLabel(next.start)}, ${formatRange(next.start, next.end)} · ${next.professor}` : "No classes are booked yet.");
  }

  // Group the upcoming bookings by day
  const lastDay = now + roomDays * 24 * 60 * MINUTE;
  const shown = upcoming.filter((slot) => slot.start < lastDay);
  const days = {};
  shown.forEach((slot) => {
    (days[dateKey(slot.start)] = days[dateKey(slot.start)] || []).push(slot);
  });

  document.getElementById("room-upcoming").innerHTML = isCourseRoom(room)
    ? `<p class="empty">No schedule to show for a course room.</p>`
    : shown.length
      ? Object.keys(days).map((key) => `
          <h3 class="board__day">${dayLabel(days[key][0].start)}</h3>
          <div class="list">${days[key].map((slot) => {
            const st = boardStatus(slot);
            return `
              <div class="item">
                <div class="item__main">
                  <strong>${formatRange(slot.start, slot.end)}</strong>
                  <span>${slot.professor} · ${slot.subject}</span>
                  <span>${classLine(slot)} · ${slot.source === "admin" ? "Admin schedule" : "Reserved by the professor"}</span>
                  ${st ? `<span class="item__timer item__timer--${st.kind}">${st.text}</span>` : ""}
                </div>
              </div>`;
          }).join("")}</div>`).join("")
      : `<p class="empty">No bookings in the next ${roomDays} days.</p>`;

  document.getElementById("room-more").hidden = isCourseRoom(room) || upcoming.length <= shown.length;
  const reserve = document.getElementById("room-reserve");
  reserve.hidden = isCourseRoom(room);
  reserve.textContent = signedIn ? "Reserve this room" : "Professor? Sign in to reserve";
}

document.getElementById("room-more").addEventListener("click", () => {
  roomDays += 7;
  renderRoomPage();
});

document.getElementById("room-reserve").addEventListener("click", () => {
  if (!userEmail) {
    goTo("login");
    return;
  }
  selectedRoom = scannedRoom;
  goTo("reserve");
});

/* ---------- live updates ---------- */
// Another tab (for example the admin) saved something: reload it and redraw
window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) {
    loadSlots();
  } else if (event.key === SCHEDULE_KEY) {
    loadSchedule();
  } else if (event.key === RELEASED_KEY) {
    loadReleased();
  } else {
    return;
  }

  const screen = activeScreen();
  if (screen === "map") {
    renderSeatMap();
  } else if (screen === "room") {
    renderRoomPage();
  } else if (screen === "schedule") {
    renderSchedule();
  }
});

/* ---------- sharing the schedule with other devices ---------- */
// Phones can't read the admin's browser. The admin downloads this file and puts it
// next to index.html on the website; the room page then loads it automatically.
function downloadScheduleData() {
  const data = JSON.stringify({ schedule, slots, released, savedAt: Date.now() });
  const link = document.createElement("a");

  link.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  link.download = "schedule-data.json";
  link.click();
  URL.revokeObjectURL(link.href);
}

async function loadSharedSnapshot() {
  if (slots.length || !/^https?:/.test(window.location.protocol)) {
    return;
  }
  try {
    const response = await fetch("schedule-data.json", { cache: "no-store" });
    if (!response.ok) {
      return;
    }
    const data = await response.json();
    slots = (data.slots || []).filter((slot) => slot.end > Date.now());
    schedule = data.schedule || [];
  } catch (error) {
    /* no shared file: the page just shows what this browser knows */
  }
}

document.getElementById("download-data").addEventListener("click", downloadScheduleData);

// Opened from a QR code: show that room's live schedule, no sign-in needed
if (scannedRoom !== null) {
  goTo("room");
  loadSharedSnapshot().then(() => {
    if (activeScreen() === "room") {
      renderRoomPage();
    }
  });
}


/* ---------- the small map on the reserve form works like the big one ---------- */
// Changes the room without clearing what was already typed in the form
function refreshReserveRoom() {
  const room = selectedRoom;
  const floor = getFloor(room);
  const sub = document.getElementById("form-sub");

  document.getElementById("reserve-crumb").textContent = `ACAD Building  ›  Floor ${floor}  ›  Room ${room}`;
  document.getElementById("mini-title").textContent = `Floor ${floor}`;
  document.getElementById("mini-room").textContent = room;
  document.getElementById("mini-map").innerHTML = buildMiniMapSvg(floor, room);
  document.getElementById("form-title").textContent = `Reserve Room ${room}`;
  sub.textContent = sub.textContent.replace(/^Floor \d/, `Floor ${floor}`);
  document.getElementById("notice-room").textContent = `Room ${room}`;
  document.getElementById("reserve-error").textContent = "";
  showBookedTimes();
}

document.addEventListener("click", (event) => {
  if (activeScreen() !== "reserve") {
    return;
  }

  const roomEl = event.target.closest("#mini-map [data-room]");
  if (roomEl) {
    const room = Number(roomEl.dataset.room);
    if (isReserved(room)) {
      showPopup(room, event, document.querySelector(".mini-card"), document.getElementById("mini-popup"));
    } else {
      hidePopup();
      selectedRoom = room;
      refreshReserveRoom();
    }
  } else if (popupRoom !== null && !event.target.closest(".popup")) {
    hidePopup();
  }
});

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
    addNotice(clash.owner, `Your reservation in Room ${clash.room} (${dayLabel(clash.start)}, ${formatRange(clash.start, clash.end)}) was cancelled because the admin posted a class for that time.`);
  }
  return true;
}

// Is this time planned by the admin schedule, even if its reservation is missing?
function plannedClass(room, start, end) {
  const key = dateKey(start);
  const day = new Date(start).getDay();

  return schedule.find((entry) => {
    if (entry.room !== room || entry.day !== day || key < entry.semStart || key > entry.semEnd) {
      return false;
    }
    if (released.includes(entry.id + "-" + key)) {
      return false;
    }
    return start < timeOn(key, entry.timeOut) && end > timeOn(key, entry.timeIn);
  }) || null;
}
