/* ==========================================================
   TALKING TO THE SERVER
   When the website is opened from the Node server (http://...), API.live is true and
   everything is saved in the MySQL database. When the page is opened as a plain file
   (double-click index.html) there is no server, so the old demo mode keeps working.
   ========================================================== */
const API = {
  live: false,
  user: null, // who is logged in: { full_name, email, role, college_code }
  setupToken: "", // proof that the PIN was right, used once to save the password
};

API.call = async function (method, url, body) {
  const options = { method, headers: {}, credentials: "same-origin" };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    throw new Error(
      "Can't reach the server. Check your connection and try again.",
    );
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
    const timer = setTimeout(() => controller.abort(), 2000);
    const response = await fetch("/api/lookups", { signal: controller.signal });
    clearTimeout(timer);
    if (response.ok) {
      API.live = true;
      const lookups = await response.json();
      if (lookups.settings) {
        bookingRules.maxActiveBookings = lookups.settings.maxActiveBookings;
        bookingRules.maxHours = lookups.settings.maxHours;
      }
      document
        .querySelectorAll(".login__demo")
        .forEach((el) => (el.hidden = true));
    }
  } catch (error) {
    /* no server: demo mode */
  }
})();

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
async function liveSignIn() {
  const { user } = await API.call("GET", "/api/auth/me");
  API.user = user;
  userEmail = user.email;
  pendingEmail = "";
  profile = profileFor(user);
  await liveRefreshSlots();
  await liveRefreshSchedule();
  goTo(user.role === "Administrator" ? "admin" : scannedRoom ? "room" : "map");
  liveShowNotices();
}

function profileFor(user) {
  if (user.role === "Administrator") {
    return { name: "Admin", initials: "AD", college: "" };
  }
  const words = user.email
    .split("@")[0]
    .split(/[._-]+/)
    .filter(Boolean);
  const last = words.length ? words[words.length - 1] : user.email;
  return {
    name:
      user.role === "Professor"
        ? "Prof. " + last.charAt(0).toUpperCase() + last.slice(1)
        : last,
    initials:
      words
        .slice(0, 2)
        .map((word) => word.charAt(0).toUpperCase())
        .join("") || "?",
    college: user.college_code || "",
  };
}

async function liveSendPin(email, error, isResend = false) {
  error.textContent = "";
  try {
    if (authMode === "reset" || (authFlow === "reset" && isResend)) {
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
      purpose: authFlow === "reset" ? "password_reset" : "registration",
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
    await API.call("POST", "/api/auth/set-password", {
      setupToken: API.setupToken,
      password,
      college_code: college,
    });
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
    createdAt: item.createdAt
      ? new Date(item.createdAt.replace(" ", "T")).getTime()
      : start,
    checkedIn: item.checkedIn,
    source: item.source,
    scheduleId: item.scheduleId || null,
    reservationId: item.reservationId || null,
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
  const signature = slots
    .map((s) => s.id + (s.checkedIn ? "!" : "") + s.owner)
    .join("|");
  if (force || signature !== slotsSignature) {
    slotsSignature = signature;
    if (!force) {
      redrawActiveScreen();
    }
  }
}

API.ready.then(() => {
  if (!API.live) {
    return;
  }
  slots = [];
  liveRefreshSlots().catch(() => {});
  setInterval(() => {
    if (!document.hidden) {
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
      course: data.course,
      year_level: data.year,
      section_name: data.section,
      date: data.date,
      time_in: data.timeIn,
      time_out: data.timeOut,
    });
    await liveRefreshSlots(true);
    rememberDetails({
      professor: data.professor,
      course: data.course,
      year: data.year,
      section: data.section,
    });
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
        reason: early ? "Ended early" : "Cancelled by the professor",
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
  showToast(
    early
      ? `Class ended early. Room ${roomLabel(slot.room)} is vacant again.`
      : `Room ${roomLabel(slot.room)} reservation cancelled. The room is available again.`,
  );
}

async function liveCheckIn(slot) {
  try {
    if (slot.reservationId) {
      await API.call(
        "POST",
        `/api/reservations/${slot.reservationId}/check-in`,
      );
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
  showToast(
    `On class. Room ${roomLabel(slot.room)} is yours until ${clockText(slot.end)}.`,
  );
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
  schedule = data.classes
    .map((c) => ({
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
      section: c.section_name,
    }))
    .filter((entry) => entry.room !== null);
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
        liveRefreshSchedule()
          .then(() => {
            if (activeScreen() === "admin" || activeScreen() === "schedule") {
              redrawActiveScreen();
            }
          })
          .catch(() => {});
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
    course: data.course,
    year: data.year,
    section: data.section,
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
        rows,
      });
    } catch (err) {
      showAdminMessage(err.message);
      return;
    }
  }
  const serverProblems = result.problems.map(
    (p) => `Row ${p.row}: ${p.problem}`,
  );
  showUploadResult(
    result.imported,
    result.imported,
    [...problems, ...serverProblems],
    [],
    result.overridden.map((label) => `Room ${label}`),
  );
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
    const result = await API.call("POST", "/api/schedule", {
      ...row,
      semester: liveSemester(dates, data.semester),
    });
    error.textContent = "";
    ["a-subject", "a-course", "a-section", "a-room", "a-in", "a-out"].forEach(
      (id) => {
        document.getElementById(id).value = "";
      },
    );
    showRoomHint();
    showUploadResult(
      1,
      1,
      [],
      [],
      result.overridden.map((label) => `Room ${label}`),
    );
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
    const data = await API.call("PUT", "/api/settings", {
      maxActiveBookings: bookings,
      maxHours: hours,
    });
    bookingRules = {
      maxActiveBookings: data.settings.maxActiveBookings,
      maxHours: data.settings.maxHours,
    };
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
