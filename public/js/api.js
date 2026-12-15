/* ==========================================================
   TALKING TO THE SERVER
   When the website is opened from the Node server (http://...), API.live is true and
   everything is saved in the MySQL database. When the page is opened as a plain file
   (double-click index.html) there is no server, so the old demo mode keeps working.
   ========================================================== */
const API = {
  live: false,
  user: null,        // who is logged in: { full_name, email, role, college_code }
  setupToken: ""     // proof that the PIN was right, used once to save the password
};

/* ---------- loading state ----------
   Any button that starts a request that saves something (log in, save, cancel, upload...) shows a spinner and
   can't be pressed again until the server answers. This is done here once, so every button gets it. */
let lastPressed = { el: null, at: 0 };

document.addEventListener("click", (event) => {
  const button = event.target.closest("button, .btn");
  if (button && button.classList.contains("is-loading")) {
    event.preventDefault();
    event.stopImmediatePropagation();   // a second tap while waiting does nothing
    return;
  }
  lastPressed = { el: button, at: Date.now() };
}, true);

// Enter in a text box submits too: use the screen's main button for the spinner
document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !event.target.matches("input")) {
    return;
  }
  const main = document.querySelector(".screen.active .btn--yellow, .modal:not([hidden]) .btn--yellow");
  lastPressed = { el: main, at: Date.now() };
}, true);

function startLoading(method) {
  let button = null;
  if (method !== "GET" && lastPressed.el && Date.now() - lastPressed.at < 2500) {
    button = lastPressed.el;
  } else {
    // a follow-up request of something already running (for example loading the map after log in)
    button = document.querySelector(".is-loading");
  }
  if (!button || !button.isConnected) {
    return () => {};
  }
  const count = Number(button.dataset.loading || 0) + 1;
  button.dataset.loading = count;
  if (count === 1) {
    button.classList.add("is-loading");
    button.setAttribute("aria-busy", "true");
    if (getComputedStyle(button).position === "static") {
      button.style.position = "relative";
      button.dataset.madeRelative = "1";
    }
  }
  return () => {
    // wait a moment so a chain of requests doesn't flicker the button back and forth
    setTimeout(() => {
      const left = Number(button.dataset.loading || 1) - 1;
      button.dataset.loading = left;
      if (left <= 0) {
        button.classList.remove("is-loading");
        button.removeAttribute("aria-busy");
        if (button.dataset.madeRelative) {
          button.style.position = "";
          delete button.dataset.madeRelative;
        }
      }
    }, 250);
  };
}

API.call = async function (method, url, body) {
  const done = startLoading(method);
  try {
    return await API.request(method, url, body);
  } finally {
    done();
  }
};

API.request = async function (method, url, body) {
  const options = { method, headers: {}, credentials: "same-origin" };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  let data = {};
  try {
    data = await response.json();
  } catch (error) {
    /* no JSON in the answer */
  }
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong. Please try again.");
  }
  return data;
};

API.logout = function () {
  API.user = null;
  API.call("POST", "/api/auth/logout").catch(() => {});
};

// Is there a server behind this page?
API.ready = (async function () {
  if (!/^https?:/.test(window.location.protocol)) {
    return;
  }
  try {
    const controller = new AbortController();
    // A sleeping free host (Render) can take up to a minute to wake, so an online page waits much longer
    // than a local one. Giving up too early would silently switch a live site into demo mode.
    const local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
    const timer = setTimeout(() => controller.abort(), local ? 3000 : 60000);
    const response = await fetch("/api/lookups", { signal: controller.signal });
    clearTimeout(timer);
    if (response.ok) {
      API.live = true;
      const lookups = await response.json();
      if (lookups.settings) {
        bookingRules.maxActiveBookings = lookups.settings.maxActiveBookings;
        bookingRules.maxHours = lookups.settings.maxHours;
      }
      document.querySelectorAll(".login__demo").forEach((el) => (el.hidden = true));
    }
  } catch (error) {
    /* no server: demo mode */
  }
})();

