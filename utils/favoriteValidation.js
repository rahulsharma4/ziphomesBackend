/**
 * Body validation for POST /api/favorites
 */

function validateCreateFavorite(body) {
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

  return { ok: true, normalized: { property_id: propertyId } };
}

module.exports = { validateCreateFavorite };
