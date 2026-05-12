/**
 * Admin users — list + suspend/activate + audit log
 */
const userModel = require("../models/userModel");
const auditLogModel = require("../models/auditLogModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

function mapAdminDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  return { status: 500, code: "INTERNAL_ERROR", message: "the request could not be completed" };
}

function parseId(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) return null;
  return id;
}

/**
 * GET /api/admin/users
 */
async function list(req, res) {
  try {
    const users = await userModel.listUsersForAdmin();
    return sendSuccess(res, 200, { users });
  } catch (err) {
    console.error("admin list users error", err);
    const mapped = mapAdminDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/admin/users/:id/status
 * Body: { is_active: 0|1 }
 */
async function updateStatus(req, res) {
  const targetId = parseId(req.params.id);
  if (targetId == null) return sendError(res, 400, "VALIDATION_ERROR", "invalid user id");
  const adminId = req.user && req.user.id;
  if (adminId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  if (Number(adminId) === Number(targetId)) {
    return sendError(res, 400, "VALIDATION_ERROR", "cannot change your own status");
  }

  const raw = req && req.body ? req.body.is_active : undefined;
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return sendError(res, 400, "VALIDATION_ERROR", "is_active is required");
  }
  const isActive = Number(raw) === 1 ? 1 : 0;

  try {
    const affected = await userModel.setUserActiveByAdmin(targetId, isActive);
    if (affected === 0) {
      return sendError(res, 404, "NOT_FOUND", "user not found");
    }
    try {
      await auditLogModel.insertAdminAuditLog({
        adminId,
        action: isActive === 1 ? "user.activate" : "user.suspend",
        targetUserId: targetId,
        meta: { is_active: isActive },
      });
    } catch (e) {
      // Best-effort: do not fail the admin action due to logging.
      console.error("audit log insert failed", e);
    }
    return sendSuccess(res, 200, { updated: true });
  } catch (err) {
    console.error("admin update user status error", err);
    const mapped = mapAdminDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { list, updateStatus };

