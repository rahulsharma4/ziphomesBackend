/**
 * Admin property moderation — GET list, PUT approve, PUT reject
 */
const propertyModel = require("../models/propertyModel");
const savedSearchMatcher = require("../services/savedSearchMatcher");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const ALLOWED_STATUS_FILTERS = new Set(["pending", "approved", "rejected"]);

function mapAdminDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "the request could not be completed",
  };
}

function parseIdParam(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) return null;
  return id;
}

/** When UPDATE affects 0 rows: 404 if missing/deleted, 400 if not pending */
async function respondIfModerationBlocked(res, propertyId, actionVerb) {
  const row = await propertyModel.getPropertyModerationState(propertyId);
  if (!row || Number(row.is_deleted) === 1) {
    return sendError(res, 404, "NOT_FOUND", "property not found");
  }
  if (row.status !== "pending") {
    return sendError(
      res,
      400,
      "INVALID_STATE",
      `only pending listings can be ${actionVerb}`,
    );
  }
  return sendError(res, 404, "NOT_FOUND", "property not found");
}

/**
 * GET /api/admin/properties?status=pending|approved|rejected
 */
async function list(req, res) {
  const raw = req.query && req.query.status;
  let statusFilter = null;
  if (raw !== undefined && raw !== null && String(raw).trim() !== "") {
    const s = String(raw).trim().toLowerCase();
    if (!ALLOWED_STATUS_FILTERS.has(s)) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "status must be one of: pending, approved, rejected",
      );
    }
    statusFilter = s;
  }

  try {
    const properties = await propertyModel.findPropertiesForAdmin(statusFilter);
    return sendSuccess(res, 200, { properties });
  } catch (err) {
    console.error("admin list properties error", err);
    const mapped = mapAdminDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/admin/properties/:id/approve
 */
async function approve(req, res) {
  const propertyId = parseIdParam(req.params.id);
  if (propertyId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid property id");
  }
  const adminId = req.user && req.user.id;
  if (adminId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  try {
    const affected = await propertyModel.approvePropertyByAdmin(propertyId, adminId);
    if (affected === 0) {
      return respondIfModerationBlocked(res, propertyId, "approved");
    }
    setImmediate(() => {
      savedSearchMatcher.notifyUsersForNewApprovedListing(propertyId).catch((e) => {
        console.error("saved search matcher async error", e);
      });
    });
    return sendSuccess(res, 200, { approved: true });
  } catch (err) {
    console.error("admin approve property error", err);
    const mapped = mapAdminDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/admin/properties/:id/reject
 */
async function reject(req, res) {
  const propertyId = parseIdParam(req.params.id);
  if (propertyId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid property id");
  }

  const reason = req.body && req.body.rejection_reason;
  if (reason === undefined || reason === null || String(reason).trim() === "") {
    return sendError(res, 400, "VALIDATION_ERROR", "rejection_reason is required");
  }

  try {
    const affected = await propertyModel.rejectPropertyByAdmin(propertyId, reason);
    if (affected === 0) {
      return respondIfModerationBlocked(res, propertyId, "rejected");
    }
    return sendSuccess(res, 200, { rejected: true });
  } catch (err) {
    console.error("admin reject property error", err);
    const mapped = mapAdminDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { list, approve, reject };
