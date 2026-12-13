/* ==========================================================
   ROOM QR CODES
   Every room has its own QR code. Scanning it opens
   index.html?room=205, which shows that room's page.
   ========================================================== */
const QR_BASE_KEY = "acadReserveQrBase";
const scannedFromLink = Number(
  new URLSearchParams(window.location.search).get("room"),
);
let scannedRoom = allRooms().includes(scannedFromLink) ? scannedFromLink : null;

function defaultSiteAddress() {
  return window.location.origin === "null"
    ? window.location.href.split("?")[0]
    : window.location.origin + window.location.pathname;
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
  const local = /^(file:|http:\/\/(localhost|127\.|192\.168\.|10\.))/.test(
    base,
  );

  warning.hidden = !local;
  warning.textContent =
    "This address only works on this computer or your own Wi-Fi. " +
    "To scan with any phone, publish the system online and paste its address above.";

  document.getElementById("qr-grid").innerHTML = allRooms()
    .map(
      (room) => `
    <div class="qr-card">
      ${qrSvg(room)}
      <strong>Room ${roomLabel(room)}</strong>
      <span>Floor ${getFloor(room)}${roomCollege(room) ? " · " + roomCollege(room) : ""}</span>
    </div>`,
    )
    .join("");
}

document.getElementById("qr-base").addEventListener("input", () => {
  localStorage.setItem(
    QR_BASE_KEY,
    document.getElementById("qr-base").value.trim(),
  );
  renderQrCodes();
});

// Opens a clean page with every QR code, ready to print and stick on the doors
document.getElementById("print-qr").addEventListener("click", () => {
  const cards = allRooms()
    .map(
      (room) => `
    <div class="card">${qrSvg(room)}<b>Room ${roomLabel(room)}</b><span>Floor ${getFloor(room)} · Scan with your phone camera to see if it is free</span></div>`,
    )
    .join("");
  const page = window.open("", "_blank");

  if (!page) {
    showToast("Please allow pop-ups for this page, then press Print again.");
    return;
  }
  page.document
    .write(`<!DOCTYPE html><html><head><title>ACAD Reserve · Room QR codes</title>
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
    const word =
      slot.source === "admin"
        ? "Occupied"
        : slot.checkedIn
          ? "In use"
          : "Reserved";
    return slot.checkedIn
      ? { text: word, kind: "on" }
      : {
          text: `${word} · waiting for the professor · ${formatCountdown(graceDeadline(slot) - now)} left`,
          kind: "wait",
        };
  }
  if (now < slot.start && slot.start - now <= CHECK_IN_GRACE_MINUTES * MINUTE) {
    return {
      text: `Starts in ${formatCountdown(slot.start - now)}`,
      kind: "soon",
    };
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

  document.getElementById("room-crumb").textContent =
    `ACAD Building  ›  Floor ${getFloor(room)}  ›  Room ${roomLabel(room)}`;
  document.getElementById("room-title").textContent = `Room ${roomLabel(room)}`;
  document.getElementById("room-floor").textContent =
    `Floor ${getFloor(room)} · Updates live`;
  document.getElementById("room-signin").hidden = signedIn;
  document.getElementById("room-seatmap").hidden = !signedIn;

  const upcoming = slots
    .filter((slot) => slot.room === room && slot.end > now)
    .sort((a, b) => a.start - b.start);

  if (current) {
    const going = boardStatus(current);
    status.className =
      "roompage__status " +
      (going.kind === "on"
        ? "roompage__status--busy"
        : "roompage__status--yours");
    status.innerHTML =
      `<strong>${going.text}</strong>${current.professor} · ${current.subject}<br>` +
      `${classLine(current)} · ${formatRange(current.start, current.end)}`;
  } else {
    const next = upcoming[0];
    status.className = "roompage__status";
    status.innerHTML =
      `<strong>Vacant now</strong>` +
      (next
        ? `Next class ${dayLabel(next.start)}, ${formatRange(next.start, next.end)} · ${next.professor}`
        : "No classes are booked yet.");
  }

  // Group the upcoming bookings by day
  const lastDay = now + roomDays * 24 * 60 * MINUTE;
  const shown = upcoming.filter((slot) => slot.start < lastDay);
  const days = {};
  shown.forEach((slot) => {
    (days[dateKey(slot.start)] = days[dateKey(slot.start)] || []).push(slot);
  });

  document.getElementById("room-upcoming").innerHTML = shown.length
    ? Object.keys(days)
        .map(
          (key) => `
          <h3 class="board__day">${dayLabel(days[key][0].start)}</h3>
          <div class="list">${days[key]
            .map((slot) => {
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
            })
            .join("")}</div>`,
        )
        .join("")
    : `<p class="empty">No bookings in the next ${roomDays} days.</p>`;

  document.getElementById("room-more").hidden = upcoming.length <= shown.length;
  const reserve = document.getElementById("room-reserve");
  const blocked = signedIn && !canUseRoom(room);
  reserve.hidden = blocked;
  if (blocked) {
    status.innerHTML += `<br><em>${COURSE_ROOMS[room].locked ? "This room is locked and can't be reserved." : "Only " + COURSE_ROOMS[room].course + " faculty can reserve this room."}</em>`;
  }
  reserve.textContent = signedIn
    ? "Reserve this room"
    : "Professor? Sign in to reserve";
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
