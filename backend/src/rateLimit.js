// Rate limiting (per IP, sliding window kept in memory): stops one client from flooding the API.
const { HttpError } = require("./util");

function rateLimit({ windowMs = 60 * 1000, max = 100, message = "Too many requests. Please slow down and try again in a minute." } = {}) {
  const hits = new Map();
  setInterval(() => {                       // forget old clients
    const cutoff = Date.now() - windowMs;
    for (const [ip, list] of hits) {
      while (list.length && list[0] <= cutoff) list.shift();
      if (!list.length) hits.delete(ip);
    }
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    const list = hits.get(req.ip) || [];
    while (list.length && list[0] <= now - windowMs) list.shift();
    list.push(now);
    hits.set(req.ip, list);
    res.setHeader("X-RateLimit-Limit", max);
    res.setHeader("X-RateLimit-Remaining", Math.max(0, max - list.length));
    if (list.length > max) {
      res.setHeader("Retry-After", Math.ceil(windowMs / 1000));
      return next(new HttpError(429, message));
    }
    next();
  };
}

module.exports = rateLimit;
