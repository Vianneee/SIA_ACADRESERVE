let userEmail = "";
let currentPin = "";
let resendTimer = null;

function makePin() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function startResendTimer() {
  const button = document.getElementById("resend-pin");
  let secondsLeft = 42;

  stopResendTimer();
  button.disabled = true;
  button.textContent = "Resend PIN in 00:42";

  resendTimer = setInterval(() => {
    secondsLeft -= 1;
    if (secondsLeft > 0) {
      button.textContent = `Resend PIN in 00:${String(secondsLeft).padStart(2, "0")}`;
    } else {
      stopResendTimer();
      button.disabled = false;
      button.textContent = "Resend PIN";
    }
  }, 1000);
}

function stopResendTimer() {
  clearInterval(resendTimer);
}

function clearPinBoxes() {
  document.querySelectorAll(".pin-box").forEach((box) => {
    box.value = "";
    box.classList.remove("filled");
  });
  document.getElementById("pin-error").textContent = "";
}

/* ==========================================================
   LOG IN, REGISTER, RESET PASSWORD
   - Register (first time only): email -> one-time PIN -> choose a password.
   - Log in (every other time): email + password. No PIN.
   - Forgot password: email -> one-time PIN -> choose a new password.
   DEMO ONLY: accounts live in this browser's localStorage and no email is
   sent. The real system saves a password_hash on the server (PHP
   password_hash) and emails the PIN, see the pin columns of the users table.
   ========================================================== */
const ACCOUNTS_KEY = "acadReserveAccounts";
const PIN_LIFETIME_MINUTES = 10;
const MIN_PASSWORD_LENGTH = 8;
const MAX_FAILED_LOGINS = 5;
const LOCK_SECONDS = 30;

let authMode = "signin";   // "signin" | "register" | "reset"
let authFlow = "register"; // what the PIN screen is for: "register" | "reset"
let pendingEmail = "";     // email waiting for its PIN, not logged in yet
let pinIssuedAt = 0;
let failedLogins = 0;
let lockedUntil = 0;

function loadAccounts() {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || "{}");
  } catch (error) {
    return {};
  }
}

function saveAccounts(accounts) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch (error) {
    /* storage not available */
  }
}

