// Admin-only: health of the cache and the queue, the Dead Letter Queue, and test buttons for the defense.
const express = require("express");
const { requireRole } = require("../auth");
const cache = require("../cache");
const queue = require("../queue");
const logger = require("../logger");
const { wrap } = require("../util");

const router = express.Router();
router.use(requireRole("Administrator"));

router.get("/status", wrap(async (req, res) => {
  res.json({ cache: cache.info(), queue: await queue.status(), maxAttempts: queue.MAX_ATTEMPTS, uptimeSeconds: Math.round(process.uptime()) });
}));

router.get("/dlq", wrap(async (req, res) => {
  const messages = (await queue.readDead(20)).map((m) => ({ ...m, to: m.to ? logger.maskEmail(m.to) : m.to, text: undefined }));
  res.json({ messages });
}));

// Put every dead message back on the main queue.
router.post("/dlq/retry", wrap(async (req, res) => {
  const moved = await queue.retryDead();
  logger.info(`Admin ${req.user.user_id} re-queued ${moved} dead message(s).`);
  res.json({ moved });
}));

// Sends a job that is guaranteed to fail, to show retries and the dead letter queue.
router.post("/test-failure", wrap(async (req, res) => {
  const id = queue.publish({ kind: "email", to: req.user.email, subject: "ACAD Reserve: failure test", text: "This job is made to fail.", forceFail: true });
  res.json({ jobId: id, note: `It will be tried ${queue.MAX_ATTEMPTS} times, then moved to the dead letter queue.` });
}));

router.post("/cache/flush", wrap(async (req, res) => {
  await cache.flush();
  res.json({ ok: true });
}));

module.exports = router;
