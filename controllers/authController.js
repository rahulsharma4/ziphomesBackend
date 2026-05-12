/**
 * HTTP handlers for /api/auth/register and /api/auth/login
 */
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const userModel = require("../models/userModel");
const { validateRegisterPayload, validateLoginPayload } = require("../utils/authValidation");
const { mapAuthDbError } = require("../utils/mapAuthDbError");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const SALT_ROUNDS = 10;

/**
 * POST /api/auth/register
 */
async function register(req, res) {
  const v = validateRegisterPayload(req.body ?? {});
  if (!v.ok) {
    return sendError(res, v.status, v.code, v.message);
  }

  const { name, email, phone, role } = v.normalized;

  try {
    const existingEmail = await userModel.findUserByEmail(email);
    if (existingEmail) {
      return sendError(res, 409, "DUPLICATE_EMAIL", "a user with this email already exists");
    }

    const existingPhone = await userModel.findUserByPhone(phone);
    if (existingPhone) {
      return sendError(res, 409, "DUPLICATE_PHONE", "a user with this phone number already exists");
    }

    const passwordHash = await bcrypt.hash(String(req.body.password), SALT_ROUNDS);
    const userId = await userModel.createUser({
      name,
      email,
      phone,
      passwordHash,
      role,
    });

    return sendSuccess(res, 201, {
      message: "registered",
      user: { id: userId, name, email, role },
    });
  } catch (err) {
    console.error("register error", err);
    const mapped = mapAuthDbError(err, "register");
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * POST /api/auth/login
 */
async function login(req, res) {
  const v = validateLoginPayload(req.body ?? {});
  if (!v.ok) {
    return sendError(res, v.status, v.code, v.message);
  }

  const { email } = v.normalized;

  try {
    const user = await userModel.findUserByEmail(email);
    if (!user) {
      return sendError(res, 401, "INVALID_CREDENTIALS", "invalid email or password");
    }

    const match = await bcrypt.compare(String(req.body.password), user.password_hash);
    if (!match) {
      return sendError(res, 401, "INVALID_CREDENTIALS", "invalid email or password");
    }

    if (Number(user.is_active) !== 1) {
      return sendError(res, 403, "ACCOUNT_INACTIVE", "account is inactive");
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error("JWT_SECRET is not set");
      return sendError(res, 500, "SERVER_MISCONFIGURED", "authentication is not configured on the server");
    }

    const expiresIn = process.env.JWT_EXPIRES_IN || "7d";
    const token = jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn });

    return sendSuccess(res, 200, {
      message: "ok",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("login error", err);
    const mapped = mapAuthDbError(err, "login");
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { register, login };