function makeSalt() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// Salted SHA-256 (demo). The real system uses PHP password_hash on the server.
async function hashPassword(password, salt) {
  const text = salt + ":" + password;
  if (window.crypto && window.crypto.subtle) {
    const buffer = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 5381;
  for (const ch of text) {
    h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  }
  return "x" + h.toString(16);
}

const AUTH_TEXT = {
  signin: {
    title: "Welcome back, Professor",
    text: "Log in with your university email and password.",
    switchLabel: "New professor? Register"
  },
  register: {
    title: "Create your account",
    text: "Enter your university email and we'll send a one-time PIN to your inbox. You only need the PIN once, to register.",
    switchLabel: "Already registered? Log in"
  },
  reset: {
    title: "Reset your password",
    text: "Enter your university email and we'll send a one-time PIN to confirm it's you.",
    switchLabel: "Back to log in"
  }
};

function setAuthMode(mode) {
  authMode = mode;
  document.getElementById("screen-login").classList.toggle("login--signin", mode === "signin");
  document.getElementById("auth-title").textContent = AUTH_TEXT[mode].title;
  document.getElementById("auth-text").textContent = AUTH_TEXT[mode].text;
  document.getElementById("auth-switch").textContent = AUTH_TEXT[mode].switchLabel;
  document.getElementById("auth-forgot").hidden = mode !== "signin";
  // Reached from a room's QR code: faculty can sign in, but nobody can create an account from here.
  const fromQr = scannedRoom !== null && location.pathname !== "/prof-login" && location.hash !== "#prof-login";
  document.getElementById("auth-switch").hidden = fromQr && mode === "signin";
  document.getElementById("email-error").textContent = "";
  document.getElementById("password-input").value = "";
}

function setPinNote(reset) {
  const note = document.getElementById("pin-note");
  if (note) {
    note.textContent = reset
      ? "Enter it below to confirm it's you, then choose a new password."
      : "Enter it below to confirm your email. You only need a PIN once, to register.";
  }
}

function validEmail(email) {
  return /^\S+@\S+\.\S+$/.test(email);
}

function accountCollege(email) {
  const account = loadAccounts()[String(email || "").toLowerCase()];
  return (account && account.college) || "";
}

function signIn(email) {
  userEmail = email;
  pendingEmail = "";
  setProfileFromEmail(email);
  goTo(isAdmin(userEmail) ? "admin" : scannedRoom ? "room" : "map");
  showNoticesFor(userEmail.toLowerCase());
}

async function logIn() {
  const email = document.getElementById("email-input").value.trim();
  const password = document.getElementById("password-input").value;
  const error = document.getElementById("email-error");

  if (!validEmail(email)) {
    error.textContent = "Please enter a valid email, like prof.name@university.edu.";
    return;
  }
  if (!password) {
    error.textContent = "Please enter your password.";
    return;
  }
  if (API.live) {
    await liveLogIn(email, password, error);
    return;
  }
  if (Date.now() < lockedUntil) {
    error.textContent = `Too many tries. Please wait ${Math.ceil((lockedUntil - Date.now()) / 1000)} seconds.`;
    return;
  }

  const account = loadAccounts()[email.toLowerCase()];
  const ok = account && (await hashPassword(password, account.salt)) === account.hash;

  if (!ok) {
    failedLogins += 1;
    if (failedLogins >= MAX_FAILED_LOGINS) {
      failedLogins = 0;
      lockedUntil = Date.now() + LOCK_SECONDS * 1000;
      error.textContent = `Too many tries. Please wait ${LOCK_SECONDS} seconds.`;
    } else {
      error.textContent = "Email or password is not correct. New here? Tap Register.";
    }
    return;
  }

  failedLogins = 0;
  error.textContent = "";
  signIn(email);
}

function sendPin() {
  const email = document.getElementById("email-input").value.trim();
  const error = document.getElementById("email-error");
  const accounts = loadAccounts();

  if (!validEmail(email)) {
    error.textContent = "Please enter a valid email, like prof.name@university.edu.";
    return;
  }
  if (API.live) {
    liveSendPin(email, error);
    return;
  }
  if (authMode === "register" && accounts[email.toLowerCase()]) {
    error.textContent = "This email is already registered. Please log in.";
    return;
  }
  if (authMode === "reset" && !accounts[email.toLowerCase()]) {
    error.textContent = "No account found for this email. Please register first.";
    return;
  }

  error.textContent = "";
  authFlow = authMode;
  pendingEmail = email;
  currentPin = makePin();
  pinIssuedAt = Date.now();

  document.getElementById("pin-email").textContent = pendingEmail;
  setPinNote(authFlow === "reset");
  document.getElementById("demo-pin").textContent = currentPin;
  clearPinBoxes();
  startResendTimer();
  goTo("pin");
}

function verifyPin() {
  const entered = [...document.querySelectorAll(".pin-box")].map((box) => box.value).join("");
  const error = document.getElementById("pin-error");

  if (API.live) {
    liveVerifyPin(entered, error);
    return;
  }
  if (Date.now() - pinIssuedAt > PIN_LIFETIME_MINUTES * 60 * 1000) {
    error.textContent = "This PIN has expired. Tap Resend PIN to get a new one.";
    return;
  }
  if (entered !== currentPin) {
    error.textContent = "That PIN doesn't match. Please check the code and try again.";
    return;
  }

  error.textContent = "";
  currentPin = ""; // a PIN works only once
  openSetPassword();
}

// The PIN was accepted: show the "create your password" screen
function openSetPassword() {
  stopResendTimer();

  const reset = authFlow === "reset";
  document.getElementById("setpass-title").textContent = reset ? "Choose a new password" : "Create your password";
  document.getElementById("pw-new").value = "";
  document.getElementById("pw-confirm").value = "";
  document.getElementById("pw-error").textContent = "";
  document.getElementById("pw-college").value = reset ? accountCollege(pendingEmail) : "";
  // The college is chosen once, at registration; a password reset only changes the password.
  document.querySelector(".field--college").hidden = reset;
  document.getElementById("screen-setpass").classList.toggle("setpass--reset", reset);
  document.getElementById("setpass-text").textContent = reset
    ? "Email confirmed. Choose a new password (8+ characters)."
    : "Email confirmed. Pick your college and a password (8+ characters).";
  goTo("setpass");
}

async function savePassword() {
  const password = document.getElementById("pw-new").value;
  const confirm = document.getElementById("pw-confirm").value;
  const error = document.getElementById("pw-error");

  if (password.length < MIN_PASSWORD_LENGTH) {
    error.textContent = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    return;
  }
  if (password !== confirm) {
    error.textContent = "The two passwords don't match.";
    return;
  }

  const college = document.getElementById("pw-college").value;
  if (!college && authFlow !== "reset") {
    error.textContent = "Choose your college.";
    return;
  }

  if (API.live) {
    await liveSetPassword(password, college, error);
    return;
  }

  const accounts = loadAccounts();
  const key = pendingEmail.toLowerCase();
  const salt = makeSalt();
  accounts[key] = {
    college,
    salt,
    hash: await hashPassword(password, salt),
    createdAt: accounts[key] ? accounts[key].createdAt : Date.now(),
    updatedAt: Date.now()
  };
  saveAccounts(accounts);
  signIn(pendingEmail);
}

function resendPin() {
  if (API.live) {
    liveSendPin(pendingEmail, document.getElementById("pin-error"), true);
    return;
  }
  currentPin = makePin();
  pinIssuedAt = Date.now();
  document.getElementById("demo-pin").textContent = currentPin;
  clearPinBoxes();
  startResendTimer();
  document.querySelector(".pin-box").focus();
}

document.getElementById("login-submit").addEventListener("click", logIn);
document.getElementById("send-pin").addEventListener("click", sendPin);
document.getElementById("verify-pin").addEventListener("click", verifyPin);
document.getElementById("resend-pin").addEventListener("click", resendPin);
document.getElementById("pw-save").addEventListener("click", savePassword);

document.getElementById("auth-switch").addEventListener("click", () => {
  setAuthMode(authMode === "signin" ? "register" : "signin");
});
document.getElementById("auth-forgot").addEventListener("click", () => setAuthMode("reset"));
document.getElementById("pin-change-email").addEventListener("click", () => {
  goTo("login");
  setAuthMode(authFlow);
});

document.getElementById("email-input").addEventListener("keydown", (event) => {
  if (event.key !== "Enter") {
    return;
  }
  if (authMode === "signin") {
    document.getElementById("password-input").focus();
  } else {
    sendPin();
  }
});
document.getElementById("password-input").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    logIn();
  }
});
["pw-new", "pw-confirm"].forEach((id) => {
  document.getElementById(id).addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      savePassword();
    }
  });
});

const pinBoxes = [...document.querySelectorAll(".pin-box")];

pinBoxes.forEach((box, index) => {
  box.addEventListener("input", () => {
    box.value = box.value.replace(/\D/g, "");
    box.classList.toggle("filled", box.value !== "");
    if (box.value && pinBoxes[index + 1]) {
      pinBoxes[index + 1].focus();
    }
  });

  box.addEventListener("keydown", (event) => {
    if (event.key === "Backspace" && !box.value && pinBoxes[index - 1]) {
      pinBoxes[index - 1].focus();
    }
    if (event.key === "Enter") {
      verifyPin();
    }
  });

  box.addEventListener("paste", (event) => {
    event.preventDefault();
    const digits = (event.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
    pinBoxes.forEach((b, i) => {
      b.value = digits[i] || "";
      b.classList.toggle("filled", b.value !== "");
    });
  });
});