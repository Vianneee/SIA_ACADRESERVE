function isAdmin(email) {
  return ADMIN_EMAILS.includes(email.toLowerCase());
}

function setProfileFromEmail(email) {
  if (isAdmin(email)) {
    profile = { name: "Admin", initials: "AD", college: "" };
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
    initials: words.slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join(""),
    college: accountCollege(email)
  };
}

function resetSession() {
  selectedRoom = null;
  seatFloor = 1;
  viewAt = null;
  hidePopup();
}

function renderSeatMap() {
  updateProfile();
  const screen = document.getElementById("screen-map");
  screen.classList.toggle("is-guest", guestMode);
  try {
    sessionStorage.setItem("acadFloor", String(seatFloor));
  } catch (error) {
    /* storage not available */
  }
  document.getElementById("map-sub").innerHTML = guestMode
    ? "Click a room to see when it is free.<br>Only faculty can reserve rooms."
    : "Click a room to reserve it.<br>Click a reserved room to see who has it.";
  document.getElementById("tip-text").textContent = guestMode
    ? "Tell your professor which room is free. They can reserve it after signing in."
    : "Reserved rooms open up again automatically when the class time ends.";
  document.getElementById("map-crumb").textContent = guestMode
    ? `ACAD Building  ›  Floor ${seatFloor}  ›  Room availability`
    : `ACAD Building  ›  Floor ${seatFloor}  ›  Select a room`;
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
  const box = crop || isMobile() ? "70 80 660 660" : "0 0 800 770";
  let svg = `<svg width="800" height="770" viewBox="${box}">`;

  svg += `<circle cx="${centerX}" cy="${centerY}" r="196" fill="#F1F6FF" stroke="#DDE8FA"/>`;

  svg += ringMarkup(floor, centerX, centerY, 312, 208, 260, (room, path, labelX, labelY) => {
    // a small dot at the outer corner (left edge) of the rooms that belong to the professor's own college.
    // The room's first corner is read from its path, so this only needs the path and the map's centre.
    const own = profile.college && roomCollege(room) === profile.college;
    let dot = "";
    if (own) {
      const [startX, startY] = path.match(/M([\d.-]+) ([\d.-]+)/).slice(1).map(Number);
      const startAngle = Math.atan2(startY - centerY, startX - centerX);
      const radius = 312 - 16;
      const angle = startAngle + 10 / radius;
      dot = `<circle class="own-dot" cx="${(centerX + radius * Math.cos(angle)).toFixed(1)}" cy="${(centerY + radius * Math.sin(angle)).toFixed(1)}" r="4.5"/>`;
    }
    const state = roomState(room, selected, at);
    const active = (room === activeRoom ? " room--active" : "") + (isCourseRoom(room) ? " room--restricted" : "");
    return `
      <g class="room room--${state}${active}" data-room="${room}" tabindex="0"
         role="button" aria-label="Room ${roomLabel(room)}, ${state}">
        <title>${roomTitle(room)}</title>
        <path d="${path}"/>
        ${roomSvgText(room, labelX, labelY)}
        ${dot}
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

  if (guestMode || selectedRoom === null || getFloor(selectedRoom) !== seatFloor) {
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
    <h3>Room ${roomLabel(selectedRoom)}</h3>
    <p>Floor ${seatFloor}${roomCollege(selectedRoom) ? " · " + roomCollege(selectedRoom) : ""} · Available</p>
    ${roomName(selectedRoom) ? `<p class="selection__name">${roomName(selectedRoom)}</p>` : ""}
    ${isCourseRoom(selectedRoom) ? `<p class="selection__booked">Only ${COURSE_ROOMS[selectedRoom].course} classes can reserve it</p>` : ""}
    ${bookedLine}
    <button class="btn" id="reserve-room">Reserve this room</button>`;
}

function renderFloorStatus() {
  const rooms = FLOOR_ROOMS[seatFloor];
  const count = { vacant: 0, reserved: 0, inuse: 0, occupied: 0, course: 0 };
  rooms.forEach((room) => {
    count[roomStatus(room).key]++;
  });
  const taken = rooms.length - count.vacant;
  const row = (key, label) =>
    `<div class="status__row status__row--small status__row--${key}"><strong>${count[key]}</strong><span>${label}</span></div>`;

  document.getElementById("floor-status").innerHTML = `
    <p class="status__title">FLOOR ${seatFloor} TODAY</p>
    ${row("vacant", "vacant")}
    ${row("reserved", "reserved")}
    ${row("inuse", "in use")}
    ${row("occupied", "occupied (class schedule)")}
    ${row("course", guestMode ? "restricted rooms" : "locked for you (restricted)")}
    <div class="status__bar status__bar--low"><i style="width:${(taken / rooms.length) * 206}px"></i></div>`;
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

// For students: the free rooms of this floor at the viewed time, with how long each stays free.
function freeUntilText(room, at) {
  const next = slots.filter((s) => s.room === room && s.start > at).sort((a, b) => a.start - b.start)[0];
  return next ? `free until ${clockText(next.start)}` : "free all day";
}

function renderGuestFreeList(box) {
  const at = viewTime();
  const free = FLOOR_ROOMS[seatFloor].filter((room) => !isReserved(room, at));
  const shown = free.slice(0, 7);
  box.hidden = false;
  box.classList.add("reminder--guest");
  box.innerHTML = `
    <p class="reminder__label"><i></i>FREE ON FLOOR ${seatFloor}</p>
    <h3>${free.length} room${free.length === 1 ? "" : "s"}</h3>
    <p class="reminder__when">${viewAt === null ? "Right now" : dayLabel(at) + ", " + clockText(at)}</p>
    <hr>
    <ul class="free-list">
      ${shown.map((room) => `<li><b>Room ${roomLabel(room)}</b><span>${freeUntilText(room, at)}</span></li>`).join("") || "<li><span>No free room at this time.</span></li>"}
    </ul>
    ${free.length > shown.length ? `<span class="reminder__note">+${free.length - shown.length} more on the map</span>` : ""}`;
}

function renderReminder() {
  const box = document.getElementById("reminder");
  box.classList.remove("reminder--guest");
  if (guestMode) {
    renderGuestFreeList(box);
    return;
  }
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
    ? `<button class="reminder__cancel" data-end-slot="${slot.id}">End class early</button>`
    : `<button class="reminder__checkin" data-checkin="${slot.id}" ${shownPhase === "upcoming" ? "disabled" : ""}>On class</button>
       <button class="reminder__cancel" data-cancel-slot="${slot.id}">Cancel</button>`;
  const note = shownPhase === "upcoming"
    ? `<span class="reminder__note">Check-in opens at ${clockText(slot.start - CHECK_IN_GRACE_MINUTES * MINUTE)} (15 min before)</span>`
    : "";

  box.hidden = false;
  box.innerHTML = `
    <p class="reminder__label"><i></i>${heading}${pager}</p>
    <h3>Room ${roomLabel(slot.room)}</h3>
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

  if (guestMode) {
    popup.innerHTML = guestPopupHtml(room);
  } else if (!slotAt(room, viewTime()) && !ownTodaySlot(room) && !canUseRoom(room)) {
    const info = COURSE_ROOMS[room];
    popup.innerHTML = `
      <small>ROOM ${roomLabel(room)} · ${info.closed ? "CLOSED" : info.locked ? "LOCKED" : "RESTRICTED ROOM"}</small>
      <strong>${info.details || (info.closed ? "Closed room" : "Restricted room")}</strong>
      <span>Floor ${getFloor(room)}${info.locked || info.closed ? "" : " · " + info.course}</span>
      <em class="popup__note popup__note--locked">${info.closed ? "This room is closed by the admin and can't be reserved right now." : info.locked ? "This room is locked and can't be reserved." : `Only ${info.course} faculty can reserve this room.`}</em>`;
  } else {
    const slot = slotAt(room, viewTime()) || ownTodaySlot(room);
    const mine = isMine(slot);
    const going = slot.start <= viewTime() && viewTime() < slot.end;
    const daySlots = slotsOn(room, dateKey(viewTime()));
    const myOpen = daySlots.filter((s) => isMine(s) && s.end > Date.now());
    const several = myOpen.length > 1;
    const rowButton = (s) => {
      if (!isMine(s) || s.end <= Date.now()) {
        return "";
      }
      const ph = slotPhase(s);
      return ph === "checkin"
        ? `<button class="popup__mini popup__mini--yellow" data-checkin="${s.id}">On class</button>`
        : ph === "inclass"
          ? `<button class="popup__mini" data-end-slot="${s.id}">End early</button>`
          : `<button class="popup__mini" data-cancel-slot="${s.id}">Cancel</button>`;
    };
    const today = daySlots
      .map((s) => `<span class="popup__slot${s === slot ? " popup__slot--now" : ""}${several && isMine(s) ? " popup__slot--row" : ""}"><span>${formatRange(s.start, s.end)} · ${s.professor}</span>${several ? rowButton(s) : ""}</span>`)
      .join("");
    const actions = mine && !several
      ? `${slotPhase(slot) === "checkin" ? `<button class="popup__button popup__button--yellow" data-checkin="${slot.id}">On class</button>` : ""}
         ${slotPhase(slot) === "inclass"
           ? `<button class="popup__button" data-end-slot="${slot.id}">End class early</button>`
           : `<button class="popup__button" data-cancel-slot="${slot.id}">Cancel reservation</button>`}`
      : "";

    popup.innerHTML = `
      <small>ROOM ${roomLabel(room)} · ${roomStatus(room).label.toUpperCase()}${mine ? " · YOURS" : ""}</small>
      ${roomName(room) ? `<span class="popup__course">${roomName(room)}</span>` : ""}
      <strong>${slot.professor}</strong>
      <span>${slot.subject}</span>
      <span class="popup__course">${classLine(slot)}</span>
      <span class="popup__time">${formatRange(slot.start, slot.end)}</span>
      <em class="popup__note">${dateKey(viewTime()) === dateKey(Date.now()) ? "Booked today" : "Booked on " + dayLabel(viewTime())}</em>
      ${today}
      ${actions}
      ${canUseRoom(room) ? `<button class="popup__button popup__button--yellow" data-reserve-room="${room}">Reserve this room for another time</button>` : ""}`;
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

function guestPopupHtml(room) {
  const at = viewTime();
  const slot = slotAt(room, at);
  const info = COURSE_ROOMS[room];
  if (!slot && info && !canUseRoom(room)) {
    return `
      <small>ROOM ${roomLabel(room)} · ${info.closed ? "CLOSED" : info.locked ? "LOCKED" : "RESTRICTED ROOM"}</small>
      <strong>${info.details || (info.closed ? "Closed room" : "Restricted room")}</strong>
      <span>Floor ${getFloor(room)}${info.locked || info.closed ? "" : " · " + info.course}</span>
      <em class="popup__note popup__note--locked">${info.closed ? "This room is closed by the admin." : info.locked ? "This room is locked." : `Only ${info.course} faculty can reserve this room.`}</em>`;
  }
  if (!slot) {
    const next = slots.filter((s) => s.room === room && s.start > at).sort((a, b) => a.start - b.start)[0];
    return `
      <small>ROOM ${roomLabel(room)} · FREE</small>
      ${roomName(room) ? `<span class="popup__course">${roomName(room)}</span>` : ""}
      <strong>${next ? "Free until " + clockText(next.start) : "Free for the rest of the day"}</strong>
      <span>Floor ${getFloor(room)}</span>
      <em class="popup__note">Suggest it to your professor, who can reserve it.</em>`;
  }
  const day = slotsOn(room, dateKey(at))
    .map((s) => `<span class="popup__slot${s === slot ? " popup__slot--now" : ""}"><span>${formatRange(s.start, s.end)}</span></span>`)
    .join("");
  return `
    <small>ROOM ${roomLabel(room)} · ${roomStatus(room).label.toUpperCase()}</small>
    <strong>${slot.subject}</strong>
    <span class="popup__course">${classLine(slot)}</span>
    <span class="popup__time">${formatRange(slot.start, slot.end)}</span>
    <em class="popup__note">Free again at ${clockText(slot.end)}</em>
    ${day}`;
}

function hidePopup() {
  popupRoom = null;
  document.querySelectorAll(".popup").forEach((popup) => {
    popup.hidden = true;
  });
}

function handleRoomClick(room, event) {
  if (guestMode || isReserved(room)) {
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
        showToast(`Room ${roomLabel(slot.room)} was released: no check-in within ${CHECK_IN_LATE_MINUTES} minutes after the start time.`);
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