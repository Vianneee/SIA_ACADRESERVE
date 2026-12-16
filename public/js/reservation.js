function topbarHtml(crumbId) {
  return `
    <header class="topbar">
      <div class="logo logo--dark">
        <span class="logo__icon"></span>
        <span class="logo__text">ACAD Reserve</span>
      </div>
      <p id="${crumbId}" class="topbar__crumb"></p>
      <div class="topbar__actions">
        <button class="help-btn qr-btn" data-scan type="button" aria-label="Scan a room QR code" title="Scan a room QR code">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v3M14 20h3M20 20h1"/></svg>
        </button>
        <button class="help-btn" data-help type="button" aria-label="How to use ACAD Reserve" title="How to use">?</button>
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
  let svg = `<svg width="520" height="760" viewBox="0 0 520 760">`;

  svg += ringMarkup(floor, centerX, centerY, 240, 158, 199, (room, path, labelX, labelY) => {
    const state = roomState(room, chosenRoom, viewTime());
    return `
      <g class="room room--${state}${isCourseRoom(room) ? " room--restricted" : ""}" data-room="${room}" tabindex="0" role="button" aria-label="Room ${roomLabel(room)}, ${state}">
        <title>${roomTitle(room)}</title>
        <path d="${path}"/>
        ${roomSvgText(room, labelX, labelY)}
      </g>`;
  });

  svg += `</svg>`;
  return svg;
}

// Already holding this room? A new time or another room is always a NEW reservation, so say so.
// The database keeps a subject's name and code in separate columns, so the form asks for them separately.
function joinSubject(name, code) {
  return name && code ? `${name} · ${code}` : name;
}

function splitSubject(text) {
  const [name, code] = String(text || "").split("·").map((t) => t.trim());
  return [name || "", code || ""];
}

function updateReserveTitles(room) {
  const holdsRoom = slots.some((s) => s.room === room && isMine(s) && s.end > Date.now());
  document.getElementById("save-reservation").textContent = holdsRoom ? "Add another reservation" : "Save reservation";
  document.getElementById("form-title").textContent = holdsRoom
    ? `Add another reservation · Room ${roomLabel(room)}`
    : `Reserve Room ${roomLabel(room)}`;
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
    `ACAD Building  ›  Floor ${floor}  ›  Room ${roomLabel(room)}`;
  document.getElementById("mini-title").textContent = `Floor ${floor}`;
  document.getElementById("mini-room").textContent = roomLabel(room);
  document.getElementById("mini-map").innerHTML = buildMiniMapSvg(floor, room);
  document.getElementById("form-title").textContent = `Reserve Room ${roomLabel(room)}`;
  document.getElementById("form-sub").textContent = `Floor ${floor} · ACAD Building · ${today}`;
  document.getElementById("notice-room").textContent = `Room ${roomLabel(room)}`;

  updateReserveTitles(room);

  initCourseCombo();
  initSubjectCombo("f-subject", "subject-list", "f-subject-code", "f-course");
  ["f-subject", "f-subject-code", "f-course", "f-section", "f-time-in", "f-time-out"].forEach((id) => {
    document.getElementById(id).value = "";
  });
  document.getElementById("f-year").value = "";
  document.getElementById("f-date").value = dateKey(viewTime());
  document.getElementById("f-date").min = dateKey(Date.now());
  document.getElementById("reserve-error").textContent = "";
  wantedTimeIn = "";
  if (viewAt !== null) {
    const d = new Date(viewAt);
    wantedTimeIn = hhmmOfMinutes(Math.floor((d.getHours() * 60 + d.getMinutes()) / SLOT_MINUTES) * SLOT_MINUTES);
  }
  prefillReserveForm(room);
  showBookedTimes();
}

/* ==========================================================
   AUTO-FILL OF THE RESERVATION FORM
   1. The professor's name and last-used course, year and section come back
      by themselves (they are remembered for each email).
   2. If the professor already has a class in this room (for example from the
      coordinator's schedule file), the subject, course, year and section are filled in too.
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

// ---- Course field: type it, or pick from the list. Typing searches the list, also with small typos. ----
const COURSE_FLAT = COURSE_OPTIONS.flatMap(([college, names]) => names.map((name) => ({ name, college })));

function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

// How well a course name matches what was typed (0 = not at all). Handles words, initials (bsit) and typos.
function courseScore(course, query) {
  const name = course.name.toLowerCase();
  const words = name.split(/[^a-z0-9]+/).filter(Boolean);
  const rest = words.slice(1).map((w) => w[0]).join("");
  const initials = [words.map((w) => w[0]).join(""), words[0] + rest, rest];
  if (name === query) return 200;
  if ((query.length >= 3 || words.some((w) => w.startsWith(query))) && name.includes(query)) return 150 - name.indexOf(query);
  const squeezed = query.replace(/\s+/g, "");
  if (squeezed.length >= 2 && initials.some((i) => i.startsWith(squeezed))) return 120;
  const tokens = query.split(/\s+/).filter(Boolean);
  let total = 0;
  for (const token of tokens) {
    if (words.some((w) => w.startsWith(token))) { total += 40; continue; }
    const close = words.some((w) => token.length >= 3 && editDistance(token, w.slice(0, token.length + 1)) <= Math.floor(token.length / 4) + 1);
    if (!close) return 0;
    total += 20;
  }
  return total;
}

function initCourseCombo() {
  const input = document.getElementById("f-course");
  const list = document.getElementById("course-list");
  if (!input || input.dataset.ready) return;
  input.dataset.ready = "1";
  let shown = [];
  let active = -1;

  function render() {
    const query = input.value.trim().toLowerCase();
    shown = query
      ? COURSE_FLAT.map((c) => ({ c, s: courseScore(c, query) })).filter((x) => x.s > 0).sort((x, y) => y.s - x.s).map((x) => x.c)
      : COURSE_FLAT;
    if (query) {
      // when something matches well, leave out the loose "looks similar" results
      const best = shown.length ? Math.max(...shown.map((c) => courseScore(c, query))) : 0;
      shown = shown.filter((c) => best < 40 || courseScore(c, query) >= 40).slice(0, 8);
    }
    active = -1;
    let html = "";
    let lastCollege = "";
    shown.forEach((course, i) => {
      if (!query && course.college !== lastCollege) {
        lastCollege = course.college;
        html += `<li class="combo__group">${course.college}</li>`;
      }
      html += `<li class="combo__item" data-i="${i}">${course.name}${query ? `<small>${course.college}</small>` : ""}</li>`;
    });
    if (query && !shown.length) html = `<li class="combo__note">No match. "${input.value.trim()}" will be used as you typed it.</li>`;
    list.innerHTML = html;
    list.hidden = false;
  }

  function choose(i) {
    input.value = shown[i].name;
    list.hidden = true;
  }

  function highlight() {
    list.querySelectorAll(".combo__item").forEach((el) => el.classList.toggle("combo__item--active", Number(el.dataset.i) === active));
    const el = list.querySelector(".combo__item--active");
    if (el) el.scrollIntoView({ block: "nearest" });
  }

  input.addEventListener("focus", render);
  input.addEventListener("input", render);
  input.addEventListener("blur", () => { list.hidden = true; });
  input.addEventListener("keydown", (e) => {
    if (list.hidden && (e.key === "ArrowDown")) render();
    if (e.key === "ArrowDown") { active = Math.min(active + 1, shown.length - 1); highlight(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { active = Math.max(active - 1, 0); highlight(); e.preventDefault(); }
    else if (e.key === "Enter" && active >= 0) { choose(active); e.preventDefault(); }
    else if (e.key === "Escape") { list.hidden = true; }
  });
  list.addEventListener("mousedown", (e) => {
    const item = e.target.closest(".combo__item");
    if (item) choose(Number(item.dataset.i));
    e.preventDefault();
  });
}

// ---- Subject field: same idea as the course field. Picking a subject also fills in its code. ----
const SUBJECT_FLAT = SUBJECT_OPTIONS.flatMap(([group, items]) => items.map(([name, code]) => ({ name, code, college: group })));

// Subjects of the course already typed come first (BSIT shows IT and GE subjects, an engineering course its own)
function subjectGroupRank(group, courseText) {
  const c = String(courseText || "").toLowerCase();
  if (!c) return 0;
  const hit = (words) => words.some((w) => c.includes(w));
  if (hit(["information technology", "bsit"])) return /Information Technology|General/.test(group) ? 0 : 1;
  if (hit(["civil"])) return /Civil|common/.test(group) ? 0 : 1;
  if (hit(["electrical"])) return /Electrical|common/.test(group) ? 0 : 1;
  if (hit(["mechanical"])) return /Mechanical|common/.test(group) ? 0 : 1;
  if (hit(["agricultur"])) return /Agricultural|common/.test(group) ? 0 : 1;
  return 0;
}

function initSubjectCombo(inputId, listId, codeId, courseId) {
  const input = document.getElementById(inputId);
  const list = document.getElementById(listId);
  const codeBox = document.getElementById(codeId);
  if (!input || !list || input.dataset.ready) return;
  input.dataset.ready = "1";
  let shown = [];
  let active = -1;

  function render() {
    const query = input.value.trim().toLowerCase();
    const courseText = document.getElementById(courseId) ? document.getElementById(courseId).value : "";
    const rank = (s) => subjectGroupRank(s.college, courseText);
    if (query) {
      shown = SUBJECT_FLAT.map((s) => ({ s, sc: courseScore(s, query) })).filter((x) => x.sc > 0)
        .sort((a, b) => rank(a.s) - rank(b.s) || b.sc - a.sc).map((x) => x.s);
      const best = shown.length ? Math.max(...SUBJECT_FLAT.map((s) => courseScore(s, query))) : 0;
      shown = shown.filter((s) => best < 40 || courseScore(s, query) >= 40).slice(0, 8);
    } else {
      shown = SUBJECT_FLAT.slice().sort((a, b) => rank(a) - rank(b));
    }
    active = -1;
    let html = "";
    let lastGroup = "";
    shown.forEach((s, i) => {
      if (!query && s.college !== lastGroup) {
        lastGroup = s.college;
        html += `<li class="combo__group">${s.college}</li>`;
      }
      html += `<li class="combo__item" data-i="${i}">${s.name}<small>${s.code}</small></li>`;
    });
    if (query && !shown.length) html = `<li class="combo__note">Not in the list. "${input.value.trim()}" will be used as you typed it. Enter its code on the right.</li>`;
    list.innerHTML = html;
    list.hidden = false;
  }

  function choose(i) {
    input.value = shown[i].name;
    if (codeBox) codeBox.value = shown[i].code;
    list.hidden = true;
  }

  function highlight() {
    list.querySelectorAll(".combo__item").forEach((el) => el.classList.toggle("combo__item--active", Number(el.dataset.i) === active));
    const el = list.querySelector(".combo__item--active");
    if (el) el.scrollIntoView({ block: "nearest" });
  }

  input.addEventListener("focus", render);
  input.addEventListener("input", render);
  input.addEventListener("blur", () => {
    list.hidden = true;
    // typed a subject from the list in full and left the code empty: fill the code in
    const exact = SUBJECT_FLAT.find((s) => s.name.toLowerCase() === input.value.trim().toLowerCase());
    if (exact && codeBox && !codeBox.value.trim()) codeBox.value = exact.code;
  });
  input.addEventListener("keydown", (e) => {
    if (list.hidden && e.key === "ArrowDown") render();
    if (e.key === "ArrowDown") { active = Math.min(active + 1, shown.length - 1); highlight(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { active = Math.max(active - 1, 0); highlight(); e.preventDefault(); }
    else if (e.key === "Enter" && active >= 0) { choose(active); e.preventDefault(); }
    else if (e.key === "Escape") { list.hidden = true; }
  });
  list.addEventListener("mousedown", (e) => {
    const item = e.target.closest(".combo__item");
    if (item) choose(Number(item.dataset.i));
    e.preventDefault();
  });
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

  if (own) {
    const [ownName, ownCode] = splitSubject(own.subject);
    fillIfEmpty("f-subject", ownName);
    fillIfEmpty("f-subject-code", ownCode);
    fillIfEmpty("f-course", own.course);
    fillIfEmpty("f-year", own.year);
    fillIfEmpty("f-section", sectionLetter(own.section));
  } else {
    fillIfEmpty("f-course", saved.course);
    fillIfEmpty("f-year", saved.year);
    fillIfEmpty("f-section", sectionLetter(saved.section));
  }
}

function timeOn(dateText, timeText) {
  return new Date(dateText + "T" + timeText + ":00").getTime();
}

/* ==========================================================
   TIME IN / TIME OUT IN 30-MINUTE SLOTS
   Classes are not all the same length (1 hour, 1.5 hours, 3 hours...), so
   the professor picks any start and any end in 30-minute steps. Slots that
   are taken, planned by the admin schedule, or already past cannot be
   picked, and the time out list stops at the next taken slot.
   ========================================================== */
let wantedTimeIn = ""; // "HH:MM" to pre-select when the form opens at a chosen time

function hhmmOfMinutes(total) {
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}

function minutesOfHhmm(text) {
  const [h, m] = text.split(":").map(Number);
  return h * 60 + m;
}

function clockLabel(hhmmText) {
  const t = formatClock(timeOn("2000-01-01", hhmmText));
  return `${t.text} ${t.period}`;
}

// Is the 30-minute slot that starts at this time taken or past?
function slotTaken(minutes, room, dateText) {
  const start = timeOn(dateText, hhmmOfMinutes(minutes));
  const end = start + SLOT_MINUTES * MINUTE;
  return end <= Date.now() || Boolean(room && (findConflict(room, start, end) || plannedClass(room, start, end)));
}

function fillSelect(select, options, chosen, placeholder) {
  select.innerHTML = `<option value="">${placeholder}</option>` +
    options.map((value) => `<option value="${value}">${clockLabel(value)}</option>`).join("");
  select.value = options.includes(chosen) ? chosen : "";
}

function renderTimeSelects() {
  const dateText = document.getElementById("f-date").value;
  const inSelect = document.getElementById("f-time-in");
  const outSelect = document.getElementById("f-time-out");

  if (!dateText) {
    fillSelect(inSelect, [], "", "Pick a date first");
    fillSelect(outSelect, [], "", "Pick a date first");
    return;
  }

  const first = DAY_START_HOUR * 60;
  const last = DAY_END_HOUR * 60;
  const starts = [];
  for (let m = first; m < last; m += SLOT_MINUTES) {
    if (!slotTaken(m, selectedRoom, dateText)) {
      starts.push(hhmmOfMinutes(m));
    }
  }

  const chosenIn = inSelect.value || wantedTimeIn;
  wantedTimeIn = "";
  fillSelect(inSelect, starts, chosenIn, "Select time in");

  // time out: every 30 minutes after the start, until the next taken slot or the end of the day
  const ends = [];
  if (inSelect.value) {
    for (let m = minutesOfHhmm(inSelect.value) + SLOT_MINUTES; m <= last; m += SLOT_MINUTES) {
      ends.push(hhmmOfMinutes(m));
      if (m < last && slotTaken(m, selectedRoom, dateText)) {
        break;
      }
    }
  }
  fillSelect(outSelect, ends, outSelect.value, inSelect.value ? "Select time out" : "Pick time in first");
}

// The free time of the chosen room on the chosen day, as ranges
function freeRangesText(dateText) {
  if (!selectedRoom || !dateText) {
    return "";
  }
  const ranges = [];
  let from = null;
  for (let m = DAY_START_HOUR * 60; m <= DAY_END_HOUR * 60; m += SLOT_MINUTES) {
    const free = m < DAY_END_HOUR * 60 && !slotTaken(m, selectedRoom, dateText);
    if (free && from === null) {
      from = m;
    }
    if (!free && from !== null) {
      ranges.push(`${clockLabel(hhmmOfMinutes(from))} – ${clockLabel(hhmmOfMinutes(m))}`);
      from = null;
    }
  }
  return ranges.length ? ranges.join("  ·  ") : "";
}

function showBookedTimes() {
  const line = document.getElementById("booked-times");
  const dateText = document.getElementById("f-date").value;
  const booked = selectedRoom && dateText
    ? slotsOn(selectedRoom, dateText).map((s) => formatRange(s.start, s.end))
    : [];

  renderTimeSelects();

  line.hidden = booked.length === 0;
  line.textContent = booked.length
    ? `Already booked on this day: ${booked.join("  ·  ")}. Free: ${freeRangesText(dateText) || "nothing left"}.`
    : "";
}

document.getElementById("f-time-in").addEventListener("change", renderTimeSelects);

function saveReservation() {
  const room = selectedRoom;
  const error = document.getElementById("reserve-error");
  const read = (id) => document.getElementById(id).value.trim();

  // the reservation is always made under the logged-in account, so there is no name to type
  const professor = API.live && API.user ? API.user.full_name : profile.name;
  const subjectName = read("f-subject");
  const subjectCode = read("f-subject-code").toUpperCase();
  const subject = joinSubject(subjectName, subjectCode);
  const course = read("f-course");
  const year = read("f-year");
  const section = sectionLetter(read("f-section"));
  const date = read("f-date");
  const timeIn = read("f-time-in");
  const timeOut = read("f-time-out");

  if (!subjectName || !subjectCode || !course || !year || !section || !date) {
    error.textContent = "Please fill in every field before saving.";
    return;
  }
  if (!timeIn || !timeOut) {
    error.textContent = "Please choose a time in and a time out.";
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
  const allowed = roomAllows(room);
  if (!allowed.ok) {
    error.textContent = allowed.message;
    return;
  }

  const own = slots.find((s) => isMine(s) && s.end > start && s.start < end);
  if (own) {
    error.textContent =
      `You already have Room ${roomLabel(own.room)} ${formatRange(own.start, own.end)}. ` +
      "You can't be in two rooms at the same time. Cancel that one first, or choose another time.";
    return;
  }

  const clash = findConflict(room, start, end);
  if (clash) {
    error.textContent =
      `Room ${roomLabel(room)} is already booked ${formatRange(clash.start, clash.end)}. ` +
      `Choose a different time, for example from ${clockText(clash.end)} onward.`;
    return;
  }

  const planned = plannedClass(room, start, end);
  if (planned) {
    error.textContent =
      `Room ${roomLabel(room)} is planned for ${planned.professor} (${planned.subject}) every ${DAY_NAMES[planned.day]}, ` +
      `${formatRange(timeOn(date, planned.timeIn), timeOn(date, planned.timeOut))}. Choose a different time.`;
    return;
  }

  const hours = (end - start) / (60 * MINUTE);
  if (hours > bookingRules.maxHours) {
    error.textContent =
      `One reservation can be at most ${bookingRules.maxHours} hour${bookingRules.maxHours === 1 ? "" : "s"}. ` +
      "Reserve each class on its own.";
    return;
  }

  const myHandMade = ownSlots().filter((s) => s.source === "manual");
  if (myHandMade.length >= bookingRules.maxActiveBookings) {
    error.textContent =
      `You can hold at most ${bookingRules.maxActiveBookings} reservations at once. ` +
      "Cancel one, or wait until one ends.";
    return;
  }

  // A class cannot be extended: no booking that starts right when your running class ends
  const running = ownSlots().find((s) => s.room === room && s.start <= Date.now() && Date.now() < s.end);
  if (running && start <= running.end) {
    error.textContent =
      `Your class in Room ${roomLabel(room)} is still running until ${clockText(running.end)}. ` +
      "A class can't be extended. Book the next class after it ends.";
    return;
  }

  if (API.live) {
    liveReserve({ room, professor, subject, subjectName, subjectCode, course, year, section, date, timeIn, timeOut }, error);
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
    `ACAD Building  ›  Floor ${floor}  ›  Room ${roomLabel(room)}  ›  Confirmed`;
  document.getElementById("ticket-title").textContent = `Room ${roomLabel(room)} is yours`;
  document.getElementById("ticket-release").textContent = clockText(r.end);
  document.getElementById("ticket-release-text").textContent =
    `Tap "On class" from ${CHECK_IN_GRACE_MINUTES} minutes before until ${CHECK_IN_LATE_MINUTES} minutes after your start time, or Room ${roomLabel(room)} is released. It reopens automatically at your time out.`;
  document.getElementById("ticket-barcode").innerHTML =
    buildBarcodeHtml([3, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 2, 1, 3, 2]);

  document.getElementById("t-professor").textContent = r.professor;
  document.getElementById("t-subject").textContent = r.subject;
  document.getElementById("t-course").textContent = r.course;
  document.getElementById("t-year").textContent = r.year;
  document.getElementById("t-section").textContent = sectionLabel(r.section);
  document.getElementById("t-in").textContent = clockText(r.start);
  document.getElementById("t-out").textContent = clockText(r.end);
  document.getElementById("t-room").textContent = `${roomLabel(room)} · Floor ${floor}`;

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

function cancelSlot(slot, early = false) {
  if (API.live) {
    liveCancel(slot, early);
    return;
  }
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
  showToast(early
    ? `Class ended early. Room ${roomLabel(slot.room)} is vacant again.`
    : `Room ${roomLabel(slot.room)} reservation cancelled. The room is available again.`);
}

// A professor can finish early and give the room back. Nobody can make a class longer.
function openEndEarlyModal(slotId) {
  const slot = slots.find((s) => s.id === slotId);

  if (!slot || !isMine(slot)) {
    return;
  }

  openConfirm(
    `End your class in Room ${roomLabel(slot.room)} now?`,
    `The room becomes vacant right away, so other professors can reserve it for the rest of the time ` +
      `(until ${clockText(slot.end)}). This can't be undone.`,
    "Yes, end class",
    () => cancelSlot(slot, true)
  );
}

function openCancelModal(slotId) {
  const slot = slots.find((s) => s.id === slotId);

  if (!slot || !isMine(slot)) {
    return;
  }

  openConfirm(
    `Cancel Room ${roomLabel(slot.room)}?`,
    `Your reservation (${dayLabel(slot.start)}, ${formatRange(slot.start, slot.end)}) will be removed and ` +
      `other professors will be able to reserve Room ${roomLabel(slot.room)} for that time.`,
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

  const endButton = event.target.closest("[data-end-slot]");
  if (endButton) {
    openEndEarlyModal(endButton.dataset.endSlot);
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
  if (API.live) {
    liveCheckIn(slot);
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
  showToast(`On class. Room ${roomLabel(slot.room)} is yours until ${clockText(slot.end)}.`);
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


/* ---------- help panel (the ? button) ---------- */
function setHelp(open) {
  document.getElementById("help-modal").hidden = !open;
  if (open) {
    document.getElementById("help-close").focus();
  }
}

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-help]")) {
    setHelp(true);
  } else if (event.target.id === "help-close" || event.target.id === "help-modal") {
    setHelp(false);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.getElementById("help-modal").hidden) {
    setHelp(false);
  }
});