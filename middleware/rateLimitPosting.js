const rateLimit = require("express-rate-limit");

function buildKey(req) {
  const userId = req && req.user && req.user.id ? String(req.user.id) : "";
  if (userId) return `u:${userId}`;
  return `ip:${rateLimit.ipKeyGenerator(req)}`;
}

/**
 * Prevent listing spam: limit property creation per seller.
 * Default: 10 new listings per 24 hours per user.
 */
const rateLimitCreateProperty = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-6",
  legacyHeaders: false,
  keyGenerator: buildKey,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many listings created. Please try again later.",
    },
  },
});

/**
 * Prevent image upload abuse: limit image uploads per seller.
 * Default: 60 uploads per hour per user.
 */
const rateLimitPropertyImages = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-6",
  legacyHeaders: false,
  keyGenerator: buildKey,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many image uploads. Please try again later.",
    },
  },
});

module.exports = { rateLimitCreateProperty, rateLimitPropertyImages };

