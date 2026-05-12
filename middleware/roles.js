/**
 * Role guard — use after authMiddleware.
 */
const { sendError } = require("../utils/apiResponse");

function requireRoles(...allowedRoles) {
  const set = new Set(allowedRoles);
  return (req, res, next) => {
    if (!req.user || req.user.role == null) {
      return sendError(res, 401, "UNAUTHORIZED", "authentication required");
    }
    if (!set.has(req.user.role)) {
      return sendError(res, 403, "FORBIDDEN", "insufficient permissions for this action");
    }
    return next();
  };
}

module.exports = { requireRoles };
