// Background jobs (emails). Uses RabbitMQ when it is running, with a Dead Letter Queue (DLQ):
//   publish -> acad.notifications -> worker. A failing job is retried, and after MAX_ATTEMPTS it is
//   rejected, and RabbitMQ routes it to the dead-letter exchange -> acad.notifications.dlq for the admin to look at.
// If RabbitMQ is missing or goes down, the same logic runs in memory so the site keeps working.
const crypto = require("crypto");
const logger = require("./logger");

const URL = process.env.RABBITMQ_URL || "amqp://127.0.0.1:5672";
const QUEUE = "acad.notifications";
const DLX = "acad.dlx";
const DLQ = "acad.notifications.dlq";
const MAX_ATTEMPTS = Number(process.env.QUEUE_MAX_ATTEMPTS) || 3;
const RETRY_MS = Number(process.env.QUEUE_RETRY_MS) || 1500;

let handler = async () => {};
let onDead = async () => {};
let conn = null;
let channel = null;
let amqpReady = false;
let reconnectTimer = null;
const mem = { pending: [], dead: [], busy: false };      // used while RabbitMQ is not available
const stats = { published: 0, processed: 0, retried: 0, deadTotal: 0 };
const lastError = new Map();                              // jobId -> why it failed (for the DLQ list)

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- the one place that decides: retry or give up ----------
async function runJob(job) {
  const attempts = (job._attempts || 0) + 1;
  try {
    await handler(job);
    stats.processed += 1;
    lastError.delete(job._id);
    return "done";
  } catch (err) {
    lastError.set(job._id, err.message);
    logger.warn(`Queue: job ${job._id} failed (attempt ${attempts}/${MAX_ATTEMPTS}): ${err.message}`);
    if (attempts < MAX_ATTEMPTS) { stats.retried += 1; return { retry: { ...job, _attempts: attempts } }; }
    stats.deadTotal += 1;
    Promise.resolve(onDead(job)).catch(() => {});
    return "dead";
  }
}

// ---------- memory mode ----------
async function drainMemory() {
  if (mem.busy) return;
  mem.busy = true;
  while (mem.pending.length) {
    const job = mem.pending.shift();
    const result = await runJob(job);
    if (result === "dead") {
      mem.dead.push({ ...job, _error: lastError.get(job._id), _failedAt: new Date().toISOString() });
      logger.error(`Queue: job ${job._id} moved to the dead letter queue.`);
    } else if (result.retry) {
      await delay(RETRY_MS * result.retry._attempts);
      mem.pending.push(result.retry);
    }
  }
  mem.busy = false;
}

// ---------- RabbitMQ mode ----------
async function connectRabbit() {
  let amqp;
  try { amqp = require("amqplib"); } catch (e) { return logger.warn("Queue: the 'amqplib' package is not installed (run npm install). Using memory queue."); }
  try {
    conn = await amqp.connect(URL, { timeout: 3000 });
    conn.on("error", () => {});
    conn.on("close", () => {
      amqpReady = false; channel = null; conn = null;
      logger.warn("Queue: RabbitMQ connection closed. Using memory queue; trying again soon.");
      scheduleReconnect();
    });
    channel = await conn.createChannel();
    await channel.assertExchange(DLX, "direct", { durable: true });
    await channel.assertQueue(DLQ, { durable: true });
    await channel.bindQueue(DLQ, DLX, "dead");
    await channel.assertQueue(QUEUE, { durable: true, arguments: { "x-dead-letter-exchange": DLX, "x-dead-letter-routing-key": "dead" } });
    channel.prefetch(1);
    await channel.consume(QUEUE, onMessage);
    amqpReady = true;
    logger.info("Queue: connected to RabbitMQ at " + URL.replace(/\/\/.*@/, "//***@"));
    // anything that piled up in memory goes to the broker now
    const waiting = mem.pending.splice(0);
    waiting.forEach((j) => publishRabbit(j));
  } catch (err) {
    amqpReady = false;
    try { if (conn) conn.close(); } catch (e) { /* ignore */ }
    conn = null; channel = null;
    logger.warn("Queue: RabbitMQ not reachable (" + (err.code || err.message) + "). Using memory queue.");
    scheduleReconnect();
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => { reconnectTimer = null; connectRabbit(); }, 10000);
  reconnectTimer.unref();
}

