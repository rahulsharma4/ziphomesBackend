const newLaunchModel = require("../models/newLaunchModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

function mapDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  return { status: 500, code: "INTERNAL_ERROR", message: "request could not be completed" };
}

/**
 * GET /api/new-launches?q=&city=&limit=&offset=
 */
async function list(req, res) {
  const { q, city, limit, offset } = req.query ?? {};
  try {
    const result = await newLaunchModel.listApprovedProjects({ q, city, limit, offset });
    return sendSuccess(res, 200, { ...result });
  } catch (err) {
    console.error("new launches list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * GET /api/new-launches/:slug
 */
async function getBySlug(req, res) {
  const slug = req.params && req.params.slug;
  try {
    const row = await newLaunchModel.getApprovedProjectBySlug(slug);
    if (!row) return sendError(res, 404, "NOT_FOUND", "project not found");
    return sendSuccess(res, 200, { project: row });
  } catch (err) {
    console.error("new launches detail error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { list, getBySlug };

