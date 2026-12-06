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

function sendPin() {
  const input = document.getElementById("email-input");
  const error = document.getElementById("email-error");
  const email = input.value.trim();

  if (!/^\S+@\S+\.\S+$/.test(email)) {
    error.textContent = "Please enter a valid email, like prof.name@university.edu.";
    return;
  }

  error.textContent = "";
  userEmail = email;
  setProfileFromEmail(email);
  currentPin = makePin();

  document.getElementById("pin-email").textContent = userEmail;
  document.getElementById("demo-pin").textContent = currentPin;
  clearPinBoxes();
  startResendTimer();
  goTo("pin");
}

function verifyPin() {
  const entered = [...document.querySelectorAll(".pin-box")].map((box) => box.value).join("");
  const error = document.getElementById("pin-error");

  if (entered !== currentPin) {
    error.textContent = "That PIN doesn't match. Please check the code and try again.";
    return;
  }

  error.textContent = "";
  goTo(isAdmin(userEmail) ? "admin" : scannedRoom ? "room" : "map");
  showNoticesFor(userEmail.toLowerCase());
}

function resendPin() {
  currentPin = makePin();
  document.getElementById("demo-pin").textContent = currentPin;
  clearPinBoxes();
  startResendTimer();
  document.querySelector(".pin-box").focus();
}

document.getElementById("send-pin").addEventListener("click", sendPin);
document.getElementById("verify-pin").addEventListener("click", verifyPin);
document.getElementById("resend-pin").addEventListener("click", resendPin);

document.getElementById("email-input").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    sendPin();
  }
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