// The screen to reopen after a reload: only screens that make sense without extra context.
function restoreTarget(user) {
  let saved = "";
  try {
    saved = sessionStorage.getItem("acadScreen") || "";
    seatFloor = Number(sessionStorage.getItem("acadFloor")) || 1;
  } catch (error) {
    return "";
  }
  if (user.role === "Administrator") {
    return saved === "admin" ? "admin" : "";
  }
  if (saved === "map" || saved === "reserve" || saved === "done" || saved === "room") return "map";
  return saved === "schedule" ? "schedule" : "";
}

// While a sleeping free server wakes up, tell the visitor why the page is quiet.
if (/^https?:/.test(window.location.protocol)) {
  const wakeTimer = setTimeout(() => {
    const note = document.getElementById("welcome-wake");
    if (note && currentScreen === "welcome") note.hidden = false;
  }, 3000);
  setTimeout(() => {
    API.ready.then(() => {
      clearTimeout(wakeTimer);
      const note = document.getElementById("welcome-wake");
      if (note) note.hidden = true;
    });
  }, 0);
}

// After a reload the browser still has its login cookie, so ask the server who this is
// and open the app again instead of showing the welcome screen.
API.restoreSession = async function () {
  await API.ready;
  if (!API.live || API.user) {
    return;
  }
  try {
    const { user } = await API.call("GET", "/api/auth/me");
    // A reload brings the visitor back to the screen they were on (same tab). With nothing to go back to,
    // offer "Continue as ..." on the welcome screen and let the visitor choose.
    // (Someone who already tapped "Get started" or opened the student view wants something else, so nothing is shown.)
    if (currentScreen === "welcome") {
      const target = restoreTarget(user);
      if (target) {
        await liveSignIn(true, target);
        return;
      }
      API.pendingUser = user;
      document.getElementById("welcome-continue-name").textContent = profileFor(user).name;
      document.getElementById("welcome-continue").hidden = false;
    }
  } catch (error) {
    /* not logged in (or the session ended): stay on the welcome screen */
  }
};

window.addEventListener("load", () => {
  API.restoreSession();
  const resume = document.getElementById("welcome-continue");
  if (resume) {
    resume.addEventListener("click", async () => {
      resume.classList.add("is-loading");
      try {
        await liveSignIn();
        API.pendingUser = null;
      } catch (error) {
        resume.hidden = true;   // the session ended: use Get started to sign in
      }
      resume.classList.remove("is-loading");
    });
  }
});

/* ---------- accounts ---------- */
async function liveLogIn(email, password, error) {
  error.textContent = "";
  try {
    await API.call("POST", "/api/auth/login", { email, password });
    await liveSignIn();
  } catch (err) {
    error.textContent = err.message;
  }
}

// Ask the server who is logged in, then open the right screen.
async function liveSignIn(fromRestore = false, target = "") {
  const { user } = await API.call("GET", "/api/auth/me");
  if (fromRestore && currentScreen !== "welcome") {
    return;
  }
  API.user = user;
  userEmail = user.email;
  pendingEmail = "";
  profile = profileFor(user);
  await liveRefreshSlots();
  await liveRefreshSchedule();
  if (fromRestore && currentScreen !== "welcome") {
    API.user = null;
    userEmail = "";
    return;
  }
  goTo(target || (user.role === "Administrator" ? "admin" : scannedRoom ? "room" : "map"));
  liveShowNotices();
}

function profileFor(user) {
  if (user.role === "Administrator") {
    return { name: "Admin", initials: "AD", college: "" };
  }
  const words = user.email.split("@")[0].split(/[._-]+/).filter(Boolean);
  const last = words.length ? words[words.length - 1] : user.email;
  return {
    name: user.role === "Professor" ? "Prof. " + last.charAt(0).toUpperCase() + last.slice(1) : last,
    initials: words.slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("") || "?",
    college: user.college_code || ""
  };
}

async function liveSendPin(email, error, isResend = false) {
  error.textContent = "";
  try {
    if (authMode === "reset" || authFlow === "reset" && isResend) {
      await API.call("POST", "/api/auth/forgot", { email });
    } else {
      await API.call("POST", "/api/auth/register", { email });
    }
  } catch (err) {
    error.textContent = err.message;
    return;
  }
  if (!isResend) {
    authFlow = authMode;
  }
  pendingEmail = email;
  pinIssuedAt = Date.now();
  document.getElementById("pin-email").textContent = pendingEmail;
  setPinNote(authFlow === "reset");
  clearPinBoxes();
  startResendTimer();
  if (!isResend) {
    goTo("pin");
  } else {
    document.querySelector(".pin-box").focus();
  }
}

