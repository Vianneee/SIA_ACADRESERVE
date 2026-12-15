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
            <span>Room ${roomLabel(slot.room)} · ${formatRange(slot.start, slot.end)} · ${classLine(slot)}</span>
            <span class="item__timer" data-timer="${slot.id}" data-phase="${phase}">${reminderChipText(slot)}</span>
            ${phase === "upcoming" ? `<span>Check-in opens at ${clockText(slot.start - CHECK_IN_GRACE_MINUTES * MINUTE)}.</span>` : ""}
          </div>
          <div class="item__actions">
            ${phase === "inclass" ? "" : `<button class="item__oncls" data-checkin="${slot.id}" ${phase === "upcoming" ? "disabled" : ""}>On class</button>`}
            ${phase === "inclass"
              ? `<button class="item__delete" data-end-slot="${slot.id}">End class early</button>`
              : `<button class="item__delete" data-cancel-slot="${slot.id}">Cancel</button>`}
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
            <span>${dayLabel(slot.start)}, ${formatRange(slot.start, slot.end)} · Room ${roomLabel(slot.room)}</span>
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
    `Room ${roomLabel(entry.room)} will be released for every ${DAY_NAMES[entry.day]} of the semester, ` +
      `so other professors can reserve it. You can still reserve rooms yourself.`,
    "Yes, delete it",
    () => {
      removeScheduleEntry(entry.id);
      if (activeScreen() === "admin") {
        addNotice(
          String(entry.email).toLowerCase(),
          `The admin removed your class ${entry.subject} (${DAY_NAMES[entry.day]}, Room ${roomLabel(entry.room)}). The room is released.`
        );
        renderAdminList();
      } else {
        renderSchedule();
      }
      showToast(`${entry.subject} removed. Room ${roomLabel(entry.room)} is released.`);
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

  const upcoming = slots
    .filter((slot) => slot.room === room && slot.end > Date.now())
    .sort((a, b) => a.start - b.start)
    .slice(0, 6);

  box.className = "result";
  box.innerHTML = `<strong>Room ${roomLabel(room)} · Floor ${getFloor(room)}${isCourseRoom(room) ? (COURSE_ROOMS[room].closed ? " · closed" : COURSE_ROOMS[room].locked ? " · locked" : " · only " + COURSE_ROOMS[room].course + " classes") : ""}</strong>` +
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
    ["schedules", "map", "history", "qr"].forEach((pane) => {
      document.getElementById("admin-tab-" + pane).hidden = pane !== name;
    });
    if (name === "map") {
      renderAdminMap();
    }
    if (name === "history") {
      loadHistory(true);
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
    adminRoom = number;
    if (adminRoom) {
      document.getElementById("a-room").value = number;
    }
    showRoomHint();
    renderAdminMap();
    showAdminRoomInfo(number);
    fillRoomEdit(number);
  }
});

/* ---------- admin: open / close a room, change its college ---------- */
let collegeOptionsLoaded = false;

async function fillRoomEdit(room) {
  const box = document.getElementById("admin-room-edit");
  const config = ROOM_CONFIG[room];
  document.getElementById("re-msg").hidden = true;
  if (!API.live || !config) {
    box.hidden = true;   // demo mode has no database to change
    return;
  }
  if (!collegeOptionsLoaded) {
    try {
      const { colleges } = await API.call("GET", "/api/lookups");
      document.getElementById("re-college").insertAdjacentHTML("beforeend",
        colleges.map((c) => `<option value="${c.college_code}">${c.college_code} · ${c.college_name}</option>`).join(""));
      collegeOptionsLoaded = true;
    } catch (error) {
      box.hidden = true;
      return;
    }
  }
  box.hidden = false;
  box.dataset.room = room;
  document.getElementById("re-title").textContent = `Room ${roomLabel(room)} settings`;
  document.getElementById("re-open").checked = Boolean(config.is_active);
  document.getElementById("re-college").value = config.college_code || "";
  document.getElementById("re-restricted").checked = Boolean(config.restricted);
  // the card sits below the map, so bring it into view after a room is clicked
  // scroll only the map pane (never the clipped panel around it, which the user cannot scroll back)
  const pane = document.getElementById("admin-tab-map");
  pane.style.minHeight = "0";
  pane.style.overflowY = "auto";
  const panel = pane.parentElement;
  if (panel) panel.scrollTop = 0;
  const target = box.offsetTop + box.offsetHeight - pane.clientHeight + 16;
  pane.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
}

