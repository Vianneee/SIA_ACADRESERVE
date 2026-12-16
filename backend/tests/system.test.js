// Run with:  npm test      (no database needed: the database is replaced by a fake)
process.env.RABBITMQ_DISABLED = "true";
process.env.REDIS_DISABLED = process.env.TEST_REDIS ? "false" : "true";
process.env.REDIS_URL = process.env.TEST_REDIS || "redis://127.0.0.1:6379";
process.env.QUEUE_RETRY_MS = "10";
process.env.LOG_DIR = require("path").join(require("os").tmpdir(), "acad-test-logs");

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const express = require("express");

// A fake database, so the tests run anywhere.
let dbCalls = 0;
const dbPath = require.resolve("../src/db");
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query: async (sql) => { dbCalls += 1; return [{ room_id: 1, room_number: "101", room_label: "CE101", floor_no: 1, is_active: 1 }]; },
  dbNow: async () => ({ date: "2026-12-14", time: "09:00" })
} };

const logger = require("../src/logger");
const cache = require("../src/cache");
const queue = require("../src/queue");
const rateLimit = require("../src/rateLimit");
const { HttpError } = require("../src/util");

const listen = (app) => new Promise((r) => { const s = app.listen(0, () => r(s)); });
const url = (s, p) => `http://127.0.0.1:${s.address().port}${p}`;

test("TC-S1 data masking hides emails, phones, PINs and passwords in logs", () => {
  assert.strictEqual(logger.maskEmail("juan.dela@uep.edu.ph"), "j***.d***@u***.e***.p***");
  assert.ok(!logger.maskText("call 09171234567 now").includes("09171234567"));
  assert.ok(!logger.maskText("Your PIN is 482913.").includes("482913"));
  const out = logger.maskValue({ email: "a.b@c.com", password: "secret1", nested: { pin: "123456", note: "x@y.org" } });
  assert.strictEqual(out.password, "[hidden]");
  assert.strictEqual(out.nested.pin, "[hidden]");
  assert.ok(!JSON.stringify(out).includes("a.b@c.com") && !JSON.stringify(out).includes("x@y.org"));
});

test("TC-S2 cache stores, expires and flushes (works with or without Redis)", async () => {
  cache.connect();
  await new Promise((r) => setTimeout(r, 300));
  await cache.set("k1", { a: 1 }, 1);
  assert.deepStrictEqual(await cache.get("k1"), { a: 1 });
  await cache.flush();
  assert.strictEqual(await cache.get("k1"), null);
  await cache.set("k2", { b: 2 }, 1);
  await new Promise((r) => setTimeout(r, 1200));
  assert.strictEqual(await cache.get("k2"), null, "entry must expire after its TTL");
});

test("TC-S3 cached endpoint: MISS then HIT, and a write clears it", async () => {
  await cache.flush(); dbCalls = 0;
  const app = express();
  app.use("/api", cache.flushOnWrite);
  app.use("/api/rooms", require("../src/routes/rooms"));
  app.post("/api/rooms/dummy", (req, res) => res.json({ ok: true }));
  const s = await listen(app);
  const a = await fetch(url(s, "/api/rooms"));
  const b = await fetch(url(s, "/api/rooms"));
  assert.strictEqual(a.headers.get("x-cache"), "MISS");
  assert.strictEqual(b.headers.get("x-cache"), "HIT");
  assert.strictEqual(dbCalls, 1, "the second request must not touch the database");
  await fetch(url(s, "/api/rooms/dummy"), { method: "POST" });
  await new Promise((r) => setTimeout(r, 100));
  const c = await fetch(url(s, "/api/rooms"));
  assert.strictEqual(c.headers.get("x-cache"), "MISS", "a change must clear the cache");
  s.close();
});

