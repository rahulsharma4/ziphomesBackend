/**
 * Admin audit logs — read-only list for dashboard UI.
 */
const auditLogModel = require("../models/auditLogModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

function mapDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  return { status: 500, code: "INTERNAL_ERROR", message: "the request could not be completed" };
}

/**
 * GET /api/admin/audit-logs?limit=50
 */
async function list(req, res) {
  const raw = req.query?.limit;
  const parsed = parseInt(String(raw ?? "50"), 10);
  const limit = Number.isFinite(parsed) ? parsed : 50;

  try {
    const logs = await auditLogModel.listAdminAuditLogsEnriched(limit);
    return sendSuccess(res, 200, { logs, limit });
  } catch (err) {
    console.error("admin audit logs list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { list };
