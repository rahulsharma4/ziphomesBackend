/**
 * Basic inquiry spam protection.
 * Limits POST /api/inquiries per authenticated user (fallback: IP).
 *
 * Note: In-memory store — OK for single instance dev/MVP.
 */
const rateLimit = require("express-rate-limit");
const { sendError } = require("../utils/apiResponse");

function getClientKey(req) {
  const userId = req.user && req.user.id;
  if (userId != null) return `user:${userId}`;

  // Use library helper to normalize IPv6 addresses (prevents bypass).
  return `ip:${rateLimit.ipKeyGenerator(req)}`;
}

const rateLimitInquiries = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 10, // 10 inquiries / 10 minutes / user
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getClientKey,
  handler: (req, res) => {
    return sendError(
      res,
      429,
      "RATE_LIMIT_EXCEEDED",
      "too many inquiries — please wait a few minutes and try again",
    );
  },
});

module.exports = { rateLimitInquiries };

