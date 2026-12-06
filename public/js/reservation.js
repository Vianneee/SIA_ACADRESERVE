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
  prefillReserveForm(room);
  showBookedTimes();
}

/* ==========================================================
   AUTO-FILL OF THE RESERVATION FORM
   1. The professor's name and last-used course, year and section come back
      by themselves (they are remembered for each email).
   2. If the professor already has a class in this room (for example from the
      coordinator's schedule file), the subject and times are filled in too.
   Only empty fields are filled, so nothing the professor typed is lost.
   ========================================================== */
const PROFILE_KEY = "acadReserveProfiles";

function loadProfiles() {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
  } catch (error) {
    return {};
  }
}

function rememberDetails(data) {
  const all = loadProfiles();
  all[userEmail.toLowerCase()] = data;
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(all));
  } catch (error) {
    /* storage not available */
  }
}

// The professor's own class in this room that is on now, or the next one today
function myClassInRoom(room) {
  const now = Date.now();
  const key = dateKey(viewTime());
  return slots
    .filter((slot) => slot.room === room && isMine(slot) && slot.end > now && dateKey(slot.start) === key)
    .sort((a, b) => a.start - b.start)[0] || null;
}

function fillIfEmpty(id, value) {
  const el = document.getElementById(id);
  if (el && !el.value && value && value !== "-") {
    el.value = value;
  }
}

function hhmm(timestamp) {
  const d = new Date(timestamp);
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

function prefillReserveForm(room) {
  const saved = loadProfiles()[userEmail.toLowerCase()] || {};
  const own = myClassInRoom(room);

  fillIfEmpty("f-professor", saved.professor || (own && own.professor) || profile.name);

  if (own) {
    fillIfEmpty("f-subject", own.subject);
    fillIfEmpty("f-course", own.course);
    fillIfEmpty("f-year", own.year);
    fillIfEmpty("f-section", own.section);
    fillIfEmpty("f-date", dateKey(own.start));
    fillIfEmpty("f-time-in", hhmm(own.start));
    fillIfEmpty("f-time-out", hhmm(own.end));
  } else {
    fillIfEmpty("f-course", saved.course);
    fillIfEmpty("f-year", saved.year);
    fillIfEmpty("f-section", saved.section);
  }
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
  rememberDetails({ professor, course, year, section });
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
