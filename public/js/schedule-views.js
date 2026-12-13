/* ---------- My schedule (professor) ---------- */
function renderSchedule() {
  updateProfile();
  document.getElementById("schedule-crumb").textContent =
    "ACAD Building  ›  My schedule";

  const email = userEmail.toLowerCase();
  const weekly = schedule
    .filter((entry) => entry.email === email)
    .sort((a, b) => a.day - b.day || a.timeIn.localeCompare(b.timeIn));
  const onetime = ownSlots().filter((slot) => slot.source !== "admin");

  document.getElementById("schedule-sub").textContent =
    `${profile.name} · ${email} · ${weekly.length} weekly class${weekly.length === 1 ? "" : "es"}`;

  const today = todaySlots();
  document.getElementById("my-today").innerHTML = today.length
    ? today
        .map((slot) => {
          const phase = slotPhase(slot);
          return `
        <div class="item">
          <div class="item__main">
            <strong>${slot.subject}</strong>
            <span>Room ${roomLabel(slot.room)} · ${formatRange(slot.start, slot.end)} · ${classLine(slot)}</span>
            <span class="item__timer" data-timer="${slot.id}" data-phase="${phase}">${reminderChipText(slot)}</span>
            ${phase === "upcoming" ? `<span>The 15-minute timer starts at ${clockText(slot.start)}.</span>` : ""}
          </div>
          <div class="item__actions">
            ${phase === "inclass" ? "" : `<button class="item__oncls" data-checkin="${slot.id}" ${phase === "upcoming" ? "disabled" : ""}>On class</button>`}
            ${
              phase === "inclass"
                ? `<button class="item__delete" data-end-slot="${slot.id}">End class early</button>`
                : `<button class="item__delete" data-cancel-slot="${slot.id}">Cancel</button>`
            }
          </div>
        </div>`;
        })
        .join("")
    : `<p class="empty">No classes today.</p>`;

  document.getElementById("my-weekly").innerHTML = weekly.length
    ? weekly
        .map(
          (entry) => `
        <div class="item">
          <div class="item__main">
            <strong>${entry.subject}</strong>
            <span>${weeklyText(entry)}</span>
            <span>${classLine(entry)}</span>
          </div>
          <button class="item__delete" data-delete-entry="${entry.id}">Delete</button>
        </div>`,
        )
        .join("")
    : `<p class="empty">The admin hasn't uploaded a schedule for you yet.</p>`;

  document.getElementById("my-onetime").innerHTML = onetime.length
    ? onetime
        .map(
          (slot) => `
        <div class="item">
          <div class="item__main">
            <strong>${slot.subject}</strong>
            <span>${dayLabel(slot.start)}, ${formatRange(slot.start, slot.end)} · Room ${roomLabel(slot.room)}</span>
            <span>${classLine(slot)}</span>
          </div>
          <button class="item__delete" data-cancel-slot="${slot.id}">Cancel</button>
        </div>`,
        )
        .join("")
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
          `The admin removed your class ${entry.subject} (${DAY_NAMES[entry.day]}, Room ${roomLabel(entry.room)}). The room is released.`,
        );
        renderAdminList();
      } else {
        renderSchedule();
      }
      showToast(
        `${entry.subject} removed. Room ${roomLabel(entry.room)} is released.`,
      );
    },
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
    button.classList.toggle(
      "tab--on",
      Number(button.dataset.adminFloor) === adminFloor,
    );
  });
  document.getElementById("admin-map").innerHTML = buildFloorSvg(
    adminFloor,
    adminRoom,
    Date.now(),
    null,
    true,
  );
}

function showAdminRoomInfo(room) {
  const box = document.getElementById("admin-room-info");

  const upcoming = slots
    .filter((slot) => slot.room === room && slot.end > Date.now())
    .sort((a, b) => a.start - b.start)
    .slice(0, 6);

  box.className = "result";
  box.innerHTML =
    `<strong>Room ${roomLabel(room)} · Floor ${getFloor(room)}${isCourseRoom(room) ? " · only " + COURSE_ROOMS[room].course + " classes" : ""}</strong>` +
    (upcoming.length
      ? "Next bookings:<ul>" +
        upcoming
          .map(
            (slot) =>
              `<li>${dayLabel(slot.start)} ${formatRange(slot.start, slot.end)} · ${slot.professor}</li>`,
          )
          .join("") +
        "</ul>"
      : "No bookings yet. The room number was filled in for you.");
}

document.getElementById("a-room").addEventListener("input", showRoomHint);
document
  .getElementById("p-semester")
  .addEventListener("change", applySemesterDefaults);
document.getElementById("p-email").addEventListener("change", () => {
  const known = schedule.find(
    (entry) =>
      entry.email ===
      document.getElementById("p-email").value.trim().toLowerCase(),
  );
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
    adminRoom = number;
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
