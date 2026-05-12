const calculatorResultsModel = require("../models/calculatorResultsModel");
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
 * GET /api/my-calculator-results?tool_slug=&limit=&offset=
 */
async function listForMe(req, res) {
  const { tool_slug, limit, offset } = req.query ?? {};
  try {
    const uid = req.user ? req.user.id : null;
    const result = await calculatorResultsModel.listForUser(uid, { tool_slug, limit, offset });
    return sendSuccess(res, 200, { ...result });
  } catch (err) {
    console.error("calculator results list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * POST /api/my-calculator-results
 * body: { tool_slug, title, inputs_json, result_json }
 */
async function createForMe(req, res) {
  const body = req.body ?? {};
  const toolSlug = String(body.tool_slug ?? "").trim();
  const title = String(body.title ?? "").trim();
  if (!toolSlug) return sendError(res, 400, "VALIDATION_ERROR", "tool_slug is required");
  if (!title) return sendError(res, 400, "VALIDATION_ERROR", "title is required");

  try {
    const uid = req.user ? req.user.id : null;
    const r = await calculatorResultsModel.insertForUser(uid, {
      tool_slug: toolSlug,
      title,
      inputs_json: body.inputs_json ?? {},
      result_json: body.result_json ?? {},
    });
    if (!r.id) return sendError(res, 400, "VALIDATION_ERROR", "could not save result");
    return sendSuccess(res, 201, { id: r.id });
  } catch (err) {
    console.error("calculator results create error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * DELETE /api/my-calculator-results/:id
 */
async function deleteForMe(req, res) {
  const id = req.params && req.params.id;
  try {
    const uid = req.user ? req.user.id : null;
    const r = await calculatorResultsModel.deleteForUser(uid, id);
    if (!r.affectedRows) return sendError(res, 404, "NOT_FOUND", "saved result not found");
    return sendSuccess(res, 200, { deleted: true });
  } catch (err) {
    console.error("calculator results delete error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { listForMe, createForMe, deleteForMe };

