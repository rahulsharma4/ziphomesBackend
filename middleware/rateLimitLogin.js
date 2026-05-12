/**
 * Limit POST /login to 5 attempts per rolling 60 seconds per client IP.
 * In-memory store — sufficient for single-instance deployment.
 */
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;

/** @type {Map<string, number[]>} */
const requestTimestampsByIp = new Map();

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    const first = String(forwarded).split(",")[0].trim();
    if (first) return first;
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function rateLimitLogin(req, res, next) {
  const ip = getClientIp(req);
  const now = Date.now();

  let stamps = requestTimestampsByIp.get(ip);
  if (!stamps) {
    stamps = [];
    requestTimestampsByIp.set(ip, stamps);
  }

  while (stamps.length > 0 && now - stamps[0] > WINDOW_MS) {
    stamps.shift();
  }

  if (stamps.length >= MAX_ATTEMPTS) {
    return res.status(429).json({
      success: false,
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: "too many login attempts from this address, try again in about one minute",
      },
    });
  }

  stamps.push(now);
  return next();
}

module.exports = { rateLimitLogin };