async function liveVerifyPin(entered, error) {
  error.textContent = "";
  try {
    const result = await API.call("POST", "/api/auth/verify-pin", {
      email: pendingEmail,
      pin: entered,
      purpose: authFlow === "reset" ? "password_reset" : "registration"
    });
    API.setupToken = result.setupToken;
  } catch (err) {
    error.textContent = err.message;
    return;
  }
  openSetPassword();
}

async function liveSetPassword(password, college, error) {
  try {
    await API.call("POST", "/api/auth/set-password", { setupToken: API.setupToken, password, college_code: authFlow === "reset" ? undefined : college });
    API.setupToken = "";
    await liveSignIn();
  } catch (err) {
    error.textContent = err.message;
  }
}

/* ==========================================================
   SLOTS (everything on the calendar) AND THE ACTIONS ON THEM
   ========================================================== */
let slotsSignature = "";

function roomIdFromLabel(label) {
  for (const floor of Object.keys(FLOOR_ROOMS)) {
    const found = FLOOR_ROOMS[floor].find((id) => roomLabel(id) === label);
    if (found) {
      return found;
    }
  }
  return null;
}

function slotFromServer(item) {
  const room = roomIdFromLabel(item.room);
  if (room === null) {
    return null;
  }
  const start = timeOn(item.date, item.start);
  return {
    id: item.id,
    room,
    owner: item.mine && userEmail ? userEmail.toLowerCase() : "other",
    professor: item.professor,
    subject: item.subject,
    course: item.course,
    year: item.year,
    section: item.section,
    start,
    end: timeOn(item.date, item.end),
    createdAt: item.createdAt ? new Date(item.createdAt.replace(" ", "T")).getTime() : start,
    checkedIn: item.checkedIn,
    source: item.source,
    scheduleId: item.scheduleId || null,
    reservationId: item.reservationId || null
  };
}

function redrawActiveScreen() {
  const screen = activeScreen();
  if (screen === "map") {
    hidePopup();
    renderSeatMap();
  } else if (screen === "room") {
    renderRoomPage();
  } else if (screen === "schedule") {
    renderSchedule();
  } else if (screen === "admin") {
    renderAdmin();
  }
}

// Load the calendar from the server. Redraws only when something changed.
async function liveRefreshSlots(force = false) {
  if (!API.live) {
    return;
  }
  const data = await API.call("GET", "/api/slots?days=14");
  slots = data.slots.map(slotFromServer).filter(Boolean);
  const signature = slots.map((s) => s.id + (s.checkedIn ? "!" : "") + s.owner).join("|");
  if (force || signature !== slotsSignature) {
    slotsSignature = signature;
    if (!force) {
      redrawActiveScreen();
    }
  }
}

// The admin can close a room or change its college: the server's list decides what the map shows.
let roomsSignature = "";
function applyRoomConfig(rooms) {
  rooms.forEach((r) => {
    const id = roomIdFromLabel(r.room_label);
    if (id === null) return;
    ROOM_CONFIG[id] = r;
    if (r.college_code) ROOM_COLLEGE[id] = r.college_code;
    else delete ROOM_COLLEGE[id];
    const details = ROOM_DETAILS[id] || "";
    if (!r.is_active) COURSE_ROOMS[id] = { course: "", locked: true, closed: true, details };
    else if (r.restricted) COURSE_ROOMS[id] = r.college_code ? { course: r.college_code, details } : { course: "", locked: true, details };
    else delete COURSE_ROOMS[id];
  });
}

async function liveRefreshRooms() {
  if (!API.live) {
    return;
  }
  const { rooms } = await API.call("GET", "/api/rooms/config");
  const signature = rooms.map((r) => [r.room_label, r.is_active, r.restricted, r.college_code].join(":")).join("|");
  if (signature !== roomsSignature) {
    roomsSignature = signature;
    applyRoomConfig(rooms);
    redrawActiveScreen();
  }
}

