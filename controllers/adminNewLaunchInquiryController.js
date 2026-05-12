const newLaunchInquiryModel = require("../models/newLaunchInquiryModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const ALLOWED_STATUS_FILTERS = new Set(["open", "contacted", "closed"]);
const ALLOWED_UPDATE_STATUS = new Set(["open", "contacted", "closed"]);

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

function parseIdParam(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) return null;
  return id;
}

/**
 * GET /api/admin/new-launch-inquiries?status=open|contacted|closed
 */
async function list(req, res) {
  const raw = req.query && req.query.status;
  let status = "";
  if (raw !== undefined && raw !== null && String(raw).trim() !== "") {
    const s = String(raw).trim().toLowerCase();
    if (!ALLOWED_STATUS_FILTERS.has(s)) {
      return sendError(res, 400, "VALIDATION_ERROR", "status must be one of: open, contacted, closed");
    }
    status = s;
  }

  try {
    const inquiries = await newLaunchInquiryModel.listForAdmin({ status });
    return sendSuccess(res, 200, { inquiries });
  } catch (err) {
    console.error("admin new launch inquiries list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/admin/new-launch-inquiries/:id/status { status: open|contacted|closed }
 */
async function updateStatus(req, res) {
  const id = parseIdParam(req.params && req.params.id);
  if (!id) return sendError(res, 400, "VALIDATION_ERROR", "invalid id");

  const status = String(req.body?.status ?? "").trim().toLowerCase();
  if (!ALLOWED_UPDATE_STATUS.has(status)) {
    return sendError(res, 400, "VALIDATION_ERROR", "status must be one of: open, contacted, closed");
  }

  const adminUserId = req.user && req.user.id;
  try {
    const r = await newLaunchInquiryModel.updateStatusByAdmin(id, status, adminUserId ?? null);
    if (!r.affectedRows) return sendError(res, 404, "NOT_FOUND", "inquiry not found");
    return sendSuccess(res, 200, { ok: true });
  } catch (err) {
    console.error("admin new launch inquiries update error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { list, updateStatus };

