/**
 * Public catalogue helpers (no auth).
 */
const propertyModel = require("../models/propertyModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

/**
 * GET /api/catalog/cities?limit=50
 */
async function listCities(req, res) {
  const raw = req.query && req.query.limit;
  const n = parseInt(String(raw ?? "50"), 10);
  const limit = Number.isFinite(n) ? Math.min(100, Math.max(1, n)) : 50;

  try {
    const cities = await propertyModel.listApprovedDistinctCities(limit);
    return sendSuccess(res, 200, { cities });
  } catch (err) {
    console.error("catalog cities error", err);
    return sendError(res, 500, "INTERNAL_ERROR", "could not load cities");
  }
}

module.exports = { listCities };
