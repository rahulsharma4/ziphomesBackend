/**
 * Body validation for POST /api/inquiries
 */

const MAX_MESSAGE_LENGTH = 1000;

/** Trim, collapse runs of whitespace to a single space (basic cleanup). */
function sanitizeInquiryMessage(raw) {
  if (raw === undefined || raw === null) {
    return "";
  }
  return String(raw)
    .trim()
    .replace(/\s+/g, " ");
}

function validateCreateInquiry(body) {
  const b = body ?? {};

  const rawId = b.property_id;
  if (rawId === undefined || rawId === null || rawId === "") {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "property_id is required" };
  }

  const propertyId =
    typeof rawId === "number" && Number.isFinite(rawId)
      ? Math.floor(rawId)
      : parseInt(String(rawId).trim(), 10);

  if (!Number.isFinite(propertyId) || propertyId < 1) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "property_id must be a positive integer",
    };
  }

  const message = sanitizeInquiryMessage(b.message);
  if (message.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: `message must be at most ${MAX_MESSAGE_LENGTH} characters`,
    };
  }

  return { ok: true, normalized: { property_id: propertyId, message } };
}

module.exports = { validateCreateInquiry };
