/**
 * Public catalogue helpers (no auth) — localities/neighbourhoods.
 */
const propertyModel = require("../models/propertyModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

/**
 * GET /api/catalog/localities?limit=80&city=
 */
async function listLocalities(req, res) {
  const rawLimit = req.query && req.query.limit;
  const n = parseInt(String(rawLimit ?? "80"), 10);
  const limit = Number.isFinite(n) ? Math.min(200, Math.max(1, n)) : 80;
  const city = req.query && req.query.city != null ? String(req.query.city).trim() : "";

  try {
    const localities = await propertyModel.listApprovedDistinctLocalities({ limit, city });
    return sendSuccess(res, 200, { localities });
  } catch (err) {
    console.error("catalog localities error", err);
    return sendError(res, 500, "INTERNAL_ERROR", "could not load localities");
  }
}

module.exports = { listLocalities };