async function onMessage(msg) {
  if (!msg) return;
  let job;
  try { job = JSON.parse(msg.content.toString()); } catch (e) { return channel.nack(msg, false, false); }   // unreadable -> straight to DLQ
  const result = await runJob(job);
  if (result === "done") return channel.ack(msg);
  if (result === "dead") return channel.nack(msg, false, false);                                           // -> dead letter exchange
  channel.ack(msg);
  setTimeout(() => publishRabbit(result.retry), RETRY_MS * result.retry._attempts);
}

function publishRabbit(job) {
  try {
    channel.sendToQueue(QUEUE, Buffer.from(JSON.stringify(job)), { persistent: true, contentType: "application/json" });
    return true;
  } catch (e) { mem.pending.push(job); drainMemory(); return false; }
}

// ---------- public API ----------
function init(jobHandler, deadHandler) {
  handler = jobHandler;
  if (deadHandler) onDead = deadHandler;
  if (process.env.RABBITMQ_DISABLED === "true") return logger.info("Queue: RabbitMQ disabled in .env, using memory queue.");
  connectRabbit();
}

function publish(job) {
  const full = { _id: crypto.randomUUID(), _attempts: 0, _queuedAt: new Date().toISOString(), ...job };
  stats.published += 1;
  if (amqpReady) publishRabbit(full);
  else { mem.pending.push(full); setImmediate(drainMemory); }
  return full._id;
}

async function readDead(limit = 20) {
  if (!amqpReady) return mem.dead.slice(0, limit);
  const out = [];
  const taken = [];
  for (let i = 0; i < limit; i += 1) {
    const msg = await channel.get(DLQ, { noAck: false });
    if (!msg) break;
    taken.push(msg);
    let job = {};
    try { job = JSON.parse(msg.content.toString()); } catch (e) { job = { _raw: "unreadable" }; }
    out.push({ ...job, _error: lastError.get(job._id) || "failed after " + MAX_ATTEMPTS + " attempts", _failedAt: (msg.properties.headers["x-death"] || [{}])[0].time ? new Date(msg.properties.headers["x-death"][0].time.value * 1000).toISOString() : null });
  }
  taken.forEach((m) => channel.nack(m, false, true));        // look only: put them back
  return out;
}

// Admin fixed the cause: send every dead message back to the main queue for another try.
async function retryDead() {
  let moved = 0;
  if (!amqpReady) {
    const list = mem.dead.splice(0);
    list.forEach((j) => { const { _error, _failedAt, forceFail, ...job } = j; mem.pending.push({ ...job, _attempts: 0 }); moved += 1; });
    setImmediate(drainMemory);
    return moved;
  }
  for (;;) {
    const msg = await channel.get(DLQ, { noAck: false });
    if (!msg) break;
    let job;
    try { job = JSON.parse(msg.content.toString()); job._attempts = 0; delete job.forceFail; } catch (e) { channel.ack(msg); continue; }
    publishRabbit(job);
    channel.ack(msg);
    moved += 1;
  }
  return moved;
}

async function status() {
  if (!amqpReady) return { mode: "memory", pending: mem.pending.length, dead: mem.dead.length, ...stats };
  try {
    const main = await channel.checkQueue(QUEUE);
    const dead = await channel.checkQueue(DLQ);
    return { mode: "rabbitmq", pending: main.messageCount, dead: dead.messageCount, ...stats };
  } catch (e) { return { mode: "rabbitmq", pending: 0, dead: 0, ...stats }; }
}

module.exports = { init, publish, readDead, retryDead, status, MAX_ATTEMPTS };
