const ARTBOARD_WIDTH = 1440;
const ARTBOARD_HEIGHT = 900;
let artboardScale = 1;

const PHONE_WIDTH = 820;
const ADMIN_EMAILS = ["admin@acad.edu"];

function isMobile() {
  return window.innerWidth <= PHONE_WIDTH;
}

const FLOOR_ROOMS = {
  1: [101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118],
  /* 2210 = CNAHS 210 and 2211-2214 = CAC 211-214. They share their numbers with College of Medicine
     rooms 210-214, so every room has its own id and a label (see roomLabel in state.js). */
  2: [201, 202, 203, 204, 205, 206, 207, 208, 209, 2210, 2211, 2212, 2213, 2214,
      210, 213, 214, 215, 216, 217, 218, 219],
  3: [301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312,
      313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323, 324]
};

const TOTAL_ROOMS = Object.values(FLOOR_ROOMS).reduce((sum, rooms) => sum + rooms.length, 0);
const TOTAL_FLOORS = Object.keys(FLOOR_ROOMS).length;

// The size of the area the page can really use (the browser's own bars and the taskbar are not part of it).
function viewportSize() {
  const vv = window.visualViewport;
  const width = Math.round((vv && vv.width) || document.documentElement.clientWidth || window.innerWidth);
  const height = Math.round((vv && vv.height) || document.documentElement.clientHeight || window.innerHeight);
  return { width, height };
}

function fitArtboard() {
  const stage = document.getElementById("stage");

  if (isMobile()) {
    artboardScale = 1;
    stage.style.transform = "";
    stage.style.width = "";
    document.documentElement.style.overflowY = "";
    document.body.style.overflowY = "";
    return;
  }

  const view = viewportSize();
  const scale = Math.min(view.width / ARTBOARD_WIDTH, view.height / ARTBOARD_HEIGHT);
  artboardScale = scale;
  const scrolls = false;
  document.documentElement.style.overflowY = "hidden";
  document.body.style.overflowY = "hidden";

  const stageWidth = Math.min(Math.max(ARTBOARD_WIDTH, view.width / scale), ARTBOARD_WIDTH * 1.6);
  stage.style.width = `${stageWidth}px`;
  stage.style.setProperty("--dx", `${(stageWidth - ARTBOARD_WIDTH) / 2}px`);
  stage.style.setProperty("--dx2", `${stageWidth - ARTBOARD_WIDTH}px`);

  const offsetX = (view.width - stageWidth * scale) / 2;
  const offsetY = scrolls ? 0 : (view.height - ARTBOARD_HEIGHT * scale) / 2;

  stage.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
}

// Fit again whenever the window changes. Full screen and zoom change the size a moment late,
// so the page also fits again shortly after each change.
function refitSoon() {
  fitArtboard();
  setTimeout(fitArtboard, 150);
  setTimeout(fitArtboard, 600);
}

window.addEventListener("resize", refitSoon);
window.addEventListener("orientationchange", refitSoon);
document.addEventListener("fullscreenchange", refitSoon);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", refitSoon);
}
if (window.ResizeObserver) {
  new ResizeObserver(fitArtboard).observe(document.documentElement);
}
window.addEventListener("load", refitSoon);
fitArtboard();

// Shift + D shows the window size and scale, in case the page ever looks cropped.
window.addEventListener("keydown", (event) => {
  if (event.shiftKey && event.key === "D") {
    const view = viewportSize();
    let box = document.getElementById("fit-debug");
    if (!box) {
      box = document.createElement("div");
      box.id = "fit-debug";
      box.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:99999;background:#000;color:#fff;font:12px monospace;padding:6px 8px;border-radius:6px";
      document.body.appendChild(box);
    }
    box.textContent = `window ${view.width} x ${view.height}, screen ${screen.width} x ${screen.height}, ratio ${window.devicePixelRatio}, scale ${artboardScale.toFixed(2)}`;
  }
});

const ROOMS_PER_RING = 29;
const SEGMENT_GAP = 0.03;

function ringSegmentPath(cx, cy, outerR, innerR, index, count = ROOMS_PER_RING) {
  const step = (2 * Math.PI) / count;
  const start = -Math.PI / 2 + index * step + SEGMENT_GAP / 2;
  const end = -Math.PI / 2 + (index + 1) * step - SEGMENT_GAP / 2;

  const point = (radius, angle) => [
    (cx + radius * Math.cos(angle)).toFixed(1),
    (cy + radius * Math.sin(angle)).toFixed(1)
  ];

  const [x1, y1] = point(outerR, start);
  const [x2, y2] = point(outerR, end);
  const [x3, y3] = point(innerR, end);
  const [x4, y4] = point(innerR, start);

  return `M${x1} ${y1} A${outerR} ${outerR} 0 0 1 ${x2} ${y2} ` +
         `L${x3} ${y3} A${innerR} ${innerR} 0 0 0 ${x4} ${y4} Z`;
}