document.getElementById("re-save").addEventListener("click", async () => {
  const box = document.getElementById("admin-room-edit");
  const room = Number(box.dataset.room);
  const config = ROOM_CONFIG[room];
  const msg = document.getElementById("re-msg");
  const college = document.getElementById("re-college").value;
  const restricted = document.getElementById("re-restricted").checked;
  msg.hidden = false;
  if (restricted && !college) {
    msg.textContent = "Choose a college first, or untick the restriction.";
    return;
  }
  try {
    const result = await API.call("PUT", "/api/rooms/" + config.room_id, {
      is_active: document.getElementById("re-open").checked,
      college_code: college,
      restricted
    });
    await liveRefreshRooms();
    await liveRefreshSlots(true);
    renderAdminMap();
    showAdminRoomInfo(room);
    msg.textContent = `Saved. ${result.cancelled ? result.cancelled + " reservation" + (result.cancelled > 1 ? "s were" : " was") + " cancelled and the professors were emailed." : "Everyone sees the change within a few seconds."}`;
  } catch (error) {
    msg.textContent = error.message;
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


/* ---------- admin: reservation history ---------- */
const HISTORY_PAGE = 15;
let historyOffset = 0;
let historyTotal = 0;
const STATUS_TEXT = { reserved: "Reserved", in_use: "In use", completed: "Completed", expired: "Released (no check-in)", cancelled: "Cancelled" };

function historyQuery(extra = {}) {
  const params = new URLSearchParams({
    q: document.getElementById("hist-q").value.trim(),
    status: document.getElementById("hist-status").value,
    type: document.getElementById("hist-type").value,
    from: document.getElementById("hist-from").value,
    to: document.getElementById("hist-to").value,
    ...extra
  });
  [...params.keys()].forEach((key) => { if (!params.get(key)) params.delete(key); });
  return params.toString();
}

function clockFromTime(text) {
  const [h, m] = String(text).split(":").map(Number);
  return `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

function shortStamp(text) {
  return text ? new Date(String(text).replace(" ", "T")).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
}

async function loadHistory(reset = false) {
  const list = document.getElementById("hist-list");
  if (reset) historyOffset = 0;
  if (!API.live) {
    list.innerHTML = '<p class="empty">The reservation history is kept in the database, so it only shows on the live site.</p>';
    document.getElementById("hist-count").textContent = "";
    return;
  }
  try {
    const { total, rows } = await API.call("GET", "/api/reservations/history?" + historyQuery({ limit: HISTORY_PAGE, offset: historyOffset }));
    historyTotal = total;
    list.innerHTML = rows.length
      ? rows.map((r) => `
          <div class="item">
            <div class="item__main">
              <strong>Room ${r.room_label} · ${r.subject_name} (${r.subject_code})</strong>
              <span>${r.full_name} · ${r.email}</span>
              <span>${r.reservation_date} · ${clockFromTime(r.time_in)} – ${clockFromTime(r.time_out)} · ${r.section}</span>
              <span>${r.is_class ? "Scheduled class" : "Booked " + shortStamp(r.created_at)}${r.checked_in_at ? " · checked in " + shortStamp(r.checked_in_at) : ""}${r.released_at ? " · released " + shortStamp(r.released_at) : ""}</span>
            </div>
            <span class="history__status history__status--${r.status}">${STATUS_TEXT[r.status] || r.status}</span>
          </div>`).join("")
      : '<p class="empty">No reservations match.</p>';
    const from = total ? historyOffset + 1 : 0;
    document.getElementById("hist-count").textContent = `${from}–${Math.min(historyOffset + HISTORY_PAGE, total)} of ${total}`;
    document.getElementById("hist-prev").disabled = historyOffset === 0;
    document.getElementById("hist-next").disabled = historyOffset + HISTORY_PAGE >= total;
  } catch (error) {
    list.innerHTML = `<p class="empty">${error.message}</p>`;
  }
}

async function downloadHistoryCsv() {
  if (!API.live) return;
  const { rows } = await API.call("GET", "/api/reservations/history?" + historyQuery({ limit: 1000, offset: 0 }));
  const cell = (value) => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const header = ["date", "time_in", "time_out", "room", "professor", "email", "subject", "subject_code", "section", "type", "status", "booked_at", "checked_in_at", "released_at"];
  const lines = rows.map((r) => [r.reservation_date, r.time_in, r.time_out, r.room_label, r.full_name, r.email, r.subject_name, r.subject_code, r.section,
    r.is_class ? "class" : "reservation", r.status, r.created_at, r.checked_in_at, r.released_at].map(cell).join(","));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" }));
  link.download = "reservation-history.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

let historyTimer = null;
["hist-status", "hist-type", "hist-from", "hist-to"].forEach((id) => document.getElementById(id).addEventListener("change", () => loadHistory(true)));
document.getElementById("hist-q").addEventListener("input", () => {
  clearTimeout(historyTimer);
  historyTimer = setTimeout(() => loadHistory(true), 300);
});
document.getElementById("hist-prev").addEventListener("click", () => { historyOffset = Math.max(0, historyOffset - HISTORY_PAGE); loadHistory(); });
document.getElementById("hist-next").addEventListener("click", () => { historyOffset += HISTORY_PAGE; loadHistory(); });
document.getElementById("hist-csv").addEventListener("click", downloadHistoryCsv);