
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

// Checks one class and, if it is fine, reserves the room for every week of the semester.
// Returns { error } or { entry, created, skipped: [messages] }
function addScheduleEntry(data, semStart, semEnd) {
  const room = Number(data.room);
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
  if (isCourseRoom(room)) {
    return { error: `Room ${room} is reserved for a course` };
  }
  if (day < 0) {
    return { error: `unknown day "${data.day}"` };
  }
  if (!timeIn || !timeOut || timeOut <= timeIn) {
    return { error: "check the time in / time out" };
  }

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
      overridden.push(`Room ${room}, ${dayLabel(start)} ${formatRange(clash.start, clash.end)} (${clash.professor})`);
      clash = findConflict(room, start, end);
    }
    if (clash) {
      skipped.push(`Room ${room}, ${dayLabel(start)} ${formatRange(start, end)} is already booked`);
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
    `${formatRange(timeOn("2000-01-01", entry.timeIn), timeOn("2000-01-01", entry.timeOut))} · Room ${entry.room} · ${start} – ${end}`;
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
  updateProfile();
  document.getElementById("admin-crumb").textContent = "ACAD Building  ›  Admin  ›  Semester schedules";

  if (!document.getElementById("sem-start").value) {
    const month = new Date().getMonth();
    document.getElementById("p-semester").value = month >= 5 ? "1st Semester" : "2nd Semester";
    applySemesterDefaults();
  }
  renderProfessorList();
  renderAdminList();
  renderAdminMap();
}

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
  box.innerHTML = `<strong>${entries} class${entries === 1 ? "" : "es"} added · ${created} reservations made</strong>` +
    (issues.length
      ? `Skipped ${issues.length}:<ul>${issues.slice(0, 6).map((text) => `<li>${text}</li>`).join("")}</ul>` +
        (issues.length > 6 ? `and ${issues.length - 6} more.` : "")
      : "Every room is now reserved for the professors' schedules.") +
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

  rows.forEach((row, index) => {
    const result = addScheduleEntry({
      email: col(row, "professor_email") || (professor && professor.email),
      name: col(row, "professor_name") || (professor && professor.name),
      subject: col(row, "subject"), course: col(row, "course"),
      year: col(row, "year"), section: col(row, "section"),
      room: col(row, "room"), day: col(row, "day"),
      timeIn: col(row, "time_in"), timeOut: col(row, "time_out"),
      college: col(row, "college") || college,
      semester
    }, dates[0], dates[1]);

    if (result.error) {
      problems.push(`Row ${index + 2}: ${result.error}`);
    } else {
      entries++;
      created += result.created;
      skipped.push(...result.skipped);
      overridden.push(...result.overridden);
    }
  });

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
  const room = Number(text);

  let message = "";
  if (text && !allRooms().includes(room)) {
    message = `Room ${text} doesn't exist in the ACAD building.`;
  } else if (text && isCourseRoom(room)) {
    message = `Room ${room} is reserved for ${COURSE_ROOMS[room].course}. It can't be reserved, so this class will not be added.`;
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

  const result = addScheduleEntry({
    email: professor.email, name: professor.name, subject: read("a-subject"),
    course: read("a-course"), year: read("a-year"), section: read("a-section"),
    room: read("a-room"), day: Number(read("a-day")),
    timeIn: read("a-in"), timeOut: read("a-out"),
    college: read("p-college"),
    semester: document.getElementById("p-semester").value
  }, dates[0], dates[1]);

  if (result.error) {
    error.textContent = "Can't add this class: " + result.error + ".";
    return;
  }

  error.textContent = "";
  ["a-subject", "a-course", "a-section", "a-room", "a-in", "a-out"].forEach((id) => {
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
    "professor_email,professor_name,subject,course,year,section,room,day,time_in,time_out",
    "arcerowecker@gmail.com,Prof. Arcerowecker,Calculus II,BSIT,1st Year,A,205,Monday,08:00,09:30",
    "arcerowecker@gmail.com,Prof. Arcerowecker,Programming 1,BSIT,1st Year,A,108,Wednesday,10:00,11:30",
    "prof.cruz@university.edu,Prof. Cruz,Technical Writing,BSCpE,2nd Year,B,305,Tuesday,13:00,14:30"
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