test("TC-S4 cache is faster than the database (50 requests)", async () => {
  await cache.flush();
  const slowApp = express();
  slowApp.get("/x", cache.cached(30, () => "slow", async () => { await new Promise((r) => setTimeout(r, 60)); return { ok: 1 }; }));
  const s = await listen(slowApp);
  const t0 = Date.now(); await fetch(url(s, "/x")); const miss = Date.now() - t0;
  const t1 = Date.now(); for (let i = 0; i < 50; i += 1) await fetch(url(s, "/x")); const avg = (Date.now() - t1) / 50;
  console.log(`   first (MISS) ${miss} ms, average of 50 cached (HIT) ${avg.toFixed(1)} ms`);
  assert.ok(avg < miss, "cached answers must be faster");
  s.close();
});

test("TC-S5 queue: a good job is processed", async () => {
  let done = 0;
  queue.init(async () => { done += 1; }, async () => {});
  queue.publish({ kind: "email" });
  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual(done, 1);
});

test("TC-S6 queue: a failing job is retried, then moved to the dead letter queue", async () => {
  let tries = 0; const dead = [];
  queue.init(async () => { tries += 1; throw new Error("boom"); }, async (j) => dead.push(j));
  const before = (await queue.status()).dead;
  queue.publish({ kind: "email", forceFail: true });
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual(tries, queue.MAX_ATTEMPTS);
  assert.strictEqual(dead.length, 1);
  const st = await queue.status();
  assert.strictEqual(st.dead, before + 1);
  const list = await queue.readDead();
  assert.ok(list[list.length - 1]._error.includes("boom"));
});

test("TC-S7 queue: after the cause is fixed, dead messages can be retried", async () => {
  let ok = 0;
  queue.init(async () => { ok += 1; }, async () => {});
  const moved = await queue.retryDead();
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(moved >= 1);
  assert.ok(ok >= 1);
  assert.strictEqual((await queue.status()).dead, 0);
});

test("TC-S8 rate limit: requests over the limit get 429", async () => {
  const app = express();
  app.use(rateLimit({ max: 3 }));
  app.get("/", (req, res) => res.json({ ok: true }));
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.message }));
  const s = await listen(app);
  const codes = [];
  for (let i = 0; i < 5; i += 1) codes.push((await fetch(url(s, "/"))).status);
  assert.deepStrictEqual(codes, [200, 200, 200, 429, 429]);
  s.close();
});

test("TC-S9 only an administrator may open the system routes", async () => {
  const app = express();
  app.use((req, res, next) => { req.user = req.headers["x-role"] ? { role: req.headers["x-role"], email: "a@b.com", user_id: 1 } : null; next(); });
  app.use("/api/system", require("../src/routes/system"));
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.message }));
  const s = await listen(app);
  assert.strictEqual((await fetch(url(s, "/api/system/status"))).status, 401);
  assert.strictEqual((await fetch(url(s, "/api/system/status"), { headers: { "x-role": "Professor" } })).status, 403);
  assert.strictEqual((await fetch(url(s, "/api/system/status"), { headers: { "x-role": "Administrator" } })).status, 200);
  s.close();
});

test("TC-S10 email service is mocked: a failing mail server ends in the dead letter queue and the alert is marked Failed", async () => {
  // the real email service (SMTP) is replaced by a fake that always fails, so no email is ever sent
  const mailerPath = require.resolve("../src/mailer");
  const saved = require.cache[mailerPath];
  let attempts = 0;
  require.cache[mailerPath] = { id: mailerPath, filename: mailerPath, loaded: true, exports: {
    sendMailStrict: async () => { attempts += 1; throw new Error("SMTP 535 authentication failed (mocked)"); },
    sendMail: async () => "Failed"
  } };
  delete require.cache[require.resolve("../src/notify")];
  const notify = require("../src/notify");
  const failed = [];
  await queue.init(notify.handleJob, async (job) => { failed.push(job.notificationId); });
  queue.publish({ kind: "email", notificationId: 99, to: "prof@uep.edu.ph", subject: "Test", text: "Hello" });
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual(attempts, 3, "the queue retries 3 times");
  assert.deepStrictEqual(failed, [99], "after the last try the job is dead-lettered");
  assert.strictEqual((await queue.status()).dead, 1);
  require.cache[mailerPath] = saved;
  delete require.cache[require.resolve("../src/notify")];
});

test.after(() => setTimeout(() => process.exit(0), 100));