/* ---------- floor layout (from the ACAD floor plan) ----------
   Every floor has 6 stairs in the same places, so the floors line up: a "Stairs" block at the top, another at
   the bottom, and four round staircases on the inner edge of the ring. A staircase has no room slot of its own.
   The ring is cut into 6 groups by the stairs. A number is a classroom; { space } is a part of the building that
   is not a classroom (comfort rooms, labs, offices, gates). `units` is how much room it takes next to a classroom.
   Rooms 2210 and 2211-2214 are CNAHS 210 and CAC 211-214 (they share numbers with College of Medicine rooms). */
const CR = { space: "Comfort Room", short: "CR", units: 1.1 };

const FLOOR_LAYOUT = {
  1: [
    [105, 104, 103, 102, 101],
    [CR, { space: "UEP Printing Press", short: "Printing", units: 0.7 }],
    [{ space: "Stock Room", short: "Stock", units: 1.3 }, 118, 117, 116, 115, { space: "Entrance", gate: true, units: 1.4 }],
    [114, 113, 112, 111, 110],
    [CR, { space: "COM Library", short: "Library", units: 0.8 }, { space: "Gym", units: 1.4 }],
    [109, 108, 107, 106, { space: "Locked Entrance", gate: true, units: 1.4 }]
  ],
  2: [
    [205, 204, 203, 202, 201, CR],
    [219, 218, 217],
    [216, 215, 214, 213, { space: "Faculty Room", short: "Faculty", units: 1.1 }, { space: "Dean's Office", short: "Dean", units: 1.1 }],
    [210, 2214, 2213, 2212, 2211],
    [CR, { space: "ICT Lab 1", short: "ICT 1", units: 1.1 }, { space: "ICT Lab 2", short: "ICT 2", units: 1.1 }],
    [2210, 209, 208, 207, 206]
  ],
  3: [
    [305, 304, 303, 302, 301, CR],
    [324, 323, 322],
    [321, 320, 319, 318, 317, 316],
    [315, 314, 313, 312, 311],
    [CR, { space: "Storage Room", short: "Storage", units: 2.4 }],
    [310, 309, 308, 307, 306]
  ]
};

/* Where the stairs are, in degrees clockwise from the right-hand side (3 o'clock). The top and bottom stairs are
   blocks on the ring; the four others are round staircases on the inner edge. */
const STAIR_BLOCK_DEGREES = 11;
const STAIRS = { top: 279, round1: 345, round2: 26, bottom: 100, round3: 160, round4: 200 };

function degrees(value) {
  return (value * Math.PI) / 180;
}

function arcPath(cx, cy, outerR, innerR, start, end) {
  const point = (radius, angle) => [
    (cx + radius * Math.cos(angle)).toFixed(1),
    (cy + radius * Math.sin(angle)).toFixed(1)
  ];
  const large = end - start > Math.PI ? 1 : 0;
  const [x1, y1] = point(outerR, start);
  const [x2, y2] = point(outerR, end);
  const [x3, y3] = point(innerR, end);
  const [x4, y4] = point(innerR, start);
  return `M${x1} ${y1} A${outerR} ${outerR} 0 ${large} 1 ${x2} ${y2} ` +
         `L${x3} ${y3} A${innerR} ${innerR} 0 ${large} 0 ${x4} ${y4} Z`;
}

// The angles (in degrees) where each of the six groups of a floor starts and ends, going clockwise from the top stairs.
function groupArcs() {
  const half = STAIR_BLOCK_DEGREES / 2;
  return [
    [STAIRS.top + half, STAIRS.round1],
    [STAIRS.round1, STAIRS.round2 + 360],
    [STAIRS.round2 + 360, STAIRS.bottom - half + 360],
    [STAIRS.bottom + half + 360, STAIRS.round3 + 360],
    [STAIRS.round3 + 360, STAIRS.round4 + 360],
    [STAIRS.round4 + 360, STAIRS.top - half + 360]
  ];
}

function unitsOf(item) {
  return typeof item === "object" ? item.units : 1;
}

