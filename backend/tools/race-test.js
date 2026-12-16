// Double-booking test: several people book the SAME room at the SAME time, all at once.
// Exactly one booking must be saved; the others must be refused. Needs the server and the demo accounts (npm run seed-demo).
//   npm run test:race
const base = process.argv[2] || "http://localhost:3000";

async function login(email) {
  const res = await fetch(base + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "demo12345" }) });
  if (!res.ok) throw new Error("Login failed for " + email);
  return res.headers.get("set-cookie").split(";")[0];
}

(async () => {
  const cookies = [await login("prof.cruz@uep.edu.ph"), await login("prof.reyes@uep.edu.ph")];
  const date = new Date(Date.now() + 8 * 3600e3 + 2 * 864e5).toISOString().slice(0, 10);
  const body = (n) => JSON.stringify({ room: "303", date, time_in: "10:00", time_out: "11:00", subject_name: "Race " + n, subject_code: "RC" + n, course: "BSIT", year_level: 2, section_name: "A" });
  const attempts = [0, 1, 2, 3].map((n) =>
    fetch(base + "/api/reservations", { method: "POST", headers: { "content-type": "application/json", cookie: cookies[n % 2] }, body: body(n) }).then((r) => r.status));
  const codes = await Promise.all(attempts);
  const saved = codes.filter((c) => c === 201).length;
  console.log("Status codes:", codes.join(", "));
  console.log(saved === 1 ? "PASS: exactly one booking was saved, the others were refused." : `FAIL: ${saved} bookings were saved.`);
  process.exit(saved === 1 ? 0 : 1);
})();
