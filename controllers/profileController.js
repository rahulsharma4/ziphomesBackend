/**
 * User profile — GET current user, PUT name/phone (authenticated)
 */
const userModel = require("../models/userModel");
const { validateUpdateProfile } = require("../utils/profileValidation");
const { sendSuccess, sendError } = require("../utils/apiResponse");

function mapProfileDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_DUP_ENTRY") {
    return {
      status: 409,
      code: "DUPLICATE_PHONE",
      message: "a user with this phone number already exists",
    };
  }
  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "the request could not be completed",
  };
}

async function get(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  try {
    const user = await userModel.findUserProfileById(userId);
    if (!user) {
      return sendError(res, 404, "NOT_FOUND", "user not found");
    }

    return sendSuccess(res, 200, { user });
  } catch (err) {
    console.error("get profile error", err);
    const mapped = mapProfileDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function update(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  const v = validateUpdateProfile(req.body ?? {});
  if (!v.ok) {
    return sendError(res, v.status, v.code, v.message);
  }

  const { name, phone } = v.normalized;

  try {
    const existingPhone = await userModel.findUserByPhone(phone);
    if (existingPhone && Number(existingPhone.id) !== Number(userId)) {
      return sendError(res, 409, "DUPLICATE_PHONE", "a user with this phone number already exists");
    }

    const affected = await userModel.updateUserProfile(userId, { name, phone });
    if (affected === 0) {
      return sendError(res, 404, "NOT_FOUND", "user not found");
    }

    const user = await userModel.findUserProfileById(userId);
    return sendSuccess(res, 200, { user });
  } catch (err) {
    console.error("update profile error", err);
    const mapped = mapProfileDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { get, update };
