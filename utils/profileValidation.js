/**
 * PUT /api/profile body validation — name + phone only.
 */

const PHONE_PATTERN = /^[0-9]{10}$/;

/**
 * @returns {{ ok: true, normalized: { name: string, phone: string } } | { ok: false, status: number, code: string, message: string }}
 */
function validateUpdateProfile(body) {
  const b = body ?? {};
  const nameStr = b.name == null ? "" : String(b.name).trim();
  if (!nameStr) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "name is required" };
  }

  if (b.phone === undefined || b.phone === null) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "phone is required" };
  }

  const phoneStr = String(b.phone).trim().replace(/\s+/g, "");
  if (!PHONE_PATTERN.test(phoneStr)) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "phone must be exactly 10 digits",
    };
  }

  return { ok: true, normalized: { name: nameStr, phone: phoneStr } };
}

module.exports = { validateUpdateProfile };