// Every piece of the ring of one floor, with its start and end angle in radians.
function ringPieces(floor) {
  const arcs = groupArcs();
  const half = STAIR_BLOCK_DEGREES / 2;
  const pieces = [];

  FLOOR_LAYOUT[floor].forEach((group, index) => {
    const [start, end] = arcs[index];
    const total = group.reduce((sum, item) => sum + unitsOf(item), 0);
    let angle = start;
    group.forEach((item) => {
      const sweep = ((end - start) * unitsOf(item)) / total;
      pieces.push({ item, start: degrees(angle), end: degrees(angle + sweep) });
      angle += sweep;
    });
  });
  pieces.push({ item: "stair", start: degrees(STAIRS.top - half), end: degrees(STAIRS.top + half) });
  pieces.push({ item: "stair", start: degrees(STAIRS.bottom - half), end: degrees(STAIRS.bottom + half) });
  return pieces;
}

// Draws the whole ring of a floor. roomMarkup(room, path, labelX, labelY) draws one classroom.
// Long gate names ("Locked Entrance") are split over two lines so they fit the block.
function spaceLabel(item, x, y) {
  const label = item.short || item.space;
  if (!item.gate || !label.includes(" ")) return label;
  const [a, ...rest] = label.split(" ");
  return `<tspan x="${x}" dy="-0.5em">${a}</tspan><tspan x="${x}" dy="1.1em">${rest.join(" ")}</tspan>`;
}

function ringMarkup(floor, cx, cy, outerR, innerR, labelR, roomMarkup) {
  let svg = "";

  ringPieces(floor).forEach(({ item, start, end }) => {
    const mid = (start + end) / 2;
    const x = (cx + labelR * Math.cos(mid)).toFixed(1);
    const y = (cy + labelR * Math.sin(mid)).toFixed(1);
    const path = arcPath(cx, cy, outerR, innerR, start + SEGMENT_GAP / 2, end - SEGMENT_GAP / 2);

    if (item === "stair") {
      svg += `<g class="stair"><path d="${path}"/><text x="${x}" y="${y}">Stairs</text><title>Stairs</title></g>`;
    } else if (typeof item === "object") {
      svg += `<g class="space${item.gate ? " space--gate" : ""}"><path d="${path}"/><text x="${x}" y="${y}">${spaceLabel(item, x, y)}</text><title>${item.space}</title></g>`;
    } else {
      svg += roomMarkup(item, path, x, y, { cx, cy, outerR, innerR, start, end });
    }
  });

  // the four round staircases sit on the inner edge of the ring, between two rooms
  const radius = (outerR - innerR) * 0.29;
  [STAIRS.round1, STAIRS.round2, STAIRS.round3, STAIRS.round4].forEach((angle) => {
    const px = (cx + innerR * Math.cos(degrees(angle))).toFixed(1);
    const py = (cy + innerR * Math.sin(degrees(angle))).toFixed(1);
    svg += `<g class="stair-tower"><circle cx="${px}" cy="${py}" r="${radius.toFixed(1)}"/><circle cx="${px}" cy="${py}" r="${(radius * 0.68).toFixed(1)}"/><title>Stairs</title></g>`;
  });
  return svg;
}

const WELCOME_RINGS = [
  { outer: 340, inner: 272, colors: ["#2F6FE0", "#3B7BEA"], opacity: 1,    yellow: [4, 17, 24] },
  { outer: 256, inner: 188, colors: ["#6E9AF0", "#8DB1F5"], opacity: 1,    yellow: [9, 21] },
  { outer: 172, inner: 104, colors: ["#FFFFFF"],            opacity: 0.92, yellow: [2, 14, 26] }
];

function drawWelcomeRings() {
  const size = 720;
  const center = size / 2;
  let svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">`;

  WELCOME_RINGS.forEach((ring) => {
    for (let i = 0; i < ROOMS_PER_RING; i++) {
      const isYellow = ring.yellow.includes(i);
      const color = isYellow ? "#FFC93C" : ring.colors[i % ring.colors.length];
      const opacity = isYellow ? 1 : ring.opacity;
      const path = ringSegmentPath(center, center, ring.outer, ring.inner, i);
      svg += `<path d="${path}" fill="${color}" fill-opacity="${opacity}"/>`;
    }
  });

  svg += `<circle cx="${center}" cy="${center}" r="84" fill="#0A2250"/>`;
  svg += `<text x="${center}" y="${center + 4}" text-anchor="middle"
            font-family="Inter, sans-serif" font-size="30" font-weight="800"
            letter-spacing="1.8" fill="#FFC93C">ACAD</text>`;
  svg += `<text x="${center}" y="${center + 24}" text-anchor="middle"
            font-family="Inter, sans-serif" font-size="10" font-weight="600"
            letter-spacing="3" fill="#9FB8E6">BUILDING</text>`;
  svg += `</svg>`;

  document.getElementById("welcome-rings").innerHTML = svg;
}

