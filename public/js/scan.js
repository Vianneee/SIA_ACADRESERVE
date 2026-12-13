/* ---------- QR scanner (the QR button in the top bar) ----------
   Opens the phone camera inside the page, reads a room's door QR code and opens that room's page.
   Browsers allow the camera only on https:// pages (or localhost). */
let scanStream = null;
let scanTimer = null;
let scanDetector = null;
let scanBusy = false;

const JSQR_URL = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";

function scanNote(text, isError) {
  const note = document.getElementById("scan-note");
  note.textContent = text;
  note.classList.toggle("scan__note--error", Boolean(isError));
}

// A room's QR code holds an address such as https://site/?room=205. Typed text such as "205" or "CAC 211" also works.
function roomFromScan(text) {
  const raw = String(text || "").trim();
  let value = raw;
  try {
    const found = new URL(raw).searchParams.get("room");
    if (found) {
      value = found;
    }
  } catch (err) {
    /* not an address: use the text as it is */
  }
  const number = Number(value);
  if (allRooms().includes(number)) {
    return number;
  }
  const label = value.toUpperCase().replace(/\s+/g, " ").trim();
  return allRooms().find((room) => roomLabel(room).toUpperCase() === label) || null;
}

function openScannedRoom(text) {
  const room = roomFromScan(text);
  if (room === null) {
    scanNote("That is not an ACAD Reserve room code. Try again.", true);
    return false;
  }
  stopScan();
  document.getElementById("scan-modal").hidden = true;
  scannedRoom = room;
  roomDays = 7;
  goTo("room");
  return true;
}

function loadJsQr() {
  return new Promise((resolve, reject) => {
    if (window.jsQR) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = JSQR_URL;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

async function scanFrame() {
  const video = document.getElementById("scan-video");
  if (scanBusy || !scanStream || video.readyState < 2) {
    return;
  }
  scanBusy = true;
  try {
    let text = "";
    if (scanDetector) {
      const codes = await scanDetector.detect(video);
      text = codes.length ? codes[0].rawValue : "";
    } else if (window.jsQR) {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      const code = window.jsQR(image.data, image.width, image.height);
      text = code ? code.data : "";
    }
    if (text) {
      openScannedRoom(text);
    }
  } catch (err) {
    /* a frame that cannot be read is skipped */
  }
  scanBusy = false;
}

async function startScan() {
  scanNote("Point the camera at the QR code on the room's door.");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    scanNote("The camera needs a secure (https) page. Type the room below instead.", true);
    return;
  }
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    const video = document.getElementById("scan-video");
    video.srcObject = scanStream;
    await video.play();
    if ("BarcodeDetector" in window) {
      scanDetector = new window.BarcodeDetector({ formats: ["qr_code"] });
    } else {
      await loadJsQr();
    }
    scanTimer = setInterval(scanFrame, 250);
  } catch (err) {
    stopScan();
    scanNote("The camera could not be opened. Allow camera access, or type the room below.", true);
  }
}

function stopScan() {
  clearInterval(scanTimer);
  scanTimer = null;
  if (scanStream) {
    scanStream.getTracks().forEach((track) => track.stop());
    scanStream = null;
  }
  document.getElementById("scan-video").srcObject = null;
}

function setScan(open) {
  document.getElementById("scan-modal").hidden = !open;
  if (open) {
    document.getElementById("scan-room").value = "";
    startScan();
  } else {
    stopScan();
  }
}

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-scan]")) {
    setScan(true);
  } else if (event.target.id === "scan-close" || event.target.id === "scan-modal") {
    setScan(false);
  } else if (event.target.id === "scan-go") {
    openScannedRoom(document.getElementById("scan-room").value);
  }
});

document.getElementById("scan-room").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    openScannedRoom(event.target.value);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.getElementById("scan-modal").hidden) {
    setScan(false);
  }
});