API.ready.then(() => {
  if (!API.live) {
    return;
  }
  slots = [];
  liveRefreshRooms().catch(() => {});
  liveRefreshSlots().catch(() => {});
  setInterval(() => {
    if (!document.hidden) {
      liveRefreshRooms().catch(() => {});
      liveRefreshSlots().catch(() => {});
      liveShowNotices();
    }
  }, 15000);
});

async function liveReserve(data, error) {
  const button = document.getElementById("save-reservation");
  button.disabled = true;
  try {
    const result = await API.call("POST", "/api/reservations", {
      room: roomLabel(data.room),
      subject: data.subject,
      subject_name: data.subjectName,
      subject_code: data.subjectCode,
      course: data.course,
      year_level: data.year,
      section_name: data.section,
      date: data.date,
      time_in: data.timeIn,
      time_out: data.timeOut
    });
    await liveRefreshSlots(true);
    rememberDetails({ professor: data.professor, course: data.course, year: data.year, section: data.section });
    shownSlotId = "r" + result.reservation_id;
    selectedRoom = null;
    goTo("done");
  } catch (err) {
    error.textContent = err.message;
  } finally {
    button.disabled = false;
  }
}

// Cancel a reservation, or end a running class early. A scheduled class is cancelled for today only.
async function liveCancel(slot, early) {
  try {
    if (slot.reservationId) {
      await API.call("POST", `/api/reservations/${slot.reservationId}/cancel`);
    } else {
      await API.call("POST", `/api/schedule/${slot.scheduleId}/cancel`, {
        date: dateKey(slot.start),
        reason: early ? "Ended early" : "Cancelled by the professor"
      });
    }
    await liveRefreshSlots(true);
  } catch (err) {
    showToast(err.message);
    return;
  }
  pickRecentReservation();
  hidePopup();
  selectedRoom = null;

  if (activeScreen() === "schedule") {
    renderSchedule();
  } else {
    seatFloor = getFloor(slot.room);
    goTo("map");
  }
  showToast(early
    ? `Class ended early. Room ${roomLabel(slot.room)} is vacant again.`
    : `Room ${roomLabel(slot.room)} reservation cancelled. The room is available again.`);
}

async function liveCheckIn(slot) {
  try {
    if (slot.reservationId) {
      await API.call("POST", `/api/reservations/${slot.reservationId}/check-in`);
    } else {
      await API.call("POST", `/api/schedule/${slot.scheduleId}/check-in`);
    }
    await liveRefreshSlots(true);
  } catch (err) {
    showToast(err.message);
    return;
  }
  hidePopup();
  if (activeScreen() === "schedule") {
    renderSchedule();
  } else {
    renderSeatMap();
  }
  showToast(`On class. Room ${roomLabel(slot.room)} is yours until ${clockText(slot.end)}.`);
}

/* ==========================================================
   ADMIN: THE SEMESTER SCHEDULE AND THE BOOKING RULES
   ========================================================== */
const YEAR_TEXT = ["", "1st Year", "2nd Year", "3rd Year", "4th Year"];

// Load the weekly classes. The lists on the admin screen and "My schedule" are drawn from them.
async function liveRefreshSchedule() {
  if (!API.live || !API.user) {
    return;
  }
  const data = await API.call("GET", "/api/schedule");
  schedule = data.classes.map((c) => ({
    id: "s" + c.schedule_id,
    serverId: c.schedule_id,
    email: c.professor_email,
    room: roomIdFromLabel(c.room_label),
    day: DAY_NAMES.indexOf(c.day_of_week),
    timeIn: String(c.time_start).slice(0, 5),
    timeOut: String(c.time_end).slice(0, 5),
    semStart: c.start_date,
    semEnd: c.end_date,
    semester: c.term,
    college: c.college_code || "",
    professor: c.professor,
    subject: c.subject_name,
    course: c.course_code,
    year: YEAR_TEXT[c.year_level],
    section: c.section_name
  })).filter((entry) => entry.room !== null);
}

async function liveRefreshAll() {
  await liveRefreshSchedule();
  await liveRefreshSlots(true);
  redrawActiveScreen();
}