drawWelcomeRings();

const LOGIN_LEFT_HTML = `
  <div class="login__glow"></div>
  <div class="login__rings">__RINGS__</div>
  <div class="logo">
    <span class="logo__icon"></span>
    <span class="logo__text">ACAD Reserve</span>
  </div>
  <h2 class="login__title">Your next class,<br>already on the manifest.</h2>
  <p class="login__sub">Faculty access only</p>
`;

const LOGIN_STUB_HTML = `
  <div class="stub__brand"><strong>ACAD</strong><span>FLOORS 1 – 3</span></div>
  <div class="stub__block stub__block--gate"><small>GATE</small><strong>FACULTY</strong></div>
  <div class="stub__block stub__block--rooms"><small>TOTAL ROOMS</small><strong>__TOTAL__</strong></div>
  <div class="stub__barcode">__BARS__</div>
`;

const LOGIN_RINGS = [
  { outer: 420, inner: 340, colors: ["#2F6FE0", "#3B7BEA"], opacity: 1,   yellow: [3, 15] },
  { outer: 320, inner: 240, colors: ["#6E9AF0", "#8DB1F5"], opacity: 1,   yellow: [8, 22] },
  { outer: 220, inner: 140, colors: ["#FFFFFF"],            opacity: 0.9, yellow: [] }
];

function buildLoginRingsSvg() {
  const size = 880;
  const center = size / 2;
  let svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">`;

  LOGIN_RINGS.forEach((ring) => {
    for (let i = 0; i < ROOMS_PER_RING; i++) {
      const isYellow = ring.yellow.includes(i);
      const color = isYellow ? "#FFC93C" : ring.colors[i % ring.colors.length];
      const opacity = isYellow ? 1 : ring.opacity;
      const path = ringSegmentPath(center, center, ring.outer, ring.inner, i);
      svg += `<path d="${path}" fill="${color}" fill-opacity="${opacity}"/>`;
    }
  });

  svg += `<circle cx="${center}" cy="${center}" r="110" fill="#0A2250"/></svg>`;
  return svg;
}

function buildBarcodeHtml(widths = [3, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 2, 1]) {
  let x = 0;
  let html = "";

  widths.forEach((width) => {
    html += `<span class="stub__bar" style="left:${Math.round(x)}px; width:${width}px"></span>`;
    x += width + 2.5;
  });
  return html;
}

function fillSharedLoginParts() {
  document.querySelectorAll('[data-include="login-left"]').forEach((el) => {
    el.innerHTML = LOGIN_LEFT_HTML.replace("__RINGS__", buildLoginRingsSvg());
  });
  document.querySelectorAll('[data-include="login-stub"]').forEach((el) => {
    el.innerHTML = LOGIN_STUB_HTML.replace("__BARS__", buildBarcodeHtml()).replace("__TOTAL__", TOTAL_ROOMS);
  });
}

fillSharedLoginParts();

function showScreen(screenName) {
  currentScreen = screenName;
  if (screenName !== "map") {
    guestMode = false;
    // leaving the student view: drop the shareable #rooms link so a reload doesn't bring it back
    if (location.hash === "#rooms") history.replaceState(history.state, "", location.pathname + location.search);
  }
  // remember the screen, so a reload brings the visitor back here (this tab only)
  try {
    sessionStorage.setItem("acadScreen", guestMode ? "guest" : screenName);
  } catch (error) {
    /* storage not available: a reload simply starts at the welcome screen */
  }
  window.scrollTo(0, 0);
  document.querySelectorAll(".screen").forEach((screen) => {
    screen.classList.toggle("active", screen.id === `screen-${screenName}`);
  });

  if (screenName === "map") {
    renderSeatMap();
  }
  if (screenName === "reserve") {
    renderReserve();
  }
  if (screenName === "admin") {
    renderAdmin();
  }
  if (screenName === "room") {
    renderRoomPage();
  }
  if (screenName === "schedule") {
    renderSchedule();
  }
  if (screenName === "done") {
    renderConfirmed();
  }
  if (screenName === "login") {
    if (API.live && (API.user || API.pendingUser)) {
      API.logout();
      API.pendingUser = null;
      const resume = document.getElementById("welcome-continue");
      if (resume) resume.hidden = true;
    }
    userEmail = "";
    pendingEmail = "";
    setAuthMode("signin");
    resetSession();
    stopResendTimer();
    setTimeout(() => document.getElementById("email-input").focus(), 300);
  }
  if (screenName === "pin") {
    setTimeout(() => document.querySelector(".pin-box").focus(), 300);
  }
  if (screenName === "setpass") {
    setTimeout(() => document.getElementById("pw-new").focus(), 300);
  }
}

