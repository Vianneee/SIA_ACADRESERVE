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

// One day or a pattern -> list of day numbers (0 = Sunday).
// "Monday" -> [1], "MW" -> [1, 3], "TTh" -> [2, 4], "MWF" -> [1, 3, 5], "Mon/Wed" -> [1, 3]
function parseDays(text) {
  const raw = String(text).trim();
  if (!raw) {
    return [];
  }

  const single = parseDay(raw);
  if (single >= 0) {
    return [single];
  }

  const words = raw.split(/[\s,\/&+]+/).filter(Boolean);
  if (words.length > 1) {
    const days = words.map(parseDay);
    return days.every((d) => d >= 0) ? [...new Set(days)] : [];
  }

  // letter codes: M, T, W, Th, F, S (Saturday), Su
  const codes = [["th", 4], ["su", 0], ["sa", 6], ["m", 1], ["t", 2], ["w", 3], ["f", 5], ["s", 6]];
  const days = [];
  let rest = raw.toLowerCase();
  while (rest) {
    const hit = codes.find(([code]) => rest.startsWith(code));
    if (!hit) {
      return [];
    }
    days.push(hit[1]);
    rest = rest.slice(hit[0].length);
  }
  return [...new Set(days)];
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

// "205" is room 205. Rooms whose number repeats are written with their college: "CAC 211", "CNAHS 210", "CM 211".
function parseRoom(text) {
  const raw = String(text || "").trim();
  const match = /^([A-Za-z]+)[\s-]*(\d{3})$/.exec(raw);
  if (match) {
    const wanted = (match[1] + " " + match[2]).toLowerCase();
    const found = allRooms().find((room) => roomLabel(room).toLowerCase() === wanted);
    if (found) return found;
  }
  return Number(raw);
}

// Checks one class and, if it is fine, reserves the room for every week of the semester.
// Returns { error } or { entry, created, skipped: [messages] }
// Checks one class entered by the admin. Returns { error } or the cleaned-up values.
function checkEntry(data) {
  const room = parseRoom(data.room);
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
  if (isCourseRoom(room) && COURSE_ROOMS[room].locked) {
    return { error: `Room ${roomLabel(room)} is locked and can't be scheduled` };
  }
  if (day < 0) {
    return { error: `unknown day "${data.day}"` };
  }
  if (!timeIn || !timeOut || timeOut <= timeIn) {
    return { error: "check the time in / time out" };
  }
  return { room, day, timeIn, timeOut, email };
}

function addScheduleEntry(data, semStart, semEnd) {
  const check = checkEntry(data);
  if (check.error) {
    return check;
  }
  const { room, day, timeIn, timeOut, email } = check;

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
      overridden.push(`Room ${roomLabel(room)}, ${dayLabel(start)} ${formatRange(clash.start, clash.end)} (${clash.professor})`);
      clash = findConflict(room, start, end);
    }
    if (clash) {
      skipped.push(`Room ${roomLabel(room)}, ${dayLabel(start)} ${formatRange(start, end)} is already booked`);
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
  if (API.live) {
    liveRemoveEntry(schedule.find((entry) => entry.id === entryId));
    return;
  }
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
    `${formatRange(timeOn("2000-01-01", entry.timeIn), timeOn("2000-01-01", entry.timeOut))} · Room ${roomLabel(entry.room)} · ${start} – ${end}`;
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
  initSubjectCombo("a-subject", "a-subject-list", "a-subject-code", "a-course");
  updateProfile();
  document.getElementById("admin-crumb").textContent = "ACAD Building  ›  Admin  ›  Semester schedules";

  if (!document.getElementById("sem-start").value) {
    const month = new Date().getMonth();
    document.getElementById("p-semester").value = month >= 5 ? "1st Semester" : "2nd Semester";
    applySemesterDefaults();
  }
  fillRulesForm();
  renderProfessorList();
  renderAdminList();
  renderAdminMap();
}

function fillRulesForm() {
  document.getElementById("rule-max-bookings").value = bookingRules.maxActiveBookings;
  document.getElementById("rule-max-hours").value = bookingRules.maxHours;
}

document.getElementById("save-rules").addEventListener("click", () => {
  const bookings = Number(document.getElementById("rule-max-bookings").value);
  const hours = Number(document.getElementById("rule-max-hours").value);

  if (!Number.isInteger(bookings) || bookings < 1 || bookings > 20 || !(hours >= 0.5 && hours <= 12)) {
    showToast("Use 1 to 20 reservations, and 0.5 to 12 hours.");
    return;
  }
  if (API.live) {
    liveSaveRules(bookings, hours);
    return;
  }
  bookingRules = { maxActiveBookings: bookings, maxHours: hours };
  saveRules();
  showToast("Booking rules saved.");
});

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
  box.innerHTML = `<strong>${entries} class${entries === 1 ? "" : "es"} added to the weekly schedule</strong>` +
    (issues.length
      ? `Skipped ${issues.length}:<ul>${issues.slice(0, 6).map((text) => `<li>${text}</li>`).join("")}</ul>` +
        (issues.length > 6 ? `and ${issues.length - 6} more.` : "")
      : "Each room is now held for these classes every week of the semester.") +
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
  const liveRows = [];

  rows.forEach((row, index) => {
    // time can be two columns (time_in, time_out) or one column like "7:00AM-10:00AM"
    let timeIn = col(row, "time_in");
    let timeOut = col(row, "time_out");
    const range = col(row, "time") || col(row, "schedule");
    if (!timeIn && range) {
      [timeIn, timeOut] = range.split(/\s*(?:-|–|—|\bto\b)\s*/i);
    }

    // one row can hold several days, like MW or TTh
    const dayText = col(row, "day") || col(row, "days");
    const days = parseDays(dayText);

    (days.length ? days : [dayText]).forEach((day) => {
      const data = {
        email: col(row, "professor_email") || (professor && professor.email),
        name: col(row, "professor_name") || (professor && professor.name),
        subject: col(row, "subject_code") ? joinSubject(col(row, "subject"), col(row, "subject_code").toUpperCase()) : col(row, "subject"),
        subjectCode: col(row, "subject_code").toUpperCase(), course: col(row, "course"),
        year: col(row, "year"), section: col(row, "section"),
        room: col(row, "room"), day,
        timeIn, timeOut,
        college: col(row, "college") || college,
        semester
      };

      if (API.live) {
        const check = checkEntry(data);
        if (check.error) {
          problems.push(`Row ${index + 2}: ${check.error}`);
        } else {
          liveRows.push(liveRowFrom(data, check, index + 2));
        }
        return;
      }

      const result = addScheduleEntry(data, dates[0], dates[1]);

      if (result.error) {
        problems.push(`Row ${index + 2}: ${result.error}`);
      } else {
        entries++;
        created += result.created;
        skipped.push(...result.skipped);
        overridden.push(...result.overridden);
      }
    });
  });

  if (API.live) {
    await liveUploadRows(liveRows, problems, dates, semester, file.name);
    document.getElementById("schedule-file").value = "";
    previewFile();
    return;
  }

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
  const room = parseRoom(text);

  let message = "";
  if (text && !allRooms().includes(room)) {
    message = `Room ${text} doesn't exist in the ACAD building.`;
  } else if (text && isCourseRoom(room)) {
    message = COURSE_ROOMS[room].locked
      ? `Room ${roomLabel(room)} is locked, so this class will not be added.`
      : `Room ${roomLabel(room)} belongs to ${COURSE_ROOMS[room].course}. The admin can still schedule a class there.`;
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

  if (!read("a-subject") || !read("a-subject-code")) {
    error.textContent = "Enter both the subject name and the subject code.";
    return;
  }

  const data = {
    email: professor.email, name: professor.name, subject: joinSubject(read("a-subject"), read("a-subject-code").toUpperCase()), subjectCode: read("a-subject-code").toUpperCase(),
    course: read("a-course"), year: read("a-year"), section: sectionLetter(read("a-section")),
    room: read("a-room"), day: Number(read("a-day")),
    timeIn: read("a-in"), timeOut: read("a-out"),
    college: read("p-college"),
    semester: document.getElementById("p-semester").value
  };

  if (API.live) {
    liveAddOne(data, dates, error);
    return;
  }

  const result = addScheduleEntry(data, dates[0], dates[1]);

  if (result.error) {
    error.textContent = "Can't add this class: " + result.error + ".";
    return;
  }

  error.textContent = "";
  ["a-subject", "a-subject-code", "a-course", "a-section", "a-room", "a-in", "a-out"].forEach((id) => {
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
    "professor_email,professor_name,subject,subject_code,course,year,section,room,day,time_in,time_out",
    "arcerowecker@gmail.com,Prof. Arcerowecker,Introduction to Computing,IT 101,BSIT,1st Year,A,205,Monday,08:00,09:30",
    "arcerowecker@gmail.com,Prof. Arcerowecker,Fundamentals of Programming (Computer Programming 1),IT 102,BSIT,1st Year,A,108,Wednesday,10:00,11:30",
    "arcerowecker@gmail.com,Prof. Arcerowecker,Networking 2,IT 111,BSIT,3rd Year,B,205,MW,2:00PM,3:00PM",
    "prof.cruz@university.edu,Prof. Cruz,Web Systems and Technologies,IT 112,BSIT,3rd Year,A,306,TTh,1:00PM,2:30PM",
    "prof.cruz@university.edu,Prof. Cruz,Purposive Communication,GE 5,BSIT,2nd Year,B,305,Tuesday,13:00,14:30"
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