const ARTBOARD_WIDTH = 1440;
const ARTBOARD_HEIGHT = 900;
let artboardScale = 1;

const PHONE_WIDTH = 820;
const ADMIN_EMAILS = ["admin@acad.edu"];

function isMobile() {
  return window.innerWidth <= PHONE_WIDTH;
}

const FLOOR_ROOMS = {
  1: [101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 118],
  2: [201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219],
  3: [301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312,
      313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323, 324]
};

const TOTAL_ROOMS = Object.values(FLOOR_ROOMS).reduce((sum, rooms) => sum + rooms.length, 0);
const TOTAL_FLOORS = Object.keys(FLOOR_ROOMS).length;

function fitArtboard() {
  const stage = document.getElementById("stage");

  if (isMobile()) {
    artboardScale = 1;
    stage.style.transform = "";
    return;
  }

  const scale = Math.min(
    window.innerWidth / ARTBOARD_WIDTH,
    window.innerHeight / ARTBOARD_HEIGHT
  );
  artboardScale = scale;
  const offsetX = (window.innerWidth - ARTBOARD_WIDTH * scale) / 2;
  const offsetY = (window.innerHeight - ARTBOARD_HEIGHT * scale) / 2;

  stage.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
}

window.addEventListener("resize", fitArtboard);
fitArtboard();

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

function goTo(screenName) {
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
    resetSession();
    stopResendTimer();
    setTimeout(() => document.getElementById("email-input").focus(), 300);
  }
  if (screenName === "pin") {
    setTimeout(() => document.querySelector(".pin-box").focus(), 300);
  }
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-goto]");
  if (trigger) {
    event.preventDefault();
    goTo(trigger.dataset.goto);
  }
});