API.ready.then(() => {
  if (API.live) {
    setInterval(() => {
      if (!document.hidden && API.user) {
        liveRefreshSchedule().then(() => {
          if (activeScreen() === "admin" || activeScreen() === "schedule") {
            redrawActiveScreen();
          }
        }).catch(() => {});
      }
    }, 30000);
    const snapshot = document.getElementById("download-data");
    if (snapshot) {
      snapshot.hidden = true;
    }
  }
});

function liveRowFrom(data, check, rowNumber) {
  return {
    row: rowNumber,
    room: roomLabel(check.room),
    days: DAY_NAMES[check.day],
    time_start: check.timeIn,
    time_end: check.timeOut,
    professor_email: check.email,
    professor_name: data.name,
    subject: data.subject,
    subject_code: data.subjectCode,
    college: data.college,
    course: data.course,
    year: data.year,
    section: data.section
  };
}

function liveSemester(dates, semesterLabel) {
  return { term: semesterLabel, start_date: dates[0], end_date: dates[1] };
}

async function liveUploadRows(rows, problems, dates, semesterLabel, fileName) {
  let result = { imported: 0, problems: [], overridden: [] };
  if (rows.length) {
    try {
      result = await API.call("POST", "/api/schedule/upload", {
        file_name: fileName,
        semester: liveSemester(dates, semesterLabel),
        rows
      });
    } catch (err) {
      showAdminMessage(err.message);
      return;
    }
  }
  const serverProblems = result.problems.map((p) => `Row ${p.row}: ${p.problem}`);
  showUploadResult(result.imported, result.imported, [...problems, ...serverProblems], [],
    result.overridden.map((label) => `Room ${label}`));
  await liveRefreshAll();
}

async function liveAddOne(data, dates, error) {
  const check = checkEntry(data);
  if (check.error) {
    error.textContent = "Can't add this class: " + check.error + ".";
    return;
  }
  try {
    const row = liveRowFrom(data, check, 1);
    const result = await API.call("POST", "/api/schedule", { ...row, semester: liveSemester(dates, data.semester) });
    error.textContent = "";
    ["a-subject", "a-subject-code", "a-course", "a-section", "a-room", "a-in", "a-out"].forEach((id) => {
      document.getElementById(id).value = "";
    });
    showRoomHint();
    showUploadResult(1, 1, [], [], result.overridden.map((label) => `Room ${label}`));
    await liveRefreshAll();
  } catch (err) {
    error.textContent = "Can't add this class: " + err.message;
  }
}

// The list updates at once; the server confirms (or the list is put back).
async function liveRemoveEntry(entry) {
  if (!entry) {
    return;
  }
  schedule = schedule.filter((item) => item.id !== entry.id);
  slots = slots.filter((slot) => slot.scheduleId !== entry.serverId);
  try {
    await API.call("DELETE", "/api/schedule/" + entry.serverId);
  } catch (err) {
    showToast(err.message);
  }
  await liveRefreshAll();
}

async function liveSaveRules(bookings, hours) {
  try {
    const data = await API.call("PUT", "/api/settings", { maxActiveBookings: bookings, maxHours: hours });
    bookingRules = { maxActiveBookings: data.settings.maxActiveBookings, maxHours: data.settings.maxHours };
    showToast("Booking rules saved.");
  } catch (err) {
    showToast(err.message);
  }
}

/* ---------- alerts ---------- */
// Shows new alerts (for example "your reservation expired") once, then marks them as read.
async function liveShowNotices() {
  if (!API.live || !API.user) {
    return;
  }
  try {
    const { notifications } = await API.call("GET", "/api/notifications");
    const unread = notifications.filter((n) => !n.is_read);
    if (!unread.length) {
      return;
    }
    await API.call("POST", "/api/notifications/read");
    // "Booking Confirmed" is already on screen when it is made, so it is not shown again
    const worth = unread.filter((n) => n.notif_type !== "Booking Confirmed");
    if (worth.length) {
      showToast(worth.map((n) => n.message).join(" "), 9000);
    }
  } catch (err) {
    /* alerts are not critical: try again at the next refresh */
  }
}