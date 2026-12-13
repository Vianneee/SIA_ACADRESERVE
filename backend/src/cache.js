// Cache for read-heavy endpoints. Uses Redis (Memurai on Windows) when it is running;
// if Redis is missing or goes down, an in-memory cache takes over so the site keeps working.
const logger = require("./logger");

const URL = process.env.REDIS_URL || "redis://127.0.0.1:6379";
const PREFIX = "acad:";
const memory = new Map();            // key -> { value, expires }
let client = null;
let ready = false;
let warned = false;
const stats = { hits: 0, misses: 0 };

function connect() {
  if (process.env.REDIS_DISABLED === "true") return logger.info("Cache: Redis disabled in .env, using memory cache.");
  let redis;
  try { redis = require("redis"); } catch (e) { return logger.warn("Cache: the 'redis' package is not installed (run npm install). Using memory cache."); }
  client = redis.createClient({ url: URL, socket: { connectTimeout: 2000, reconnectStrategy: () => 5000 } });
  client.on("ready", () => { ready = true; warned = false; logger.info("Cache: connected to Redis at " + URL); });
  client.on("end", () => { ready = false; });
  client.on("error", (err) => {
    ready = false;
    if (!warned) { warned = true; logger.warn("Cache: Redis not reachable (" + (err.code || err.message) + "). Using memory cache until it is back."); }
  });
  client.connect().catch(() => {});
}

async function get(key) {
  try {
    if (ready) {
      const text = await client.get(PREFIX + key);
      if (text !== null) { stats.hits += 1; return JSON.parse(text); }
      stats.misses += 1; return null;
    }
  } catch (e) { /* fall through to memory */ }
  const item = memory.get(key);
  if (item && item.expires > Date.now()) { stats.hits += 1; return item.value; }
  memory.delete(key);
  stats.misses += 1;
  return null;
}

async function set(key, value, ttlSeconds) {
  memory.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
  if (memory.size > 500) memory.delete(memory.keys().next().value);
  try { if (ready) await client.set(PREFIX + key, JSON.stringify(value), { EX: ttlSeconds }); } catch (e) { /* memory copy is enough */ }
}

// Forget everything (called after any change, so people never see stale rooms or bookings).
async function flush() {
  memory.clear();
  try {
    if (ready) {
      const keys = [];
      for await (const k of client.scanIterator({ MATCH: PREFIX + "*", COUNT: 200 })) keys.push(k);
      if (keys.length) await client.del(keys);
    }
  } catch (e) { /* ignore */ }
}

// Express helper: serve from cache or run the loader once and keep the answer for ttlSeconds.
// The X-Cache header (HIT / MISS) shows which one happened.
function cached(ttlSeconds, keyFn, loader) {
  return async (req, res, next) => {
    try {
      const key = keyFn(req);
      const hit = await get(key);
      if (hit !== null) { res.setHeader("X-Cache", "HIT"); return res.json(hit); }
      const data = await loader(req);
      await set(key, data, ttlSeconds);
      res.setHeader("X-Cache", "MISS");
      res.json(data);
    } catch (err) { next(err); }
  };
}

// After a successful change (POST/PUT/PATCH/DELETE) the cache is cleared.
function flushOnWrite(req, res, next) {
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    res.on("finish", () => { if (res.statusCode < 400) flush(); });
  }
  next();
}

const info = () => ({ mode: ready ? "redis" : "memory", url: ready ? URL : null, hits: stats.hits, misses: stats.misses, memoryKeys: memory.size });

module.exports = { connect, get, set, flush, cached, flushOnWrite, info };
