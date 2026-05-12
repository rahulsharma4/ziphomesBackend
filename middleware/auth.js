/**
 * JWT auth middleware.
 * Authorization: Bearer <token>
 * Payload: { id, role } (legacy: userId)
 */
const jwt = require("jsonwebtoken");
const { sendError } = require("../utils/apiResponse");
const userModel = require("../models/userModel");

async function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return sendError(res, 401, "AUTH_HEADER_INVALID", "missing or invalid authorization header");
  }

  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    return sendError(res, 401, "AUTH_TOKEN_MISSING", "access token is missing");
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return sendError(res, 500, "SERVER_MISCONFIGURED", "authentication is not configured on the server");
  }

  try {
    const payload = jwt.verify(token, secret);
    const userId = payload.id ?? payload.userId;
    if (userId == null || payload.role == null) {
      return sendError(res, 401, "AUTH_TOKEN_INVALID", "access token payload is invalid");
    }

    let dbUser = null;
    try {
      dbUser = await userModel.findUserAuthById(userId);
    } catch (dbErr) {
      const code = dbErr && dbErr.code;
      if (
        code === "ER_ACCESS_DENIED_ERROR" ||
        code === "ECONNREFUSED" ||
        code === "ETIMEDOUT" ||
        code === "ER_NO_SUCH_TABLE"
      ) {
        return sendError(res, 503, "DATABASE_UNAVAILABLE", "service temporarily unavailable");
      }
      console.error("auth user lookup failed", dbErr);
      return sendError(res, 503, "DATABASE_UNAVAILABLE", "service temporarily unavailable");
    }
    if (!dbUser) {
      return sendError(res, 401, "AUTH_TOKEN_INVALID", "user does not exist");
    }
    if (String(dbUser.role) !== String(payload.role)) {
      return sendError(res, 401, "AUTH_TOKEN_INVALID", "access token role is invalid");
    }
    if (Number(dbUser.is_active) !== 1) {
      return sendError(res, 403, "ACCOUNT_SUSPENDED", "your account is suspended");
    }

    req.user = { id: dbUser.id, role: dbUser.role };
    return next();
  } catch (err) {
    if (err && err.name === "TokenExpiredError") {
      return sendError(res, 401, "AUTH_TOKEN_EXPIRED", "access token has expired, please sign in again");
    }
    if (err && (err.name === "JsonWebTokenError" || err.name === "NotBeforeError")) {
      return sendError(res, 401, "AUTH_TOKEN_INVALID", "access token is invalid or not yet valid");
    }
    return sendError(res, 401, "AUTH_TOKEN_INVALID", "access token could not be verified");
  }
}

module.exports = { authMiddleware };