/* ----------------------------------------------------------
   Browser Back / Forward. The whole app is one page, so every screen change is also written to
   the browser history. Back then returns to the previous screen instead of leaving the site.
   - after logging in, Back never returns to the login screens (login replaces its own entry)
   - after logging out, Back cannot reach the logged-in screens
   - "Back to ..." links use the browser's Back, so the history does not pile up
   ---------------------------------------------------------- */
let currentScreen = "";
let navStack = [];
let navIndex = 0;
let skipPop = false;
const LOGIN_ONLY_SCREENS = ["map", "reserve", "admin", "schedule", "done"];
const LOGGED_OUT_SCREENS = ["welcome", "login", "pin", "setpass"];

function goTo(screenName) {
  if (screenName === currentScreen) {
    showScreen(screenName);
    return;
  }

  const wasLoggedOut = LOGGED_OUT_SCREENS.includes(currentScreen);
  const nowLoggedIn = LOGIN_ONLY_SCREENS.includes(screenName);

  if (navStack[navIndex - 1] === screenName && screenName !== "done") {
    // going back to where we came from: use the browser's Back so the history stays short
    skipPop = true;
    navIndex -= 1;
    showScreen(screenName);
    history.back();
    return;
  }

  const replace = (wasLoggedOut && nowLoggedIn && !guestMode) || screenName === "done";
  if (replace) {
    navStack[navIndex] = screenName;
  } else {
    navStack = navStack.slice(0, navIndex + 1).concat(screenName);
    navIndex += 1;
  }
  history[replace ? "replaceState" : "pushState"]({ i: navIndex, screen: screenName }, "");
  showScreen(screenName);
}

window.addEventListener("popstate", (event) => {
  if (skipPop) {
    skipPop = false;
    return;
  }
  const state = event.state;
  if (!state || !state.screen) return;

  let target = state.screen;
  navIndex = state.i;
  const loggedIn = Boolean(userEmail);

  if (loggedIn && LOGGED_OUT_SCREENS.includes(target) && target !== "login") {
    // logged in: Back must not return to the welcome / PIN screens, so stay where we are
    navIndex = Math.min(navIndex + 1, navStack.length - 1);
    history.go(1);
    return;
  }
  if (!loggedIn && !guestMode && LOGIN_ONLY_SCREENS.includes(target)) target = "welcome";
  if (target === "reserve" && !selectedRoom) target = "map";
  if (target !== state.screen) {
    navStack[navIndex] = target;
    history.replaceState({ i: navIndex, screen: target }, "");
  }
  showScreen(target);
});

(function startHistory() {
  const first = document.querySelector(".screen.active");
  currentScreen = first ? first.id.replace("screen-", "") : "welcome";
  navStack = [currentScreen];
  navIndex = 0;
  history.replaceState({ i: 0, screen: currentScreen }, "");
})();

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-goto]");
  if (trigger) {
    event.preventDefault();
    goTo(trigger.dataset.goto);
  }
});


/* ----------------------------------------------------------
   Student view: the seat map without signing in (read only, no professor names)
   ---------------------------------------------------------- */
function enterGuest() {
  guestMode = true;
  userEmail = "";
  profile = { name: "", initials: "", college: "" };
  resetSession();
  goTo("map");
}

window.addEventListener("load", () => {
  const button = document.getElementById("welcome-guest");
  if (button) button.addEventListener("click", enterGuest);

  let saved = "";
  try {
    saved = sessionStorage.getItem("acadScreen") || "";
  } catch (error) {
    /* storage not available */
  }
  // The faculty login has its own address that only faculty know; students never see a link to it.
  // On that address the welcome page offers "Get started" (faculty sign in) instead of the student button.
  if (currentScreen === "welcome" && (location.pathname === "/prof-login" || location.hash === "#prof-login")) {
    const start = document.getElementById("welcome-start");
    if (start) {
      start.hidden = false;
      start.addEventListener("click", () => goTo("login"));
      if (button) button.hidden = true;
    } else {
      goTo("login");
    }
    return;
  }
  if (currentScreen === "welcome" && (location.hash === "#rooms" || saved === "guest")) {
    try {
      seatFloor = Number(sessionStorage.getItem("acadFloor")) || 1;
    } catch (error) {
      /* storage not available */
    }
    guestMode = true;
    userEmail = "";
    profile = { name: "", initials: "", college: "" };
    goTo("map");
  }
});