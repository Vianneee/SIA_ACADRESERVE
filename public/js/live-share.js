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
  const data = JSON.stringify({
    schedule,
    slots,
    released,
    savedAt: Date.now(),
  });
  const link = document.createElement("a");

  link.href = URL.createObjectURL(
    new Blob([data], { type: "application/json" }),
  );
  link.download = "schedule-data.json";
  link.click();
  URL.revokeObjectURL(link.href);
}

async function loadSharedSnapshot() {
  if (API.live || slots.length || !/^https?:/.test(window.location.protocol)) {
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

document
  .getElementById("download-data")
  .addEventListener("click", downloadScheduleData);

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

  document.getElementById("reserve-crumb").textContent =
    `ACAD Building  ›  Floor ${floor}  ›  Room ${roomLabel(room)}`;
  document.getElementById("mini-title").textContent = `Floor ${floor}`;
  document.getElementById("mini-room").textContent = roomLabel(room);
  document.getElementById("mini-map").innerHTML = buildMiniMapSvg(floor, room);
  document.getElementById("form-title").textContent =
    `Reserve Room ${roomLabel(room)}`;
  sub.textContent = sub.textContent.replace(/^Floor \d/, `Floor ${floor}`);
  document.getElementById("notice-room").textContent =
    `Room ${roomLabel(room)}`;
  document.getElementById("reserve-error").textContent = "";
  prefillReserveForm(room);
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
      showPopup(
        room,
        event,
        document.querySelector(".mini-card"),
        document.getElementById("mini-popup"),
      );
    } else {
      hidePopup();
      selectedRoom = room;
      refreshReserveRoom();
    }
  } else if (popupRoom !== null && !event.target.closest(".popup")) {
    hidePopup();
  }
});
