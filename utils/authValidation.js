/**
 * Register / login input validation — pure helpers for controllers.
 */
const { normalizeEmail } = require("./emailNormalize");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9]{10}$/;
const PASSWORD_DIGIT_PATTERN = /[0-9]/;

const MIN_PASSWORD_LENGTH = 6;

/**
 * @returns {{ ok: true } | { ok: false, status: number, code: string, message: string }}
 */
function validateRegisterPayload(body) {
  const name = body?.name;
  const email = body?.email;
  const phone = body?.phone;
  const password = body?.password;
  const role = body?.role;

  const nameStr = name == null ? "" : String(name).trim();
  if (!nameStr) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "name is required" };
  }

  const emailStr = normalizeEmail(email);
  if (!emailStr) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "email is required" };
  }
  if (!EMAIL_PATTERN.test(emailStr)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "email format is invalid" };
  }

  const phoneStr =
    phone == null ? "" : String(phone).trim().replace(/\s+/g, "");
  if (!phoneStr) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "phone is required" };
  }
  if (!PHONE_PATTERN.test(phoneStr)) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "phone must be exactly 10 digits",
    };
  }

  const pwd = password == null ? "" : String(password);
  if (!pwd) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "password is required" };
  }
  if (pwd.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: `password must be at least ${MIN_PASSWORD_LENGTH} characters`,
    };
  }
  if (!PASSWORD_DIGIT_PATTERN.test(pwd)) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "password must contain at least one number",
    };
  }

  const roleStr = role == null ? "" : String(role).trim().toLowerCase();
  if (!roleStr) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "role is required" };
  }
  if (roleStr !== "user" && roleStr !== "seller") {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "role must be user or seller" };
  }

  return { ok: true, normalized: { name: nameStr, email: emailStr, phone: phoneStr, role: roleStr } };
}

/**
 * @returns {{ ok: true, normalized: { email: string } } | { ok: false, status: number, code: string, message: string }}
 */
function validateLoginPayload(body) {
  const email = body?.email;
  const password = body?.password;

  const emailStr = normalizeEmail(email);
  if (!emailStr) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "email is required" };
  }
  if (!EMAIL_PATTERN.test(emailStr)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "email format is invalid" };
  }

  const pwd = password == null ? "" : String(password);
  if (!pwd) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "password is required" };
  }

  return { ok: true, normalized: { email: emailStr } };
}

module.exports = {
  validateRegisterPayload,
  validateLoginPayload,
  MIN_PASSWORD_LENGTH,
};
